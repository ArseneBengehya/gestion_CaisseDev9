'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { HandCoins, PlusCircle, Clock, Edit, Banknote, History, LoaderCircle } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Emprunt, Membre } from '@/src/types';
import DataTable, { Column } from '@/src/components/ui/DataTable';
import AddEmpruntModal from '@/src/components/modals/AddEmpruntModal';
import EditEmpruntModal from '@/src/components/modals/EditEmpruntModal';
import PayEmpruntModal from '@/src/components/modals/PayEmpruntModal';
import Toast from '@/src/components/ui/Toast';

// Import Firestore
import { collection, onSnapshot, addDoc, updateDoc, doc, getDocs, query, where } from 'firebase/firestore';
import type { DocumentData, QuerySnapshot } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { onSnapshotCached } from '@/src/lib/firestore-cache';
import { addNotification } from '@/src/services/dbService';
import { exportPdf, type PdfColumn } from '@/src/lib/export-pdf';
import PageSkeleton from '@/src/components/ui/PageSkeleton';
import { dateEcheanceSelonDelai, enregistrerPaiementEmprunt, PalierPret, trouverPalierPret,} from '@/src/lib/loans';
import { isCaisseConfigComplete } from '@/src/lib/caisse-config';
import { readNullableAmount } from '@/src/lib/caisse-config';
import { fetchCaisseCashBalance } from '@/src/lib/cash-balance';
import Modal from '@/src/components/ui/Modal';

interface PaiementEmprunt {
  id: string;
  empruntId: string;
  membreId: string;
  nomMembre: string;
  montantVerse: number;
  modePaiement: string;
  datePaiement: string;
}

const formatDatePaiement = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
};

const mapPaymentHistory = (
  snapshot: QuerySnapshot<DocumentData>,
  emprunt: Emprunt
): PaiementEmprunt[] => snapshot.docs.map((paymentDoc) => {
  const data = paymentDoc.data();
  return {
    id: paymentDoc.id,
    empruntId: data.empruntId || emprunt.id,
    membreId: data.membreId || emprunt.membreId,
    nomMembre: data.nomMembre || emprunt.nomMembre,
    montantVerse: Number(data.montantVerse) || 0,
    modePaiement: data.modePaiement || 'Non précisé',
    datePaiement: typeof data.datePaiement === 'string' ? data.datePaiement : '',
  };
}).sort((a, b) => Date.parse(b.datePaiement) - Date.parse(a.datePaiement));

const estDansDelaiModification = (emprunt: Emprunt, maintenant: number): boolean => {
  const dateCreation = Date.parse(emprunt.createdAt || emprunt.dateEmprunt);
  const delaiDepuisCreation = maintenant - dateCreation;
  return Number.isFinite(dateCreation) && delaiDepuisCreation >= 0 && delaiDepuisCreation <= 120_000;
};

export default function EmpruntsPage() {
  const [emprunts, setEmprunts] = useState<Emprunt[]>([]);
  const [membres, setMembres] = useState<Membre[]>([]);
  const [paliers, setPaliers] = useState<PalierPret[]>([]);
  const [reserveMinimumPercent, setReserveMinimumPercent] = useState<number | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [isCaisseConfigured, setIsCaisseConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const queryClient = useQueryClient();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [selectedEmprunt, setSelectedEmprunt] = useState<Emprunt | null>(null);
  const [historyEmprunt, setHistoryEmprunt] = useState<Emprunt | null>(null);
  const paymentHistoryQuery = useQuery({
    queryKey: ['emprunts', 'payment-history', historyEmprunt?.id ?? null],
    enabled: Boolean(historyEmprunt?.id),
    staleTime: 0,
    queryFn: async () => {
      if (!historyEmprunt) throw new Error('Aucun emprunt n’est sélectionné.');
      const paymentsQuery = query(
        collection(db, 'paiements_emprunts'),
        where('empruntId', '==', historyEmprunt.id)
      );
      const snapshot = await getDocs(paymentsQuery);
      return mapPaymentHistory(snapshot, historyEmprunt);
    },
  });

  // État Toast pour les notifications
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

  useEffect(() => {
    if (!historyEmprunt) return;

    const historyQuery = query(
      collection(db, 'paiements_emprunts'),
      where('empruntId', '==', historyEmprunt.id)
    );
    return onSnapshot(
      historyQuery,
      (snapshot) => {
        queryClient.setQueryData(
          ['emprunts', 'payment-history', historyEmprunt.id],
          mapPaymentHistory(snapshot, historyEmprunt)
        );
      },
      (error) => {
        console.error('Erreur de synchronisation de l’historique des remboursements :', error);
        showToast('error', 'Impossible de synchroniser l’historique des remboursements.');
      }
    );
  }, [historyEmprunt, queryClient, showToast]);

  const canCreateLoans = configLoaded && isCaisseConfigured &&
    reserveMinimumPercent !== null && paliers.length > 0;

  const payEmpruntMutation = useMutation({
    mutationFn: ({
      empruntId,
      montantVerse,
      modePaiement,
    }: {
      empruntId: string;
      montantVerse: number;
      modePaiement: string;
    }) => enregistrerPaiementEmprunt(empruntId, montantVerse, modePaiement),
    onSuccess: async (paiement, variables) => {
      showToast('success', `Paiement de ${variables.montantVerse.toLocaleString('fr-FR')} FC enregistré pour ${paiement.nomMembre}.`);
      setIsPayOpen(false);
      await queryClient.invalidateQueries({
        queryKey: ['emprunts', 'payment-history', variables.empruntId],
        exact: true,
      });
      try {
        await addNotification({
          membreId: 'TOUS',
          titre: 'Remboursement d’emprunt enregistré',
          message: `${paiement.nomMembre} a remboursé ${variables.montantVerse.toLocaleString('fr-FR')} FC (${variables.modePaiement}).`,
          type: 'succes',
        });
      } catch (notificationError) {
        console.error('Erreur lors de la notification du remboursement :', notificationError);
        showToast('error', 'Paiement enregistré, mais la notification n’a pas pu être envoyée.');
      }
    },
    onError: (error) => {
      console.error('Erreur lors de l’enregistrement du remboursement :', error);
      showToast('error', error instanceof Error ? error.message : 'Impossible d’enregistrer le remboursement.');
    },
  });

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'settings', 'caisse_config'), (snapshot) => {
      if (!snapshot.exists()) {
        setPaliers([]);
        setReserveMinimumPercent(null);
        setIsCaisseConfigured(false);
        setConfigLoaded(true);
        return;
      }
      const data = snapshot.data();
      setIsCaisseConfigured(isCaisseConfigComplete(data));
      const reservePercent = readNullableAmount(data.reserveMinimumPercent);
      setReserveMinimumPercent(reservePercent !== null && reservePercent >= 0 && reservePercent <= 100
        ? reservePercent
        : null);
      if (Array.isArray(data.paliersPrets)) setPaliers(data.paliersPrets as PalierPret[]);
      else setPaliers([]);
      setConfigLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des règles d’emprunt :', error);
      setPaliers([]);
      setReserveMinimumPercent(null);
      setIsCaisseConfigured(false);
      setConfigLoaded(true);
      showToast('error', 'Impossible de charger les règles d’emprunt.');
    });
    return () => unsubscribe();
  }, [showToast]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // 1. ÉCOUTER LES MEMBRES DEPUIS FIRESTORE
  useEffect(() => {
    const unsubMembres = onSnapshotCached(collection(db, 'membres'), (snapshot) => {
      const membresList: Membre[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          nom: data.nom || '',
          prenom: data.prenom || '',
          nomComplet: data.nomComplet || `${data.prenom || ''} ${data.nom || ''}`.trim(),
          telephone: data.telephone || '',
          photoUrl: data.photoUrl || data.avatarUrl || '',
          avatarUrl: data.avatarUrl || '',
          statut: data.statut || 'ACTIF',
        } as Membre;
      });
      setMembres(membresList);
    }, (error) => {
      console.error('Erreur de synchronisation des membres pour les emprunts :', error);
      showToast('error', 'Impossible de synchroniser les membres.');
    });

    return () => unsubMembres();
  }, [showToast]);

  // 2. ÉCOUTER LES EMPRUNTS DEPUIS FIRESTORE EN TEMPS RÉEL
  useEffect(() => {
    const unsubEmprunts = onSnapshotCached(collection(db, 'emprunts'), (snapshot) => {
      const empruntsList: Emprunt[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const montantTotalARembourser = Number(data.montantTotalARembourser) || 0;
        const montantPaye = Number(data.montantPaye ?? (data.statut === 'Remboursé' ? montantTotalARembourser : 0)) || 0;
        const montantRestant = Math.max(0, montantTotalARembourser - montantPaye);
        const statut: Emprunt['statut'] = montantRestant === 0
          ? 'À jour'
          : montantPaye > 0
            ? 'En cours'
            : data.statut === 'En retard'
              ? 'En retard'
              : 'En attente';
        return {
          id: docSnap.id,
          membreId: data.membreId || '',
          nomMembre: data.nomMembre || 'Membre',
          montantEmprunte: data.montantEmprunte || 0,
          tauxInteret: data.tauxInteret || 0,
          montantTotalARembourser,
          montantPaye,
          montantRestant,
          dateDernierPaiement: data.dateDernierPaiement || '',
          createdAt: data.createdAt || data.dateEmprunt || '',
          dateEmprunt: data.dateEmprunt || data.createdAt || '',
          dateEcheance: data.dateEcheance || '',
          statut,
        } as Emprunt;
      });

      setEmprunts(empruntsList);
      setIsLoading(false);
    }, (error) => {
      console.error('Erreur de synchronisation des emprunts :', error);
      setIsLoading(false);
      showToast('error', 'Impossible de synchroniser les emprunts.');
    });

    return () => unsubEmprunts();
  }, [showToast]);

  // 3. AJOUTER UN EMPRUNT DANS FIRESTORE
  const handleAddEmprunt = async (data: {
    membreId: string;
    montantEmprunte: number;
    tauxInteret: number;
    dateEcheance: string;
  }) => {
    try {
      if (!isCaisseConfigured) {
        throw new Error('Veuillez d’abord configurer la caisse dans Règles et Paramètres.');
      }
      if (reserveMinimumPercent === null) {
        throw new Error('Définissez la réserve minimale dans Règles et Paramètres avant tout nouvel emprunt.');
      }
      if (paliers.length === 0) {
        throw new Error('Configurez les paliers de pourcentage dans les paramètres avant tout nouvel emprunt.');
      }
      const palier = trouverPalierPret(data.montantEmprunte, paliers);
      if (!palier || palier.taux !== data.tauxInteret) {
        throw new Error('Le montant ou le taux ne respecte pas les règles configurées.');
      }
      const { totalContributions, soldeActuel } = await fetchCaisseCashBalance();
      if (data.montantEmprunte > soldeActuel) {
        throw new Error(`Solde insuffisant : la caisse dispose de ${Math.max(0, soldeActuel).toLocaleString('fr-FR')} FC.`);
      }
      const reserveMinimum = (totalContributions * reserveMinimumPercent) / 100;
      if (soldeActuel <= reserveMinimum || soldeActuel - data.montantEmprunte <= reserveMinimum) {
        throw new Error(`Cet emprunt doit laisser au moins ${reserveMinimum.toLocaleString('fr-FR')} FC en réserve (${reserveMinimumPercent}% des contributions).`);
      }
      const dateMaximale = dateEcheanceSelonDelai(palier.delai);
      if (dateMaximale && data.dateEcheance > dateMaximale) {
        throw new Error(`L’échéance doit respecter le délai configuré de ${palier.delai}.`);
      }
      const membreTrouve = membres.find((m) => m.id === data.membreId);
      const nomMembre = membreTrouve 
        ? (membreTrouve.nomComplet || `${membreTrouve.prenom} ${membreTrouve.nom}`) 
        : 'Membre Inconnu';
      
      const montantInteret = (data.montantEmprunte * data.tauxInteret) / 100;
      const montantTotalARembourser = data.montantEmprunte + montantInteret;
      const dateEmprunt = new Date().toISOString();

      await addDoc(collection(db, 'emprunts'), {
        membreId: data.membreId,
        nomMembre,
        montantEmprunte: data.montantEmprunte,
        tauxInteret: data.tauxInteret,
        montantTotalARembourser,
        montantPaye: 0,
        montantRestant: montantTotalARembourser,
        createdAt: dateEmprunt,
        dateEmprunt,
        dateEcheance: data.dateEcheance,
        statut: 'En attente',
      });
      await addNotification({
        membreId: 'TOUS',
        titre: 'Nouvel emprunt',
        message: `Un emprunt a été enregistré pour ${nomMembre}.`,
        type: 'info',
      });

      showToast('success', "Emprunt enregistré avec succès !");
      setIsAddOpen(false);
    } catch (error) {
      console.error("Erreur lors de l'ajout de l'emprunt :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de l'enregistrement de l'emprunt.");
    }
  };

  // 4. MODIFIER UN EMPRUNT DANS FIRESTORE
  const handleEditEmprunt = async (empruntModifie: Emprunt) => {
    try {
      if (!isCaisseConfigured || paliers.length === 0) {
        throw new Error('Configurez la caisse et les paliers de pourcentage avant de modifier un emprunt.');
      }
      if (reserveMinimumPercent === null) {
        throw new Error('Définissez la réserve minimale dans Règles et Paramètres avant de modifier un emprunt.');
      }
      if (!selectedEmprunt || !estDansDelaiModification(selectedEmprunt, currentTime)) {
        setIsEditOpen(false);
        throw new Error("Le délai de modification de deux minutes est dépassé.");
      }
      const palier = trouverPalierPret(empruntModifie.montantEmprunte, paliers);
      if (!palier || palier.taux !== empruntModifie.tauxInteret) {
        throw new Error('Le montant ou le taux ne respecte pas les règles configurées.');
      }
      const dateMaximale = dateEcheanceSelonDelai(palier.delai, new Date(selectedEmprunt.createdAt || selectedEmprunt.dateEmprunt));
      if (dateMaximale && empruntModifie.dateEcheance > dateMaximale) {
        throw new Error(`L’échéance doit respecter le délai configuré de ${palier.delai}.`);
      }
      const montantRestant = Math.max(0, empruntModifie.montantTotalARembourser - (selectedEmprunt.montantPaye || 0));
      if (empruntModifie.montantTotalARembourser < (selectedEmprunt.montantPaye || 0)) {
        throw new Error('Le nouveau total ne peut pas être inférieur au montant déjà payé.');
      }
      const augmentationEmprunt = empruntModifie.montantEmprunte - selectedEmprunt.montantEmprunte;
      if (augmentationEmprunt > 0) {
        const { totalContributions, soldeActuel } = await fetchCaisseCashBalance();
        if (augmentationEmprunt > soldeActuel) {
          throw new Error(`Solde insuffisant : la caisse dispose de ${Math.max(0, soldeActuel).toLocaleString('fr-FR')} FC.`);
        }
        const reserveMinimum = (totalContributions * reserveMinimumPercent) / 100;
        if (soldeActuel - augmentationEmprunt <= reserveMinimum) {
          throw new Error(`Cette modification doit laisser au moins ${reserveMinimum.toLocaleString('fr-FR')} FC en réserve.`);
        }
      }
      const empruntRef = doc(db, 'emprunts', empruntModifie.id);
      await updateDoc(empruntRef, {
        montantEmprunte: empruntModifie.montantEmprunte,
        tauxInteret: empruntModifie.tauxInteret,
        montantTotalARembourser: empruntModifie.montantTotalARembourser,
        montantRestant,
        statut: montantRestant === 0
          ? 'À jour'
          : (selectedEmprunt.montantPaye || 0) > 0
            ? 'En cours'
            : 'En attente',
        dateEcheance: empruntModifie.dateEcheance,
      });
      showToast('success', "Emprunt mis à jour avec succès !");
      setIsEditOpen(false);
    } catch (error) {
      console.error("Erreur lors de la modification de l'emprunt :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de la mise à jour.");
    }
  };

  const handlePayEmprunt = (empruntId: string, montantVerse: number, modePaiement: string) =>
    payEmpruntMutation.mutateAsync({ empruntId, montantVerse, modePaiement }).then(
      () => undefined,
      () => undefined
    );

  const openPaymentHistory = (emprunt: Emprunt) => {
    setHistoryEmprunt(emprunt);
  };

  const openEditModal = (emprunt: Emprunt) => {
    if (!canCreateLoans) {
      showToast('error', 'Configurez la caisse et les paliers de pourcentage dans les paramètres.');
      return;
    }
    if (!estDansDelaiModification(emprunt, currentTime)) {
      showToast('error', 'Le délai de modification de deux minutes est dépassé.');
      return;
    }
    setSelectedEmprunt(emprunt);
    setIsEditOpen(true);
  };

  const columns: Column<Emprunt>[] = [
    {
      header: 'Membre',
      accessor: (item) => {
        const membreLie = membres.find((membre) => membre.id === item.membreId);
        const photoUrl = membreLie?.photoUrl || membreLie?.avatarUrl;
        return (
          <div className="flex items-center gap-3">
            {photoUrl ? (
              <img src={photoUrl} alt={`Photo de ${item.nomMembre}`} className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700" />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {(item.nomMembre || 'M').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-slate-900 dark:text-white">{item.nomMembre}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Emprunté le : {new Date(item.dateEmprunt).toLocaleDateString('fr-FR')}</p>
            </div>
          </div>
        );
      },
    },
    {
      header: 'Montant Prêté',
      accessor: (item) => (
        <span className="font-semibold text-slate-900 dark:text-white">
          {item.montantEmprunte.toLocaleString()} FC
        </span>
      ),
    },
    {
      header: 'Total à Rembourser',
      accessor: (item) => (
        <div>
          <span className="font-extrabold text-slate-900 dark:text-white">
            {item.montantTotalARembourser.toLocaleString()} FC
          </span>
          <p className="text-xs text-slate-400">Payé : {(item.montantPaye || 0).toLocaleString()} FC · Solde : {(item.montantRestant ?? item.montantTotalARembourser).toLocaleString()} FC</p>
          {item.dateDernierPaiement && <p className="text-xs text-slate-400">Dernier paiement : {new Date(item.dateDernierPaiement).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
        </div>
      ),
    },
    {
      header: 'Échéance',
      accessor: 'dateEcheance',
    },
    {
      header: 'Statut',
      accessor: (item) => {
        const styles: Record<string, string> = {
          'En cours': 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
          'En attente': 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
          'À jour': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
          Remboursé: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
          'En retard': 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
        };
        return (
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${styles[item.statut] || 'bg-slate-100 text-slate-800'}`}>
            {item.statut}
          </span>
        );
      },
    },
    {
      header: 'Historique des paiements',
      accessor: (item) => (
        <button
          type="button"
          onClick={() => void openPaymentHistory(item)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          title={`Afficher les remboursements de ${item.nomMembre}`}
        >
          <History size={14} /> Historique
        </button>
      ),
      exportValue: () => '',
    },
    ...(emprunts.some((emprunt) => estDansDelaiModification(emprunt, currentTime)) ? [{
      header: 'Actions',
      accessor: (item) => {
        const estModifiable = estDansDelaiModification(item, currentTime);
        const solde = item.montantRestant ?? item.montantTotalARembourser;
        return (
        <div className="flex items-center gap-2">
          {solde > 0 && (
            <>
              {estModifiable && (
              <button
                onClick={() => openEditModal(item)}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors"
                title="Modification disponible pendant deux minutes"
              >
                <Edit size={14} />
              </button>
              )}
            </>
          )}
        </div>
        );
      },
    } as Column<Emprunt>] : []),
  ];

  const totalEncours = emprunts
    .reduce((acc, curr) => acc + (curr.montantRestant ?? curr.montantTotalARembourser), 0);

  const exportColumns: PdfColumn<Emprunt>[] = [
    { header: 'Membre', value: (emprunt) => emprunt.nomMembre },
    { header: 'Montant emprunté (FC)', value: (emprunt) => emprunt.montantEmprunte },
    { header: 'Taux (%)', value: (emprunt) => emprunt.tauxInteret },
    { header: 'Total à rembourser (FC)', value: (emprunt) => emprunt.montantTotalARembourser },
    { header: 'Montant payé (FC)', value: (emprunt) => emprunt.montantPaye ?? 0 },
    { header: 'Solde restant (FC)', value: (emprunt) => emprunt.montantRestant ?? emprunt.montantTotalARembourser },
    { header: 'Date emprunt', value: (emprunt) => emprunt.dateEmprunt },
    { header: 'Date échéance', value: (emprunt) => emprunt.dateEcheance },
    { header: 'Dernier paiement', value: (emprunt) => emprunt.dateDernierPaiement || '—' },
    { header: 'Statut', value: (emprunt) => emprunt.statut },
  ];

  return (
    <div className="relative w-full min-w-0 max-w-full space-y-6">
      {/* Toast de notification */}
      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {!canCreateLoans ? (
        <div role="alert" className="flex min-w-0 flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 break-words">
            {!configLoaded
              ? ''
              // ? 'Chargement des paramètres de la caisse…'
              : !isCaisseConfigured
                ? 'La caisse n’est pas configurée. Enregistrez ses paramètres avant tout nouvel emprunt.'
                : 'Aucun palier de pourcentage n’est configuré. Ajoutez-en un dans les paramètres pour autoriser les emprunts.'}
          </p>
          {configLoaded && (
            <Link
              href="/dashboard/regles?tab=parametres"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold transition-colors hover:bg-amber-100 dark:border-amber-800 dark:hover:bg-amber-900/50"
            >
              Configurer la caisse
            </Link>
          )}
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Gestion des Emprunts & Crédits</h2>
          <p className="break-words text-sm text-slate-500 dark:text-slate-400">
            Suivez les prêts accordés aux membres de la Caisse Dev9 et les remboursements en temps réel.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-full">
          <button
            onClick={() => setIsAddOpen(true)}
            disabled={!canCreateLoans}
            title={!configLoaded
              ? 'Chargement des paramètres.'
              : !isCaisseConfigured
                ? 'Configurez d’abord la caisse dans les paramètres.'
                : paliers.length === 0
                  ? 'Configurez les paliers de pourcentage dans les paramètres.'
                  : undefined}
            className="inline-flex min-w-0 items-center justify-center gap-2 rounded-xl bg-blue-500 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 sm:px-4"
          >
            <PlusCircle size={18} /> Emprunter
          </button>
          <span title={emprunts.every((emprunt) => (emprunt.montantRestant ?? emprunt.montantTotalARembourser) <= 0) ? 'Aucun emprunt ne reste à rembourser.' : undefined}>
            <button
              onClick={() => setIsPayOpen(true)}
              disabled={emprunts.every((emprunt) => (emprunt.montantRestant ?? emprunt.montantTotalARembourser) <= 0)}
              className="inline-flex min-w-43 items-center justify-center gap-2 rounded-xl bg-blue-500 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 sm:px-4"
            >
              <Banknote size={18} /> Payer
            </button>
          </span>
        </div>
      </div>

      {isLoading ? (
        <PageSkeleton layout="cards-table" cards={2} columns={6} rows={6} />
      ) : (
        <>
      {/* Cartes KPI redessinées (plus compactes et épurées) */}
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-2">
        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Créances en cours</span>
            <div className="shrink-0 rounded-lg bg-slate-100 p-2 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <HandCoins size={18} />
            </div>
          </div>
          <p className="mt-2 break-words text-lg font-extrabold tabular-nums text-slate-900 dark:text-white sm:text-xl">
            {totalEncours.toLocaleString()} <span className="text-xs font-normal text-slate-500">FC</span>
          </p>
        </div>

        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Emprunts Actifs</span>
            <div className="shrink-0 rounded-lg bg-slate-100 p-2 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Clock size={18} />
            </div>
          </div>
          <p className="mt-2 break-words text-lg font-extrabold tabular-nums text-slate-900 dark:text-white sm:text-xl">
            {emprunts.filter((e) => (e.montantRestant ?? e.montantTotalARembourser) > 0).length} <span className="text-xs font-normal text-slate-500">Prêt(s)</span>
          </p>
        </div>
      </div>

      {/* Tableau des emprunts */}
        <DataTable
          data={emprunts}
          columns={columns}
          searchKey="nomMembre"
          searchPlaceholder="Rechercher par nom de membre..."
          exportFilename="rapport-emprunts"
          onExport={(rows) => exportPdf('rapport-emprunts', exportColumns, rows)}
        />

        </>
      )}

      {/* Modal d'ajout */}
      <AddEmpruntModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        membres={membres}
        paliers={paliers}
        onSubmit={handleAddEmprunt}
      />

      {/* Modal de modification */}
      <EditEmpruntModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        emprunt={selectedEmprunt}
        paliers={paliers}
        onSubmit={handleEditEmprunt}
      />
      <PayEmpruntModal
        isOpen={isPayOpen}
        onClose={() => setIsPayOpen(false)}
        emprunts={emprunts}
        isSubmitting={payEmpruntMutation.isPending}
        onSubmit={handlePayEmprunt}
      />
      <Modal
        isOpen={Boolean(historyEmprunt)}
        onClose={() => setHistoryEmprunt(null)}
        title="Historique des remboursements"
        subtitle={historyEmprunt ? `Paiements effectués pour l’emprunt de ${historyEmprunt.nomMembre}.` : undefined}
        maxWidth="2xl"
      >
        {paymentHistoryQuery.isPending ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <LoaderCircle size={18} className="animate-spin" /> Chargement de l’historique…
          </div>
        ) : paymentHistoryQuery.isError && !paymentHistoryQuery.data ? (
          <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
            Impossible de charger l’historique des paiements. Réessayez en fermant puis en rouvrant la fenêtre.
          </p>
        ) : !paymentHistoryQuery.data?.length ? (
          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Aucun remboursement n’a encore été enregistré pour cet emprunt.</p>
        ) : (
          <>
            {paymentHistoryQuery.isError && (
              <p role="alert" className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                L’actualisation a échoué ; les données précédemment chargées sont affichées.
              </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Date du paiement</th>
                    <th className="px-4 py-3 font-semibold">Montant versé</th>
                    <th className="px-4 py-3 font-semibold">Mode de paiement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paymentHistoryQuery.data?.map((paiement) => (
                    <tr key={paiement.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{formatDatePaiement(paiement.datePaiement)}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900 dark:text-white">{paiement.montantVerse.toLocaleString('fr-FR')} FC</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">{paiement.modePaiement}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}