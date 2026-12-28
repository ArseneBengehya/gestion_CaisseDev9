'use client';

import React, { useState, useEffect } from 'react';
import { Coins, Calendar, Percent, User, Info } from 'lucide-react';
import { Membre } from '@/src/types';
import Modal from '../ui/Modal';
import { dateEcheanceSelonDelai, PalierPret, trouverPalierPret } from '@/src/lib/loans';

interface AddEmpruntModalProps {
  isOpen: boolean;
  onClose: () => void;
  membres: Membre[];
  paliers: PalierPret[];
  onSubmit: (data: {
    membreId: string;
    montantEmprunte: number;
    tauxInteret: number;
    dateEcheance: string;
  }) => void;
}

export default function AddEmpruntModal({
  isOpen,
  onClose,
  membres,
  paliers,
  onSubmit,
}: AddEmpruntModalProps) {
  const [membreId, setMembreId] = useState('');
  const [montant, setMontant] = useState('');
  const [dateEcheance, setDateEcheance] = useState('');

  const montantNum = parseFloat(montant) || 0;
  const palierTrouve = trouverPalierPret(montantNum, paliers);
  const dateEcheanceMax = palierTrouve ? dateEcheanceSelonDelai(palierTrouve.delai) : null;

  useEffect(() => {
    setDateEcheance(dateEcheanceMax || '');
  }, [dateEcheanceMax]);

  const tauxNum = palierTrouve?.taux || 0;
  const montantInteret = (montantNum * tauxNum) / 100;
  const totalARembourser = montantNum + montantInteret;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!membreId || !montant || !dateEcheance) {
      alert('Veuillez remplir tous les champs obligatoires.');
      return;
    }
    if (!palierTrouve) {
      alert('Le montant ne correspond à aucun palier configuré dans les paramètres.');
      return;
    }
    if (dateEcheanceMax && dateEcheance > dateEcheanceMax) {
      alert(`La date d’échéance doit respecter le délai de ${palierTrouve.delai} configuré.`);
      return;
    }

    onSubmit({
      membreId,
      montantEmprunte: montantNum,
      tauxInteret: palierTrouve.taux,
      dateEcheance,
    });

    setMembreId('');
    setMontant('');
    setDateEcheance('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Octroyer un emprunt"
      subtitle="Sélectionnez le membre, le montant et l’échéance selon les paliers configurés."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Sélection du membre */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300  mb-1">
            Membre Emprunteur
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 ">
              <User size={16} />
            </span>
            <select
              required
              value={membreId}
              onChange={(e) => setMembreId(e.target.value)}
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black  dark:border-white/40 dark:bg-slate-800 dark:text-white dark:placeholder:text-zinc-500  dark:focus:ring-white/10"
            >
              <option value="">Sélectionner un membre...</option>
              {membres.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nomComplet || `${m.prenom} ${m.nom}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Montant de l'emprunt */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300  mb-1">
            Montant de l'emprunt (FC)
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Coins size={16} />
            </span>
            <input
              type="number"
              required
              min="1000"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="tapez le montant à emprunter"
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black  dark:border-white/40 dark:bg-slate-800 dark:text-white dark:placeholder:text-zinc-500  dark:focus:ring-white/10"
            />
          </div>
        </div>

        {/* Taux d'intérêt défini par le palier configuré */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 ">
              Taux d'intérêt (%)
            </label>
            <span className="text-[11px] flex items-center gap-1 font-medium">
              <Info size={12} /> Selon le palier
            </span>
          </div>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Percent size={16} />
            </span>
            <input type="text" readOnly value={palierTrouve ? `${palierTrouve.taux}%` : ''} placeholder="Aucun palier pour ce montant" className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black  dark:border-white/40 dark:bg-slate-800 dark:text-white dark:placeholder:text-zinc-500  dark:focus:ring-white/10" />
          </div>
          {montantNum > 0 && !palierTrouve && <p className="mt-1 text-xs text-rose-600">Ce montant ne respecte aucun palier configuré.</p>}
          {palierTrouve && <p className="mt-1 text-xs text-slate-500">Délai configuré : {palierTrouve.delai}</p>}
        </div>

        {/* Carte de calcul dynamique de l'intérêt et du total */}
        {montantNum > 0 && (
          <div className="p-4 space-y-1">
            <p className="text-xs font-semibold ">
              Récapitulatif de l'Emprunt
            </p>
            <div className="flex justify-between text-sm text-slate-700 dark:text-slate-300">
              <span>Intérêt ({tauxNum}%) :</span>
              <span className="font-bold font-serif">+{montantInteret.toLocaleString()} FC</span>
            </div>
            <div className="flex justify-between text-sm font-semibold pt-1 border-t border-blue-200 dark:border-blue-900">
              <span>Total à rembourser :</span>
              <span className='font-serif'>{totalARembourser.toLocaleString()} FC</span>
            </div>
          </div>
        )}

        {/* Date d'échéance */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Date limite de remboursement (Échéance)
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Calendar size={16} />
            </span>
            <input
              type="date"
              required
              value={dateEcheance}
              min={new Date().toISOString().slice(0, 10)}
              max={dateEcheanceMax || undefined}
              onChange={(e) => setDateEcheance(e.target.value)}
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black  dark:border-white/40 dark:bg-slate-800 dark:text-white dark:placeholder:text-zinc-500  dark:focus:ring-white/10"
            />
          </div>
        </div>

        {/* Boutons d'action */}
        <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!palierTrouve}
            className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-600 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            Valider l'emprunt
          </button>
        </div>
      </form>
    </Modal>
  );
}