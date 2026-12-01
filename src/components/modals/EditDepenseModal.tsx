'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Depense } from '@/src/types';
import Modal from '../ui/Modal';
import MemberMultiSelect, { type MemberSelectOption } from '@/src/components/ui/MemberMultiSelect';

interface EditDepenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  depense: Depense | null;
  membres: MemberSelectOption[];
  onSubmit: (depenseModifiee: Depense) => void | Promise<void>;
}

const CATEGORIES = ['Logistique', 'Événement', 'Aide Sociale', 'Transport', 'Autre'];
const TOUT_LE_MONDE = 'Approuvé par tout le monde';

export default function EditDepenseModal({
  isOpen,
  onClose,
  depense,
  membres,
  onSubmit,
}: EditDepenseModalProps) {
  const [motif, setMotif] = useState('');
  const [montant, setMontant] = useState('');
  const [categorie, setCategorie] = useState('Logistique');
  const [categoriePersonnalisee, setCategoriePersonnalisee] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!depense) return;
    setMotif(depense.motif);
    setMontant(depense.montant.toString());
    if (CATEGORIES.includes(depense.categorie)) {
      setCategorie(depense.categorie);
      setCategoriePersonnalisee('');
    } else {
      setCategorie('Autre');
      setCategoriePersonnalisee(depense.categorie);
    }
    if (depense.approuvePar === TOUT_LE_MONDE) {
      setSelectedMemberIds(membres.map((member) => member.id));
    } else {
      const savedNames = new Set(depense.approuvePar.split(',').map((name) => name.trim()));
      setSelectedMemberIds(membres.filter((member) => savedNames.has(member.label)).map((member) => member.id));
    }
    setErrorMessage('');
  }, [depense, membres]);

  if (!depense) return null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (selectedMemberIds.length === 0) {
      setErrorMessage('Sélectionnez au moins un approbateur ou choisissez « Tout le monde ».');
      return;
    }

    const categoryValue = categorie === 'Autre' ? categoriePersonnalisee.trim() : categorie;
    if (!categoryValue) {
      setErrorMessage('Saisissez une catégorie personnalisée.');
      return;
    }

    const allMembersSelected = membres.length > 0 && selectedMemberIds.length === membres.length;
    const approuvePar = allMembersSelected
      ? TOUT_LE_MONDE
      : membres
        .filter((member) => selectedMemberIds.includes(member.id))
        .map((member) => member.label)
        .join(', ');

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      await onSubmit({
        ...depense,
        motif: motif.trim(),
        montant: Number(montant),
        categorie: categoryValue,
        approuvePar,
      });
      onClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'La dépense n’a pas pu être mise à jour.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClassName = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white';
  const hasUnmatchedApprover = depense.approuvePar !== TOUT_LE_MONDE &&
    selectedMemberIds.length === 0 && Boolean(depense.approuvePar);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      title="Modifier la dépense"
      subtitle="Mettez à jour le motif, le montant, la catégorie et les approbateurs."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="edit-expense-reason" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Motif de la dépense</label>
          <input id="edit-expense-reason" value={motif} onChange={(event) => setMotif(event.target.value)} required className={inputClassName} />
        </div>
        <div>
          <label htmlFor="edit-expense-amount" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Montant (FC)</label>
          <input id="edit-expense-amount" type="number" min="1" value={montant} onChange={(event) => setMontant(event.target.value)} required className={inputClassName} />
        </div>
        <div>
          <label htmlFor="edit-expense-category" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Catégorie</label>
          <select id="edit-expense-category" value={categorie} onChange={(event) => setCategorie(event.target.value)} className={inputClassName}>
            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        {categorie === 'Autre' && (
          <div>
            <label htmlFor="edit-expense-custom-category" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Catégorie personnalisée</label>
            <input id="edit-expense-custom-category" value={categoriePersonnalisee} onChange={(event) => setCategoriePersonnalisee(event.target.value)} required className={inputClassName} />
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Approuvé par</label>
          <MemberMultiSelect members={membres} selectedIds={selectedMemberIds} onChange={setSelectedMemberIds} />
          {hasUnmatchedApprover && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              Ancienne mention enregistrée : {depense.approuvePar}. Sélectionnez les approbateurs actuels pour la remplacer.
            </p>
          )}
        </div>

        {errorMessage && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {errorMessage}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            Annuler
          </button>
          <span title={selectedMemberIds.length === 0 ? 'Sélectionnez les approbateurs avant l’enregistrement.' : undefined}>
            <button type="submit" disabled={isSubmitting || selectedMemberIds.length === 0} className="rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white">
              {isSubmitting ? 'Mise à jour...' : 'Mettre à jour'}
            </button>
          </span>
        </div>
      </form>
    </Modal>
  );
}
