'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle, Eye, ShieldAlert } from 'lucide-react';
import DataTable, { Column } from '@/src/components/ui/DataTable';
import Modal from '@/src/components/ui/Modal';
import { normaliserDateFirestore } from '@/src/lib/contribution-months';
import { PaiementPenalite, Penalite, soldePenalite } from '@/src/lib/penalties';
import PageSkeleton from '@/src/components/ui/PageSkeleton';

export interface PenaliteAvecMembre extends Penalite {
  nomMembre: string;
}

interface PenaliteMembreRow {
  id: string;
  nomMembre: string;
  montantDu: number;
  montantPaye: number;
  solde: number;
  statut: string;
  dateDernierPaiement: string;
  penalites: PenaliteAvecMembre[];
}

interface PenaltiesSectionProps {
  penalites: PenaliteAvecMembre[];
  paiements: PaiementPenalite[];
  totalDu: number;
  totalPaye: number;
  soldeTotal: number;
  nombrePaiements: number;
  isLoading: boolean;
  exportLabel?: string;
}

const moisLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split('-').map(Number);
  return year && month
    ? new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    : monthKey || '—';
};

const formatDate = (date: string): string => {
  if (!date) return '—';
  const normalized = normaliserDateFirestore(date);
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime())
    ? '—'
    : parsed.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
};

export default function PenaltiesSection({
  penalites,
  paiements,
  totalDu,
  totalPaye,
  soldeTotal,
  nombrePaiements,
  isLoading,
  exportLabel,
}: PenaltiesSectionProps) {
  const [selectedMember, setSelectedMember] = useState<PenaliteMembreRow | null>(null);

  const rows = useMemo(() => {
    const latestPaymentByPenalty = new Map<string, string>();
    paiements.forEach((payment) => {
      payment.penalites.forEach((allocation) => {
        const previousDate = latestPaymentByPenalty.get(allocation.penaliteId) || '';
        if (!previousDate || Date.parse(payment.datePaiement) > Date.parse(previousDate)) {
          latestPaymentByPenalty.set(allocation.penaliteId, payment.datePaiement);
        }
      });
    });

    const grouped = new Map<string, PenaliteMembreRow>();
    penalites.forEach((penalite) => {
      const row = grouped.get(penalite.membreId) || {
        id: penalite.membreId,
        nomMembre: penalite.nomMembre,
        montantDu: 0,
        montantPaye: 0,
        solde: 0,
        statut: '',
        dateDernierPaiement: '',
        penalites: [],
      };
      row.montantDu += penalite.montantDu;
      row.montantPaye += penalite.montantPaye;
      row.solde += soldePenalite(penalite);
      row.penalites.push({
        ...penalite,
        dateDernierPaiement: latestPaymentByPenalty.get(penalite.id) || penalite.dateDernierPaiement,
      });
      const paidDate = latestPaymentByPenalty.get(penalite.id) || penalite.dateDernierPaiement || '';
      if (paidDate && (!row.dateDernierPaiement || Date.parse(paidDate) > Date.parse(row.dateDernierPaiement))) {
        row.dateDernierPaiement = paidDate;
      }
      grouped.set(penalite.membreId, row);
    });

    return Array.from(grouped.values())
      .map((row) => ({
        ...row,
        statut: row.solde === 0 ? 'Payé' : row.montantPaye > 0 ? 'En cours' : 'En attente',
        penalites: row.penalites.sort((a, b) => a.moisDeclenchementKey.localeCompare(b.moisDeclenchementKey)),
      }))
      .sort((a, b) => a.nomMembre.localeCompare(b.nomMembre, 'fr'));
  }, [paiements, penalites]);

  const columns: Column<PenaliteMembreRow>[] = [
    { header: 'Membre', accessor: (row) => <span className="font-semibold">{row.nomMembre}</span> },
    { header: 'Montant total à payer', accessor: (row) => `${row.montantDu.toLocaleString('fr-FR')} FC` },
    { header: 'Montant déjà payé', accessor: (row) => `${row.montantPaye.toLocaleString('fr-FR')} FC` },
    { header: 'Montant restant', accessor: (row) => <span className="font-semibold">{row.solde.toLocaleString('fr-FR')} FC</span> },
    {
      header: 'Statut',
      accessor: (row) => {
        const styles = row.statut === 'Payé'
          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
          : row.statut === 'En cours'
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
        return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>{row.statut}</span>;
      },
    },
    { header: 'Date du dernier paiement', accessor: (row) => formatDate(row.dateDernierPaiement) },
  ];

  const historyColumns = [
    { label: 'Période', value: (penalite: PenaliteAvecMembre) => moisLabel(penalite.moisDeclenchementKey) },
    { label: 'Montant de la période', value: (penalite: PenaliteAvecMembre) => `${penalite.montantDu.toLocaleString('fr-FR')} FC` },
    { label: 'Payé', value: (penalite: PenaliteAvecMembre) => `${penalite.montantPaye.toLocaleString('fr-FR')} FC` },
    { label: 'Restant', value: (penalite: PenaliteAvecMembre) => `${soldePenalite(penalite).toLocaleString('fr-FR')} FC` },
    {
      label: 'Statut',
      value: (penalite: PenaliteAvecMembre) => soldePenalite(penalite) === 0
        ? 'Payé'
        : penalite.montantPaye > 0 ? 'En cours' : 'En attente',
    },
    { label: 'Date de paiement', value: (penalite: PenaliteAvecMembre) => formatDate(penalite.dateDernierPaiement || '') },
  ];

  return (
    <>
      {isLoading ? (
        <PageSkeleton layout="cards-table" cards={4} columns={7} rows={5} />
      ) : (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Pénalités enregistrées', value: totalDu, icon: ShieldAlert },
              { label: 'Pénalités payées', value: totalPaye, icon: CheckCircle },
              { label: 'Solde à recouvrer', value: soldeTotal, icon: AlertCircle },
              { label: 'Paiements enregistrés', value: nombrePaiements, icon: CalendarDays, isCount: true },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{item.label}</span>
                    <Icon size={18} className="shrink-0 text-slate-500" />
                  </div>
                  <p className="mt-2 break-words text-lg font-extrabold tabular-nums sm:text-xl">
                    {item.value.toLocaleString('fr-FR')} <span className="text-xs font-normal text-slate-500">{item.isCount ? 'paiement(s)' : 'FC'}</span>
                  </p>
                </div>
              );
            })}
          </div>
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              Aucune pénalité n’est enregistrée pour le moment.
            </div>
          ) : (
            <DataTable
              data={rows}
              columns={columns}
              searchKey="nomMembre"
              searchPlaceholder="Rechercher un membre..."
              exportFilename="rapport-penalites"
              exportLabel={exportLabel || 'Exporter PDF'}
              onView={setSelectedMember}
            />
          )}
        </>
      )}

      <Modal
        isOpen={Boolean(selectedMember)}
        onClose={() => setSelectedMember(null)}
        title="Historique des pénalités"
        subtitle={selectedMember ? `Périodes, paiements et soldes de ${selectedMember.nomMembre}.` : undefined}
        maxWidth="2xl"
      >
        {selectedMember && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="text-sm"><span className="block text-xs text-slate-500">Total dû</span><strong>{selectedMember.montantDu.toLocaleString('fr-FR')} FC</strong></p>
              <p className="text-sm"><span className="block text-xs text-slate-500">Déjà payé</span><strong>{selectedMember.montantPaye.toLocaleString('fr-FR')} FC</strong></p>
              <p className="text-sm"><span className="block text-xs text-slate-500">Reste à payer</span><strong>{selectedMember.solde.toLocaleString('fr-FR')} FC</strong></p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>{historyColumns.map((column) => <th key={column.label} className="px-4 py-3 font-semibold">{column.label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedMember.penalites.map((penalite) => (
                    <tr key={penalite.id}>
                      {historyColumns.map((column) => (
                        <td key={column.label} className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">
                          {column.value(penalite)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedMember(null)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                <Eye size={16} /> Fermer l’historique
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
