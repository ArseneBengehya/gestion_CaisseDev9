'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Receipt, PlusCircle, TrendingDown } from 'lucide-react';
import { Depense } from '@/src/types';
import DataTable, { Column } from '@/src/components/ui/DataTable';
import AddDepenseModal from '@/src/components/modals/AddDepenseModal';
import EditDepenseModal from '@/src/components/modals/EditDepenseModal';
import ViewDepenseModal from '@/src/components/modals/ViewDepenseModal';
import Toast from '@/src/components/ui/Toast';
import ConfirmDeleteModal from '@/src/components/ui/ConfirmDeleteModal';
import PageSkeleton from '@/src/components/ui/PageSkeleton';

// Import Firestore
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc,} from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { onSnapshotCached } from '@/src/lib/firestore-cache';
import { addNotification } from '@/src/services/dbService';
import { exportPdf, type PdfColumn } from '@/src/lib/export-pdf';
import { genererNotificationDepense } from '@/src/lib/expense-notifications';
import { isCaisseConfigComplete } from '@/src/lib/caisse-config';
import { fetchCaisseCashBalance } from '@/src/lib/cash-balance';
import { formatDateJJMMAAAA } from '@/src/lib/date-format';
import type { MemberSelectOption } from '@/src/components/ui/MemberMultiSelect';

export default function DepensesPage() {
  const [depenses, setDepenses] = useState<Depense[]>([]);
  const [approbateurs, setApprobateurs] = useState<MemberSelectOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  // Configuration globale de la caisse
  const [caisseConfig, setCaisseConfig] = useState({
    dateDebutCaisse: null as string | null,
  });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [isCaisseConfigured, setIsCaisseConfigured] = useState(false);

  // État Toast pour les notifications
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  const isDepenseEditable = (depense: Depense) => {
    const dateCreation = Date.parse(depense.dateDepense);
    const age = currentTime - dateCreation;
    return Number.isFinite(dateCreation) && age >= 0 && age <= 60_000;
  };

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // États d'ouverture des Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [selectedDepense, setSelectedDepense] = useState<Depense | null>(null);
  const [depenseToDelete, setDepenseToDelete] = useState<Depense | null>(null);

  // 1. LIRE LES PARAMÈTRES DE LA CAISSE (Firestore)
  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'settings', 'caisse_config'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setIsCaisseConfigured(isCaisseConfigComplete(data));
        setCaisseConfig({
          dateDebutCaisse: typeof data.dateDebutCaisse === 'string' && data.dateDebutCaisse
            ? data.dateDebutCaisse
            : null,
        });
      } else {
        setIsCaisseConfigured(false);
        setCaisseConfig({ dateDebutCaisse: null });
      }
      setConfigLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des paramètres de la caisse :', error);
      setIsCaisseConfigured(false);
      setConfigLoaded(true);
      showToast('error', 'Impossible de charger les paramètres de la caisse.');
    });
    return () => unsubConfig();
  }, []);

  // 2. LIRE LES DÉPENSES DEPUIS FIRESTORE EN TEMPS RÉEL
  useEffect(() => {
    const unsubDepenses = onSnapshotCached(collection(db, 'depenses'), (snapshot) => {
      const depensesData: Depense[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          motif: data.motif || '',
          montant: data.montant || 0,
          categorie: data.categorie || 'Autre',
          dateDepense: data.dateDepense || new Date().toISOString().split('T')[0],
          approuvePar: data.approuvePar || '',
        };
      }) as Depense[];

      setDepenses(depensesData);
      setIsLoading(false);
    }, (error) => {
      console.error('Erreur de chargement des dépenses :', error);
      setIsLoading(false);
      showToast('error', 'Impossible de synchroniser les dépenses.');
    });

    return () => unsubDepenses();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshotCached(collection(db, 'membres'), (snapshot) => {
      setApprobateurs(snapshot.docs.flatMap((memberDoc) => {
        const data = memberDoc.data();
        if (data.statut === 'INACTIF' || data.statut === 'SUPPRIME') return [];
        const label = typeof data.nomComplet === 'string' && data.nomComplet.trim()
          ? data.nomComplet.trim()
          : `${data.prenom || ''} ${data.nom || ''}`.trim();
        return label ? [{ id: memberDoc.id, label }] : [];
      }));
    }, (error) => {
      console.error('Erreur de chargement des membres approbateurs :', error);
      showToast('error', 'Impossible de charger la liste des membres.');
    });
    return () => unsubscribe();
  }, []);

  // 3. AJOUTER UNE DÉPENSE DANS FIRESTORE
  const handleAddDepense = async (newDepenseData: { motif: string; montant: number; categorie: string; approuvePar: string }) => {
    try {
      if (!isCaisseConfigured) {
        throw new Error('Veuillez d’abord configurer la caisse dans Règles et Paramètres.');
      }
      if (!Number.isFinite(newDepenseData.montant) || newDepenseData.montant <= 0) {
        throw new Error('Le montant de la dépense doit être supérieur à zéro.');
      }
      const { soldeActuel } = await fetchCaisseCashBalance();
      if (newDepenseData.montant > soldeActuel) {
        throw new Error(`Solde insuffisant : la caisse dispose de ${Math.max(0, soldeActuel).toLocaleString('fr-FR')} FC.`);
      }

      const nouvelleDepense = {
        motif: newDepenseData.motif,
        montant: newDepenseData.montant,
        categorie: newDepenseData.categorie,
        dateDepense: new Date().toISOString(),
        approuvePar: newDepenseData.approuvePar,
      };

      await addDoc(collection(db, 'depenses'), nouvelleDepense);
      const notification = genererNotificationDepense(newDepenseData);
      try {
        await addNotification({
          membreId: 'TOUS',
          ...notification,
        });
      } catch (notificationError) {
        console.error('Erreur lors de l’envoi de la notification de dépense :', notificationError);
        showToast('error', 'Dépense enregistrée, mais la notification n’a pas pu être envoyée.');
        setIsAddOpen(false);
        return;
      }
      showToast('success', `Dépense de ${newDepenseData.montant.toLocaleString()} FC enregistrée avec succès !`);
      setIsAddOpen(false);
    } catch (error) {
      console.error("Erreur lors de l'ajout de la dépense :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de l'enregistrement de la dépense.");
      throw error instanceof Error ? error : new Error("Erreur lors de l'enregistrement de la dépense.");
    }
  };

  // 4. MODIFIER UNE DÉPENSE DANS FIRESTORE
  const handleEditDepense = async (depenseModifiee: Depense) => {
    try {
      const depenseExistante = depenses.find((depense) => depense.id === depenseModifiee.id);
      if (!depenseExistante || !isDepenseEditable(depenseExistante)) {
        throw new Error('La modification est disponible uniquement pendant une minute après l’enregistrement.');
      }
      const augmentationMontant = depenseModifiee.montant - depenseExistante.montant;
      if (augmentationMontant > 0) {
        const { soldeActuel } = await fetchCaisseCashBalance();
        if (augmentationMontant > soldeActuel) {
          throw new Error(`Solde insuffisant : la caisse dispose de ${Math.max(0, soldeActuel).toLocaleString('fr-FR')} FC.`);
        }
      }
      const depenseRef = doc(db, 'depenses', depenseModifiee.id);
      await updateDoc(depenseRef, {
        motif: depenseModifiee.motif,
        montant: depenseModifiee.montant,
        categorie: depenseModifiee.categorie,
        approuvePar: depenseModifiee.approuvePar,
      });
      showToast('success', 'Dépense mise à jour avec succès !');
      setIsEditOpen(false);
    } catch (error) {
      console.error("Erreur lors de la modification de la dépense :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de la mise à jour.");
      throw error instanceof Error ? error : new Error("Erreur lors de la mise à jour.");
    }
  };

  // 5. SUPPRIMER UNE DÉPENSE DANS FIRESTORE
  const confirmDeleteDepense = async () => {
    if (!depenseToDelete) return;
    try {
      if (!isDepenseEditable(depenseToDelete)) {
        throw new Error('La suppression est disponible uniquement pendant une minute après l’enregistrement.');
      }
      await deleteDoc(doc(db, 'depenses', depenseToDelete.id));
      showToast('success', 'Dépense supprimée avec succès !');
      setDepenseToDelete(null);
    } catch (error) {
      console.error("Erreur lors de la suppression de la dépense :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de la suppression.");
    }
  };

  const openEdit = (depense: Depense) => {
    setSelectedDepense(depense);
    setIsEditOpen(true);
  };

  const openView = (depense: Depense) => {
    setSelectedDepense(depense);
    setIsViewOpen(true);
  };

  const columns: Column<Depense>[] = [
    {
      header: 'Motif',
      accessor: (item) => (
        <div>
          <p className="font-semibold text-slate-800 dark:text-white">{item.motif}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Date : {formatDateJJMMAAAA(item.dateDepense)}</p>
        </div>
      ),
    },
    {
      header: 'Catégorie',
      accessor: (item) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {item.categorie}
        </span>
      ),
    },
    {
      header: 'Montant',
      accessor: (item) => (
        <span className="font-semibold ">
          -{item.montant.toLocaleString()} FC
        </span>
      ),
    },
    {
      header: 'Approuvé par',
      accessor: (item) => (
        <span className="text-slate-700 dark:text-slate-300">{item.approuvePar}</span>
      ),
    },
  ];

  const totalDepenses = depenses.reduce((acc, curr) => acc + curr.montant, 0);
  const exportColumns: PdfColumn<Depense>[] = [
    { header: 'Motif', value: (depense) => depense.motif },
    { header: 'Catégorie', value: (depense) => depense.categorie },
    { header: 'Montant (FC)', value: (depense) => depense.montant },
    { header: 'Date', value: (depense) => formatDateJJMMAAAA(depense.dateDepense) },
    { header: 'Approuvé par', value: (depense) => depense.approuvePar },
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

      {!configLoaded || !isCaisseConfigured ? (
        <div role="alert" className="flex min-w-0 flex-col gap-3 rounded-xl  p-4 text-sm text-amber-900  dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 break-words">
            {!configLoaded
              ? ''
              // ? 'Chargement des paramètres de la caisse…'
              : 'La caisse n’est pas encore configurée. Enregistrez ses paramètres avant toute nouvelle dépense.'}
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

      {/* En-tête */}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Gestion des Dépenses</h2>
          <p className="break-words text-sm text-slate-500 dark:text-slate-400">
            Suivi des sorties d&apos;argent (Caisse Dev9 lancée le {caisseConfig.dateDebutCaisse}).
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button
            onClick={() => setIsAddOpen(true)}
            disabled={!configLoaded || !isCaisseConfigured}
            title={!configLoaded
              ? 'Chargement des paramètres.'
              // ? 'Chargement des paramètres.'
              : !isCaisseConfigured
                ? 'Configurez d’abord la caisse dans les paramètres.'
                : undefined}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 sm:w-auto"
          >
            <PlusCircle size={18} />
            Nouvelle Dépense
          </button>
        </div>
      </div>

      {isLoading ? (
        <PageSkeleton layout="cards-table" cards={2} columns={5} rows={6} />
      ) : (
        <>
      {/* Cartes KPI redessinées (compatibles et épurées) */}
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-2">
        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Sorties</span>
            <div className="shrink-0 rounded-lg bg-slate-100 p-2 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <TrendingDown size={18} />
            </div>
          </div>
          <p className="mt-2 break-words text-lg font-extrabold tabular-nums sm:text-xl">
            -{totalDepenses.toLocaleString()} <span className="text-xs font-normal text-slate-500">FC</span>
          </p>
        </div>

        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Nombre de Dépenses</span>
            <div className="shrink-0 rounded-lg bg-slate-100 p-2 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Receipt size={18} />
            </div>
          </div>
          <p className="mt-2 break-words text-lg font-extrabold tabular-nums text-slate-900 dark:text-white sm:text-xl">
            {depenses.length} <span className="text-xs font-normal text-slate-500">Opération(s)</span>
          </p>
        </div>
      </div>

      {/* Tableau des dépenses */}
        <DataTable
          data={depenses}
          columns={columns}
          searchKey="motif"
          searchPlaceholder="Rechercher par motif..."
          exportFilename="rapport-depenses"
          onExport={(rows) => exportPdf('rapport-depenses', exportColumns, rows)}
          onView={openView}
          onEdit={openEdit}
          onDelete={(item) => setDepenseToDelete(item)}
          canEdit={isDepenseEditable}
          canDelete={isDepenseEditable}
        />
        </>
      )}

      {/* Modale de confirmation de suppression */}
      <ConfirmDeleteModal
        isOpen={Boolean(depenseToDelete)}
        title="Confirmer la suppression de la dépense"
        itemName={depenseToDelete?.motif || 'cette dépense'}
        onClose={() => setDepenseToDelete(null)}
        onConfirm={confirmDeleteDepense}
      />

      <AddDepenseModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        membres={approbateurs}
        onSubmit={handleAddDepense}
      />

      <EditDepenseModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        depense={selectedDepense}
        membres={approbateurs}
        onSubmit={handleEditDepense}
      />

      <ViewDepenseModal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        depense={selectedDepense}
      />
    </div>
  );
}