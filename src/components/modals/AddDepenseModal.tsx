'use client';

import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import Modal from '../ui/Modal';
import MemberMultiSelect, { type MemberSelectOption } from '@/src/components/ui/MemberMultiSelect';

interface AddDepenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  membres: MemberSelectOption[];
  onSubmit: (depense: { motif: string; montant: number; categorie: string; approuvePar: string }) => void | Promise<void>;
}

const CATEGORIES = ['Logistique', 'Événement', 'Aide Sociale', 'Transport', 'Autre'];
const TOUT_LE_MONDE = 'Approuvé par tout le monde';

export default function AddDepenseModal({
  isOpen,
  onClose,
  membres,
  onSubmit,
}: AddDepenseModalProps) {
  const [motif, setMotif] = useState('');
  const [montant, setMontant] = useState('');
  const [categorie, setCategorie] = useState('Logistique');
  const [categoriePersonnalisee, setCategoriePersonnalisee] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const resetForm = () => {
    setMotif('');
    setMontant('');
    setCategorie('Logistique');
    setCategoriePersonnalisee('');
    setSelectedMemberIds([]);
    setErrorMessage('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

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
        motif: motif.trim(),
        montant: Number(montant),
        categorie: categoryValue,
        approuvePar,
      });
      resetForm();
      onClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'La dépense n’a pas pu être enregistrée.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Enregistrer une nouvelle dépense"
      subtitle="Renseignez le motif, le montant, la catégorie et les personnes ayant approuvé la dépense."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="expense-reason" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Motif de la dépense</label>
          <input
            id="expense-reason"
            type="text"
            required
            value={motif}
            onChange={(event) => setMotif(event.target.value)}
            placeholder="Ex. Achat de fournitures de bureau"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label htmlFor="expense-amount" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Montant (FC)</label>
          <input
            id="expense-amount"
            type="number"
            required
            min="1"
            value={montant}
            onChange={(event) => setMontant(event.target.value)}
            placeholder="Montant à dépenser"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label htmlFor="expense-category" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Catégorie</label>
          <select
            id="expense-category"
            value={categorie}
            onChange={(event) => setCategorie(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>

        {categorie === 'Autre' && (
          <div>
            <label htmlFor="expense-custom-category" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Catégorie personnalisée</label>
            <input
              id="expense-custom-category"
              type="text"
              required
              value={categoriePersonnalisee}
              onChange={(event) => setCategoriePersonnalisee(event.target.value)}
              placeholder="Ex. Réparation"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Approuvé par</label>
          <MemberMultiSelect
            members={membres}
            selectedIds={selectedMemberIds}
            onChange={setSelectedMemberIds}
          />
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Recherchez des membres, sélectionnez plusieurs personnes ou choisissez « Tout le monde ».
          </p>
        </div>

        {errorMessage && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {errorMessage}
          </p>
        )}

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Annuler
          </button>
          <span title={selectedMemberIds.length === 0 ? 'Sélectionnez les approbateurs avant l’enregistrement.' : undefined}>
            <button
              type="submit"
              disabled={isSubmitting || selectedMemberIds.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
            >
              {isSubmitting ? 'Enregistrement...' : 'Enregistrer la dépense'}
            </button>
          </span>
        </div>
      </form>
    </Modal>
  );
}
