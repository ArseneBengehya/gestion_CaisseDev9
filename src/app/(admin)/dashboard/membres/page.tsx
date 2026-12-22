'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { UserPlus, CheckCircle, AlertCircle, Shield } from 'lucide-react';
import { createUserWithEmailAndPassword, deleteUser, type User } from 'firebase/auth';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';

// Importation de notre base de données Firestore
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { Membre } from '@/src/types';
import DataTable, { Column } from '@/src/components/ui/DataTable';
import Toast from '@/src/components/ui/Toast';
import ConfirmDeleteModal from '@/src/components/ui/ConfirmDeleteModal';
import AddMembreModal from '@/src/components/modals/AddMembreModal';
import EditMembreModal from '@/src/components/modals/EditMembreModal';
import ViewMembreModal from '@/src/components/modals/ViewMembreModal';
import { db, getFirebaseAuth, getMemberProvisioningAuth } from '@/src/lib/firebase';
import { onSnapshotCached } from '@/src/lib/firestore-cache';
import { uploadMemberPhoto } from '@/src/lib/member-photo';
import { addNotification } from '@/src/services/dbService';
import PageSkeleton from '@/src/components/ui/PageSkeleton';
import { envoyerEmailCaisse } from '@/src/lib/email';

const PAGE_SIZE = 50;

type AdditionalMembersPage = {
  members: Membre[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
};

type AdditionalMembersPages = InfiniteData<
  AdditionalMembersPage,
  QueryDocumentSnapshot<DocumentData> | null
>;

const mapMembre = (docSnap: QueryDocumentSnapshot<DocumentData>): Membre => {
  const data = docSnap.data();
  return {
    id: docSnap.id,
    nom: data.nom || '',
    prenom: data.prenom || '',
    nomComplet: data.nomComplet || `${data.prenom || ''} ${data.nom || ''}`.trim(),
    telephone: data.telephone || '',
    email: data.email || '',
    photoUrl: data.photoUrl || data.avatarUrl || '',
    avatarUrl: data.avatarUrl || data.photoUrl || '',
    motDePasse: data.motDePasse || '',
    statut: data.statut || 'ACTIF',
    role: data.role || 'MEMBRE',
    authUid: typeof data.authUid === 'string' ? data.authUid : undefined,
    statutCotisation: data.statutCotisation || 'A jour',
    montantTotalCotise: data.montantTotalCotise || 0,
    detteActuelle: data.detteActuelle || 0,
    moisPayes: data.moisPayes || [],
    avancesMoisFuturs: data.avancesMoisFuturs || 0,
    createdAt: data.createdAt || '',
  } as Membre;
};

const membresSansDoublons = (membres: Membre[]): Membre[] =>
  Array.from(new Map(membres.map((membre) => [membre.id, membre])).values());

export default function MembresPage() {
  const [membresPremierePage, setMembresPremierePage] = useState<Membre[]>([]);
  const [membresAjoutesLocalement, setMembresAjoutesLocalement] = useState<Membre[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMoreMembers, setHasMoreMembers] = useState(false);
  const [firstPageCursor, setFirstPageCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const queryClient = useQueryClient();
  const memberPages = useInfiniteQuery({
    queryKey: ['admin', 'members', 'additional-pages', firstPageCursor?.id ?? null],
    initialPageParam: firstPageCursor,
    enabled: false,
    queryFn: async ({ pageParam }) => {
      if (!pageParam) {
        throw new Error('La première page des membres doit être chargée avant de continuer.');
      }
      const nextPage = await getDocs(query(
        collection(db, 'membres'),
        orderBy(documentId()),
        startAfter(pageParam),
        limit(PAGE_SIZE)
      ));
      const lastDocument = nextPage.docs[nextPage.docs.length - 1] || null;
      return {
        members: nextPage.docs.map(mapMembre),
        nextCursor: lastDocument,
        hasMore: nextPage.docs.length === PAGE_SIZE,
      };
    },
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.nextCursor : undefined,
  });
  const memberPageParams = memberPages.data?.pageParams;
  const refetchMemberPages = memberPages.refetch;
  const membres = useMemo(
    () => membresSansDoublons([
      ...membresPremierePage,
      ...membresAjoutesLocalement,
      ...(memberPages.data?.pages.flatMap((page) => page.members) || []),
    ]),
    [membresPremierePage, membresAjoutesLocalement, memberPages.data]
  );

  // État Toast
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [selectedMembre, setSelectedMembre] = useState<Membre | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<Membre | null>(null);

  // 1. LIRE LES MEMBRES DEPUIS FIRESTORE EN TEMPS RÉEL
  useEffect(() => {
    const firstPageQuery = query(
      collection(db, 'membres'),
      orderBy(documentId()),
      limit(PAGE_SIZE)
    );

    const unsubscribe = onSnapshotCached(
      firstPageQuery,
      (snapshot) => {
        const membresData = snapshot.docs.map(mapMembre);
        const firstPageIds = new Set(membresData.map((membre) => membre.id));

        setMembresPremierePage(membresData);
        setMembresAjoutesLocalement((current) => current.filter((membre) => !firstPageIds.has(membre.id)));
        const firstPageCursor = snapshot.docs[snapshot.docs.length - 1] || null;
        setFirstPageCursor(firstPageCursor);
        setHasMoreMembers(snapshot.docs.length === PAGE_SIZE);
        setIsLoading(false);
      },
      (error) => {
        console.error('Erreur de lecture :', error);
        setIsLoading(false);
        showToast('error', 'Impossible de charger la liste des membres.');
      }
    );

    return () => unsubscribe();
  }, [showToast]);

  useEffect(() => {
    if (!firstPageCursor || !memberPageParams) return;

    const queryKey = ['admin', 'members', 'additional-pages', firstPageCursor.id] as const;
    const unsubscribePages = memberPageParams.map((pageParam, pageIndex) => {
      if (!pageParam) return () => undefined;

      const pageQuery = query(
        collection(db, 'membres'),
        orderBy(documentId()),
        startAfter(pageParam),
        limit(PAGE_SIZE)
      );

      return onSnapshotCached(
        pageQuery,
        (snapshot) => {
          const documents = snapshot.docs;
          const nextCursor = documents[documents.length - 1] || null;
          let pageBoundaryChanged = false;

          queryClient.setQueryData<AdditionalMembersPages>(queryKey, (current) => {
            if (!current?.pages[pageIndex]) return current;
            const previousPage = current.pages[pageIndex];
            const hasMore = documents.length === PAGE_SIZE;
            pageBoundaryChanged =
              previousPage.nextCursor?.id !== nextCursor?.id ||
              previousPage.hasMore !== hasMore;

            const pages = [...current.pages];
            pages[pageIndex] = {
              members: documents.map(mapMembre),
              nextCursor,
              hasMore,
            };
            return { ...current, pages };
          });

          if (pageBoundaryChanged && pageIndex < memberPageParams.length - 1) {
            void refetchMemberPages().catch((error: unknown) => {
              console.error('Erreur lors de l’actualisation des pages de membres :', error);
              showToast('error', 'Impossible d’actualiser les pages supplémentaires des membres.');
            });
          }
        },
        (error) => {
          console.error('Erreur de synchronisation des pages de membres :', error);
          showToast('error', 'Impossible de synchroniser les pages supplémentaires des membres.');
        }
      );
    });

    return () => unsubscribePages.forEach((unsubscribe) => unsubscribe());
  }, [firstPageCursor, memberPageParams, queryClient, refetchMemberPages, showToast]);

  const handleLoadMoreMembers = async () => {
    if (!firstPageCursor || !hasMoreMembers || memberPages.isFetchingNextPage) return;
    await memberPages.fetchNextPage();
  };

  useEffect(() => {
    if (!memberPages.isFetchNextPageError) return;
    console.error('Erreur lors du chargement de membres supplémentaires :', memberPages.error);
    showToast('error', 'Impossible de charger la page suivante des membres.');
  }, [memberPages.isFetchNextPageError, memberPages.error, showToast]);

  // 2. AJOUTER UN MEMBRE AVEC VÉRIFICATION DES DOUBLONS (Téléphone / Email)
  const handleAddMembre = async (data: {
    nomComplet: string;
    telephone: string;
    email: string;
    role: 'ADMIN' | 'MEMBRE';
    photoFile: File | null;
  }) => {
    const adminUser = getFirebaseAuth().currentUser;
    if (!adminUser) {
      throw new Error('Votre session administrateur doit être liée à Firebase Auth. Déconnectez-vous puis reconnectez-vous.');
    }

    const telephoneClean = data.telephone.trim();
    const emailClean = data.email.trim().toLowerCase();
    if (!emailClean) {
      throw new Error('Une adresse e-mail est nécessaire pour envoyer le lien de création du mot de passe.');
    }

    // Vérification si le numéro de téléphone existe déjà
    const telephoneExiste = !(await getDocs(query(
      collection(db, 'membres'),
      where('telephone', '==', telephoneClean),
      limit(1)
    ))).empty;
    if (telephoneExiste) {
      throw new Error(`Impossible d'ajouter le membre car ce numéro (${data.telephone}) est déjà enregistré. Entrez un nouveau numéro.`);
    }

    // Vérification si l'e-mail existe déjà (uniquement si l'e-mail est renseigné)
    if (emailClean) {
      const emailExiste = !(await getDocs(query(
        collection(db, 'membres'),
        where('email', '==', emailClean),
        limit(1)
      ))).empty;
      if (emailExiste) {
        throw new Error(`Impossible d'ajouter le membre car cet e-mail (${data.email}) est déjà enregistré. Entrez un nouvel e-mail.`);
      }
    }

    try {
      const n = data.nomComplet.trim().split(' ');
      const prenom = n[0] || '';
      const nom = n.slice(1).join(' ') || prenom;
      const membreRef = doc(collection(db, 'membres'));

      const photoUrl = data.photoFile
        ? await uploadMemberPhoto(data.photoFile, membreRef.id)
        : '';

      const provisioningAuth = await getMemberProvisioningAuth();
      provisioningAuth.languageCode = 'fr';
      const temporaryPassword = window.crypto.randomUUID().replace(/-/g, '');
      let authUid: string;
      let newlyCreatedAuthUser: User | null = null;
      try {
        const authCredential = await createUserWithEmailAndPassword(
          provisioningAuth,
          emailClean,
          temporaryPassword
        );
        authUid = authCredential.user.uid;
        newlyCreatedAuthUser = authCredential.user;
      } catch (authError) {
        const firebaseError = authError as { code?: string };
        if (firebaseError.code !== 'auth/email-already-in-use') throw authError;

        const response = await fetch('/api/members/send-welcome', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${await adminUser.getIdToken()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action: 'resolve-existing-auth', email: emailClean }),
        });
        const result = await response.json() as { authUid?: unknown; error?: unknown };
        if (!response.ok || typeof result.authUid !== 'string') {
          throw new Error(
            typeof result.error === 'string'
              ? result.error
              : 'Cette adresse e-mail est déjà utilisée par un compte Firebase qui ne peut pas être associé.'
          );
        }
        authUid = result.authUid;
      }

      const nouveauMembre = {
        nom,
        prenom,
        nomComplet: data.nomComplet,
        telephone: telephoneClean,
        email: emailClean,
        photoUrl,
        avatarUrl: photoUrl,
        authUid,
        statut: 'ACTIF',
        role: data.role || 'MEMBRE',
        statutCotisation: 'A jour',
        montantTotalCotise: 0,
        detteActuelle: 0,
        moisPayes: [],
        avancesMoisFuturs: 0,
        createdAt: new Date().toISOString(),
      };

      try {
        await setDoc(membreRef, nouveauMembre);
      } catch (firestoreError) {
        if (newlyCreatedAuthUser) {
          try {
            await deleteUser(newlyCreatedAuthUser);
          } catch (rollbackError) {
            console.error('Impossible de supprimer le compte Firebase Auth après l’échec Firestore :', rollbackError);
          }
        }
        throw firestoreError;
      }

      setMembresAjoutesLocalement((current) => membresSansDoublons([
        { ...nouveauMembre, id: membreRef.id } as Membre,
        ...current,
      ]));

      let emailErreur: string | null = null;
      try {
        const response = await fetch('/api/members/send-welcome', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${await adminUser.getIdToken()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ memberId: membreRef.id }),
        });
        const result = await response.json() as { error?: unknown; passwordSetupLink?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof result.error === 'string'
              ? result.error
              : 'Le lien de configuration du mot de passe n’a pas pu être généré.'
          );
        }
        if (typeof result.passwordSetupLink !== 'string' || !result.passwordSetupLink) {
          throw new Error('Le serveur n’a pas renvoyé le lien de configuration du mot de passe.');
        }
        await envoyerEmailCaisse({
          toEmail: emailClean,
          toName: data.nomComplet,
          telephone: telephoneClean,
          role: data.role === 'ADMIN' ? 'Administrateur' : 'Membre',
          subject: 'Bienvenue dans la Caisse Dev9',
          message: [
            `Bonjour ${data.nomComplet},`,
            '',
            'Votre compte dans la Caisse Dev9 a été créé.',
            `Téléphone : ${telephoneClean}`,
            `Adresse e-mail : ${emailClean}`,
            '',
            'Cliquez sur le lien ci-dessous pour choisir votre mot de passe avant votre première connexion :',
            result.passwordSetupLink,
            '',
            'Ce lien est à usage unique.',
            '',
            'Caisse Dev9',
          ].join('\n'),
          passwordSetupLink: result.passwordSetupLink,
        });
      } catch (emailError) {
        console.error("Erreur d'envoi du courriel de bienvenue :", emailError);
        emailErreur = emailError instanceof Error
          ? emailError.message
          : "Le courriel de bienvenue n'a pas pu être envoyé.";
      }

      try {
        await addNotification({
          membreId: 'TOUS',
          titre: 'Nouvelle inscription',
          message: `${data.nomComplet} vient d'être enregistré comme membre de la caisse.`,
          type: 'info',
        });
      } catch (notificationError) {
        console.error('Erreur lors de la notification de la nouvelle inscription :', notificationError);
      }

      const avertissements = [
        emailErreur && `Le membre est créé, mais l’e-mail de bienvenue avec le lien n’a pas été envoyé : ${emailErreur}`,
      ].filter(Boolean);
      showToast(
        avertissements.length ? 'error' : 'success',
        avertissements.length
          ? `Membre créé. ${avertissements.join(' ')}`
          : `Membre ${data.nomComplet} créé. Le courriel de bienvenue avec le lien sécurisé a été envoyé.`
      );
    } catch (error) {
      console.error("Erreur lors de l'ajout du membre :", error);
      const message = error instanceof Error ? error.message : "L'enregistrement a échoué.";
      showToast('error', message);
      throw error; // Propage l'erreur pour que le modal l'affiche dans son encadré rouge
    }
  };

  // 3. MODIFIER UN MEMBRE
  const handleEditMembre = async (
    membreModifie: Membre & { photoFile?: File | null }
  ) => {
    try {
      const membreRef = doc(db, 'membres', membreModifie.id);
      await updateDoc(membreRef, {
        statut: membreModifie.statut || 'ACTIF',
        role: membreModifie.role || 'MEMBRE',
      });

      showToast('success', 'Le rôle et le statut du membre ont été mis à jour !');
    } catch (error) {
      console.error('Erreur lors de la modification :', error);
      showToast('error', 'Impossible de modifier le membre.');
      throw error instanceof Error ? error : new Error('La modification a échoué.');
    }
  };

  const invalidateMemberPages = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'members', 'additional-pages'] });
    if (memberPages.data) await memberPages.refetch();
  };

  const addMembreMutation = useMutation({
    mutationFn: handleAddMembre,
    onSuccess: invalidateMemberPages,
  });

  const editMembreMutation = useMutation({
    mutationFn: handleEditMembre,
    onSuccess: async (_result, membreModifie) => {
      setMembresAjoutesLocalement((current) => current.map((membre) =>
        membre.id === membreModifie.id ? { ...membre, ...membreModifie } : membre
      ));
      await invalidateMemberPages();
    },
  });

  const deleteMembreMutation = useMutation({
    mutationFn: async (membreId: string) => {
      try {
        await deleteDoc(doc(db, 'membres', membreId));
        return membreId;
      } catch (error) {
        console.error('Erreur lors de la suppression :', error);
        showToast('error', 'Impossible de supprimer ce membre.');
        throw error;
      }
    },
    onSuccess: async (membreId) => {
      setMembresAjoutesLocalement((current) => current.filter((membre) => membre.id !== membreId));
      setMemberToDelete(null);
      showToast('success', 'Membre supprimé avec succès.');
      await invalidateMemberPages();
    },
  });

  const confirmDeleteMembre = async () => {
    if (!memberToDelete) return;
    await deleteMembreMutation.mutateAsync(memberToDelete.id);
  };

  // Configuration des colonnes du tableau
  const columns: Column<Membre>[] = [
    {
      header: 'Membre',
      accessor: (item) => {
        const pUrl = item.photoUrl || item.avatarUrl;
        return (
          <div className="flex items-center gap-3">
            {pUrl ? (
              <img
                src={pUrl}
                alt={item.nomComplet}
                className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400 font-bold text-xs">
                {(item.nomComplet || item.nom || 'M').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="font-bold text-slate-900 dark:text-white">
              {item.nomComplet || `${item.prenom} ${item.nom}`}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Numéro',
      accessor: (item) => (
        <span className="text-slate-600 dark:text-slate-300">
          {item.telephone || '-'}
        </span>
      ),
    },
    {
      header: 'Email',
      accessor: (item) => (
        <span className="text-slate-600 dark:text-slate-300">
          {item.email || '-'}
        </span>
      ),
    },
    {
      header: 'Rôle',
      accessor: (item) => {
        const roleVal = item.role || 'MEMBRE';
        return (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
              roleVal === 'ADMIN'
                ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Shield size={12} />
            {roleVal}
          </span>
        );
      },
    },
    {
      header: 'Statut',
      accessor: (item) => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
            item.statut === 'ACTIF'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {item.statut === 'ACTIF' ? (
            <CheckCircle size={12} />
          ) : (
            <AlertCircle size={12} />
          )}
          {item.statut || 'ACTIF'}
        </span>
      ),
    },
  ];

  return (
    <div className="relative space-y-6">
      {/* Toast réutilisable */}
      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            Gestion des Membres
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enregistrez un nouveau membre de la caisse
          </p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-600 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
        >
          <UserPlus size={18} />
          Nouveau Membre
        </button>
      </div>

      {/* Tableau */}
      {isLoading ? (
        <PageSkeleton layout="table" columns={6} rows={6} />
      ) : (
        <DataTable
          data={membres}
          columns={columns}
          searchKey="nomComplet"
          searchPlaceholder="Rechercher un membre..."
          onView={(item) => {
            setSelectedMembre(item);
            setIsViewOpen(true);
          }}
          onEdit={(item) => {
            setSelectedMembre(item);
            setIsEditOpen(true);
          }}
          onDelete={(item) => setMemberToDelete(item)}
          hasMore={hasMoreMembers && (!memberPages.data || memberPages.hasNextPage)}
          isLoadingMore={memberPages.isFetchingNextPage}
          onLoadMore={handleLoadMoreMembers}
        />
      )}

      {/* Modale de confirmation de suppression réutilisable */}
      <ConfirmDeleteModal
        isOpen={Boolean(memberToDelete)}
        title="Confirmer la suppression du membre"
        itemName={memberToDelete?.nomComplet || memberToDelete?.nom || 'ce membre'}
        onClose={() => setMemberToDelete(null)}
        onConfirm={confirmDeleteMembre}
      />

      {/* Modales Métier */}
      <AddMembreModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={(data) => addMembreMutation.mutateAsync(data)}
      />
      <EditMembreModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        membre={selectedMembre}
        onSubmit={(membre) => editMembreMutation.mutateAsync(membre)}
      />
      <ViewMembreModal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        membre={selectedMembre}
      />
    </div>
  );
}