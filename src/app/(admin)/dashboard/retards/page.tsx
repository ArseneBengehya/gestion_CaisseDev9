'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { AlertTriangle, Send, PhoneCall, ShieldAlert, Loader2, CheckCircle2 } from 'lucide-react';
import { Membre } from '@/src/types';
import Toast from '@/src/components/ui/Toast';
import {
  assurerPenalites,
  Penalite,
  soldePenalite,
} from '@/src/lib/penalties';
import {
  genererEtatsMoisCotisation,
  normaliserMoisSpecial,
  type ContributionPaymentRecord,
} from '@/src/lib/contribution-payments';
import { normaliserDateFirestore } from '@/src/lib/contribution-months';
import ExportPdfButton from '@/src/components/ui/ExportPdfButton';
import type { PdfColumn } from '@/src/lib/export-pdf';
import { envoyerEmailCaisse } from '@/src/lib/email';
import { isCaisseConfigComplete, isPenaltyConfigComplete, readNullableAmount } from '@/src/lib/caisse-config';

// Import Firestore
import { collection, onSnapshot, doc } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { onSnapshotCached } from '@/src/lib/firestore-cache';
import PageSkeleton from '@/src/components/ui/PageSkeleton';

interface ContributionData extends ContributionPaymentRecord {
  id: string;
  membreId: string;
  nombreMois: number;
  moisCouverts?: string[];
  montantVerse: number;
  datePaiement: string;
  typeContribution?: string;
  moisSpecial?: string;
}

type PenaliteData = Penalite;

interface MembreEnRetard {
  id: string;
  nomComplet: string;
  telephone: string;
  email: string;
  photoUrl?: string;
  moisEnRetard: number;
  montantCotisationDuh: number;
  penalite: number;
  totalDuh: number;
  moisImpayesNoms: string[];
}

export default function RetardsPage() {
  const [membres, setMembres] = useState<Membre[]>([]);
  const [contributions, setContributions] = useState<ContributionData[]>([]);
  const [contributionsSpeciales, setContributionsSpeciales] = useState<ContributionData[]>([]);
  const [membresRetard, setMembresRetard] = useState<MembreEnRetard[]>([]);
  const [penalites, setPenalites] = useState<PenaliteData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [contributionsLoaded, setContributionsLoaded] = useState(false);
  const [contributionsSpecialesLoaded, setContributionsSpecialesLoaded] = useState(false);
  const [membresLoaded, setMembresLoaded] = useState(false);
  
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentSuccessId, setSentSuccessId] = useState<string | null>(null);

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

  const contributionsPourStatut = useMemo(
    () => [...contributions, ...contributionsSpeciales],
    [contributions, contributionsSpeciales]
  );

  const [caisseConfig, setCaisseConfig] = useState({
    dateDebutCaisse: null as string | null,
    cotisationMensuelle: null as number | null,
    cotisationMoisSpecial: null as number | null,
    moisSpecial: '',
    moisSpecialActifDepuis: '',
    penaliteRetardActive: null as boolean | null,
    moisRetardAvantPenalite: null as number | null,
    tauxPenalite: null as number | null,
  });

  // 1. Écouter la configuration de la Caisse Dev9
  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'settings', 'caisse_config'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setCaisseConfig({
          dateDebutCaisse: typeof data.dateDebutCaisse === 'string' && data.dateDebutCaisse
            ? data.dateDebutCaisse
            : null,
          cotisationMensuelle: readNullableAmount(data.cotisationMensuelle),
          cotisationMoisSpecial: readNullableAmount(data.cotisationMoisSpecial),
          moisSpecial: normaliserMoisSpecial(typeof data.moisSpecial === 'string' ? data.moisSpecial : ''),
          moisSpecialActifDepuis: data.moisSpecialActif === true && typeof data.moisSpecialActifDepuis === 'string'
            ? data.moisSpecialActifDepuis
            : '',
          penaliteRetardActive: typeof data.penaliteRetardActive === 'boolean' ? data.penaliteRetardActive : null,
          moisRetardAvantPenalite: readNullableAmount(data.moisRetardAvantPenalite),
          tauxPenalite: readNullableAmount(data.tauxPenalite),
        });
      } else {
        setCaisseConfig({
          dateDebutCaisse: null,
          cotisationMensuelle: null,
          cotisationMoisSpecial: null,
          moisSpecial: '',
          moisSpecialActifDepuis: '',
          penaliteRetardActive: null,
          moisRetardAvantPenalite: null,
          tauxPenalite: null,
        });
      }
      setConfigLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des paramètres de la caisse :', error);
      setConfigLoaded(true);
      showToast('error', 'Impossible de charger les paramètres de pénalité.');
    });

    return () => unsubConfig();
  }, []);

  // 2. Écouter la liste des membres
  useEffect(() => {
    const unsubMembres = onSnapshotCached(collection(db, 'membres'), (snapshotMembres) => {
      const list = snapshotMembres.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          nom: data.nom || '',
          prenom: data.prenom || '',
          nomComplet: data.nomComplet || `${data.prenom || ''} ${data.nom || ''}`.trim(),
          telephone: data.telephone || '',
          email: data.email || '',
          photoUrl: data.photoUrl || data.avatarUrl || '',
          avatarUrl: data.avatarUrl || '',
          statut: data.statut || 'ACTIF',
          dateAdhesion: data.createdAt || new Date().toISOString().split('T')[0],
          detteActuelle: 0,
          montantTotalCotise: 0,
          moisPayes: [],
          avancesMoisFuturs: 0,
          statutCotisation: 'Retard',
        } as Membre;
      });

      setMembres(list);
      setMembresLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des membres :', error);
      setMembresLoaded(true);
      showToast('error', 'Impossible de charger les membres pour calculer les retards.');
    });

    return () => unsubMembres();
  }, []);

  // 3. Écouter les contributions enregistrées
  useEffect(() => {
    const unsubContributions = onSnapshotCached(collection(db, 'contributions'), (snapshotContribs) => {
      const list: ContributionData[] = snapshotContribs.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          membreId: data.membreId || '',
          nombreMois: Number(data.nombreMois) || 0,
          moisCouverts: Array.isArray(data.moisSelectionnes)
            ? data.moisSelectionnes
            : Array.isArray(data.moisCouverts)
              ? data.moisCouverts
              : undefined,
          montantVerse: Number(data.montantVerse) || 0,
          datePaiement: data.datePaiement || '',
          typeContribution: typeof data.typeContribution === 'string' ? data.typeContribution : undefined,
          moisSpecial: typeof data.moisSpecial === 'string' ? data.moisSpecial : undefined,
          repartition: data.repartition,
        };
      });

      setContributions(list);
      setContributionsLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des contributions :', error);
      setContributionsLoaded(true);
      showToast('error', 'Impossible de charger les contributions pour calculer les retards.');
    });

    return () => unsubContributions();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshotCached(collection(db, 'contributions_speciales'), (snapshot) => {
      setContributionsSpeciales(snapshot.docs.map((document) => {
        const data = document.data();
        const moisSpecial = typeof data.moisSpecial === 'string' ? data.moisSpecial : '';
        return {
          id: document.id,
          membreId: typeof data.membreId === 'string' ? data.membreId : '',
          nombreMois: 1,
          moisCouverts: moisSpecial ? [moisSpecial] : [],
          montantVerse: Number(data.montantVerse) || 0,
          datePaiement: normaliserDateFirestore(data.datePaiement),
          typeContribution: 'MOIS_SPECIAL',
          moisSpecial,
        };
      }));
      setContributionsSpecialesLoaded(true);
    }, (error) => {
      console.error('Erreur de chargement des contributions spéciales :', error);
      setContributionsSpecialesLoaded(true);
      showToast('error', 'Impossible de charger les contributions spéciales pour calculer les retards.');
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshotCached(collection(db, 'penalites'), (snapshot) => {
      setPenalites(snapshot.docs.map((document) => {
        const data = document.data();
        return {
          id: document.id,
          membreId: data.membreId || '',
          moisDeclenchement: Number(data.moisDeclenchement) || 0,
          moisDeclenchementKey: data.moisDeclenchementKey || '',
          montantDu: Number(data.montantDu) || 0,
          montantPaye: Number(data.montantPaye) || 0,
          statut: data.statut || 'A_PAYER',
          dateCreation: data.dateCreation || '',
          dateDernierPaiement: data.dateDernierPaiement,
        };
      }));
    }, (error) => {
      console.error('Erreur de chargement des pénalités :', error);
      showToast('error', 'Impossible de charger les pénalités enregistrées.');
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (configLoaded && contributionsLoaded && contributionsSpecialesLoaded && membresLoaded) setIsLoading(false);
  }, [configLoaded, contributionsLoaded, contributionsSpecialesLoaded, membresLoaded]);

  useEffect(() => {
    if (
      !configLoaded ||
      !contributionsLoaded ||
      !contributionsSpecialesLoaded ||
      !membresLoaded ||
      !isCaisseConfigComplete(caisseConfig) ||
      caisseConfig.penaliteRetardActive !== true ||
      caisseConfig.moisRetardAvantPenalite === null ||
      caisseConfig.tauxPenalite === null ||
      caisseConfig.tauxPenalite <= 0 ||
      membres.length === 0
    ) {
      return;
    }

    const dateCourante = new Date();
    const moisActuel = `${dateCourante.getFullYear()}-${String(dateCourante.getMonth() + 1).padStart(2, '0')}`;
    const enregistrerPenalites = async () => {
      try {
        await Promise.all(membres.map((membre) => {
          const unpaidMonths = genererEtatsMoisCotisation(
            contributionsPourStatut.filter((contribution) => contribution.membreId === membre.id),
            caisseConfig.dateDebutCaisse,
            moisActuel,
            caisseConfig.cotisationMensuelle,
            caisseConfig.moisSpecial,
            caisseConfig.cotisationMoisSpecial,
            0,
            caisseConfig.moisSpecialActifDepuis
          ).filter((month) => month.statut !== 'PAYE').map((month) => ({
            mois: month.mois,
            montantRequis: month.montantRequis,
          }));
          return assurerPenalites(
            membre.id,
            unpaidMonths,
            caisseConfig.moisRetardAvantPenalite,
            caisseConfig.tauxPenalite
          );
        }));
      } catch (error) {
        console.error('Erreur lors de l’enregistrement des pénalités :', error);
        showToast('error', 'Impossible d’enregistrer les nouvelles pénalités.');
      }
    };

    void enregistrerPenalites();
  }, [membres, contributionsPourStatut, caisseConfig, configLoaded, contributionsLoaded, contributionsSpecialesLoaded, membresLoaded]);

  // 4. Calculer les retards de manière réactive
  useEffect(() => {
    if (!isCaisseConfigComplete(caisseConfig)) {
      setMembresRetard([]);
      return;
    }

    const dateCourante = new Date();
    const moisActuel = `${dateCourante.getFullYear()}-${String(dateCourante.getMonth() + 1).padStart(2, '0')}`;

    const resultats: MembreEnRetard[] = membres
      .map((membre) => {
        const moisImpayesStates = genererEtatsMoisCotisation(
          contributionsPourStatut.filter((contribution) => contribution.membreId === membre.id),
          caisseConfig.dateDebutCaisse,
          moisActuel,
          caisseConfig.cotisationMensuelle,
          caisseConfig.moisSpecial,
          caisseConfig.cotisationMoisSpecial,
          0,
          caisseConfig.moisSpecialActifDepuis
        ).filter((month) => month.statut !== 'PAYE');
        const moisImpayes = moisImpayesStates.map((month) => month.mois);
        const moisEnRetard = moisImpayes.length;
        const montantCotisationDuh = moisImpayesStates.reduce(
          (total, month) => total + Math.max(0, month.montantRequis - month.montantPaye),
          0
        );
        const penalite = isPenaltyConfigComplete(caisseConfig)
          ? penalites
          .filter((item) => item.membreId === membre.id)
          .reduce((total, item) => total + soldePenalite(item), 0)
          : 0;
        const totalDuh = montantCotisationDuh + penalite;

        const moisImpayesNoms = moisImpayes.map((mois) => {
          const [year, month] = mois.split('-').map(Number);
          return new Date(year, month - 1, 1).toLocaleDateString('fr-FR', {
            month: 'long',
            year: 'numeric',
          });
        });

        return {
          id: membre.id,
          nomComplet: membre.nomComplet || `${membre.prenom || ''} ${membre.nom || ''}`.trim(),
          telephone: membre.telephone || '',
          email: membre.email || '',
          photoUrl: membre.photoUrl || membre.avatarUrl || '',
          moisEnRetard,
          montantCotisationDuh,
          penalite,
          totalDuh,
          moisImpayesNoms,
        };
      })
      .filter((m) => m.moisEnRetard > 0 || m.penalite > 0);

    setMembresRetard(resultats);
  }, [membres, contributionsPourStatut, caisseConfig, penalites]);

  // Envoyer une relance par e-mail.
  const handleSendAutomaticRelance = async (membre: MembreEnRetard) => {
    if (!membre.email) {
      showToast('error', "Ce membre n'a pas d'adresse e-mail enregistrée.");
      return;
    }

    setSendingId(membre.id);

    try {
      await envoyerEmailCaisse({
        toEmail: membre.email,
        toName: membre.nomComplet,
        telephone: membre.telephone,
        subject: 'Rappel de cotisation - Caisse Dev9',
        message: [
          `Bonjour ${membre.nomComplet},`,
          '',
          'Sauf erreur de notre part, votre compte présente un retard de cotisation.',
          `Nombre de mois en retard : ${membre.moisEnRetard}`,
          `Mois concernés : ${membre.moisImpayesNoms.join(', ')}`,
          `Cotisations dues : ${membre.montantCotisationDuh.toLocaleString('fr-FR')} FC`,
          `Pénalités restantes : ${membre.penalite.toLocaleString('fr-FR')} FC`,
          `Total à régulariser : ${membre.totalDuh.toLocaleString('fr-FR')} FC`,
          '',
          'Merci de contacter la trésorerie pour régulariser votre situation.',
          '',
        ].join('\n'),
      });
      setSentSuccessId(membre.id);
      showToast('success', `Relance e-mail envoyée à ${membre.nomComplet}.`);
      setTimeout(() => setSentSuccessId(null), 4000);
    } catch (error) {
      console.error("Erreur lors de l'envoi de la relance e-mail :", error);
      showToast('error', error instanceof Error ? error.message : "Erreur lors de l'envoi de la relance e-mail.");
    } finally {
      setSendingId(null);
    }
  };

  const totalDettes = membresRetard.reduce((acc, curr) => acc + curr.totalDuh, 0);
  const penalitesConfigurees = isPenaltyConfigComplete(caisseConfig);
  const penalitesEnAttente = penalitesConfigurees
    ? penalites.reduce((total, penalite) => total + soldePenalite(penalite), 0)
    : 0;
  const penalitesEnregistrees = penalitesConfigurees
    ? penalites.reduce((total, penalite) => total + penalite.montantDu, 0)
    : 0;

  const exportColumns: PdfColumn<MembreEnRetard>[] = [
    { header: 'Membre', value: (membre) => membre.nomComplet },
    { header: 'Téléphone', value: (membre) => membre.telephone },
    { header: 'Mois en retard', value: (membre) => membre.moisImpayesNoms.join(', ') },
    { header: 'Nombre de mois en retard', value: (membre) => membre.moisEnRetard },
    { header: 'Cotisations dues (FC)', value: (membre) => membre.montantCotisationDuh },
    { header: 'Pénalités restantes (FC)', value: (membre) => membre.penalite },
    { header: 'Total à payer (FC)', value: (membre) => membre.totalDuh },
  ];

  return (
    <div className="relative space-y-6">
      {/* Toast de notification */}
      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            Suivi des Retards & Relances Automatiques
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Calculs synchronisés depuis le lancement de la caisse au{' '}
            <strong>{caisseConfig.dateDebutCaisse || 'Non défini'}</strong> ({caisseConfig.cotisationMensuelle?.toLocaleString() ?? 'Non défini'} FC/mois).
            {caisseConfig.penaliteRetardActive
              ? caisseConfig.tauxPenalite !== null && caisseConfig.moisRetardAvantPenalite !== null
                ? ` Une pénalité de ${caisseConfig.tauxPenalite}% du montant exigible est appliquée tous les ${caisseConfig.moisRetardAvantPenalite} mois impayés.`
                : ' Les paramètres des pénalités ne sont pas définis.'
              : caisseConfig.penaliteRetardActive === false
                ? ' Les pénalités de retard sont désactivées.'
                : ' Les paramètres des pénalités ne sont pas définis.'}
          </p>
        </div>
      </div>

      {/* Cartes KPI redessinées (épurées et sobres) */}
      {isLoading ? (
        <PageSkeleton layout="cards" cards={3} />
      ) : (
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Créances à Recouvrer
            </span>
            <div className="shrink-0 rounded-lg bg-red-900 p-1.5 text-white ring-1 ring-rose-200 dark:ring-rose-900/50">
              <ShieldAlert size={18} />
            </div>
          </div>
          <p className="mt-2 text-lg sm:text-xl font-extrabold tabular-nums truncate">
            {totalDettes.toLocaleString()} <span className="text-xs font-normal text-slate-500">FC</span>
          </p>
        </div>

        <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Membres en Retard
            </span>
            <div className="shrink-0 rounded-lg bg-red-900 p-1.5 text-white ring-1 ring-rose-200 dark:ring-rose-900/50">
              <AlertTriangle size={18} />
            </div>
          </div>
          <p className="mt-2 text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 dark:text-white truncate">
            {membresRetard.length} <span className="text-xs font-normal text-slate-500">Membre(s)</span>
          </p>
        </div>

        <div className="group col-span-2 sm:col-span-1 relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pénalités enregistrées
            </span>
            <div className="shrink-0 rounded-lg bg-red-900 p-1.5 text-white ring-1 ring-rose-200 dark:ring-rose-900/50">
              <ShieldAlert size={18} />
            </div>
          </div>
          <p className="mt-2 text-lg font-extrabold tabular-nums sm:text-xl">
            {penalitesEnregistrees.toLocaleString()} <span className="text-xs font-normal text-slate-500">FC</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Déjà payé : {Math.max(0, penalitesEnregistrees - penalitesEnAttente).toLocaleString()} FC
            <span className="mx-1.5">·</span>
            Solde : {penalitesEnAttente.toLocaleString()} FC
          </p>
        </div>
      </div>
      )}
      {/* Liste des membres en retard  */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Envoyer une relance par e-mail
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            <ExportPdfButton
              filename="rapport-retards-et-relances"
              columns={exportColumns}
              rows={membresRetard}
              label="Exporter"
              disabled={isLoading}
            />
          </span>
        </div>

        {isLoading ? (
          <div className="p-4 sm:p-6">
            <PageSkeleton layout="activity-list" rows={5} />
          </div>
        ) : membresRetard.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Aucun membre en retard pour le moment. Tout le monde est à jour !
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {membresRetard.map((membre) => (
              <div
                key={membre.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {membre.photoUrl ? (
                    <img src={membre.photoUrl} alt={`Photo de ${membre.nomComplet}`} className="mt-0.5 h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700" />
                  ) : (
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {(membre.nomComplet || 'M').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {membre.nomComplet}
                      </span>
                      <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold ">
                        {membre.moisEnRetard} mois de retard
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <PhoneCall size={12} /> {membre.telephone || 'Aucun numéro'}
                    </p>
                    <div className="text-xs text-slate-600 dark:text-slate-300 gap-3 pt-0.5 flex flex-wrap">
                      <span>
                        Cotisations : <strong>{membre.montantCotisationDuh.toLocaleString()} FC</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Pénalités :{' '}
                        <strong className="font-bold">
                          {membre.penalite.toLocaleString()} FC
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800">
                  <div className="text-right">
                    <p className="text-xs text-slate-400 uppercase font-semibold">Total À Payer</p>
                    <p className="text-lg font-extrabold">
                      {membre.totalDuh.toLocaleString()} FC
                    </p>
                  </div>

                  <span title={!membre.email ? "Aucune adresse e-mail n'est renseignée pour ce membre." : undefined}>
                    <button
                      disabled={sendingId === membre.id || !membre.email}
                      onClick={() => handleSendAutomaticRelance(membre)}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl shadow-sm transition-all ${
                        sentSuccessId === membre.id
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 '
                          : 'bg-blue-500 text-white hover:bg-blue-400 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100'
                      }`}
                    >
                      {sendingId === membre.id ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Envoi en cours...
                        </>
                      ) : sentSuccessId === membre.id ? (
                        <>
                          <CheckCircle2 size={14} />
                          Envoyé avec succès
                        </>
                      ) : (
                        <>
                          <Send size={14} />
                          Envoyer e-mail
                        </>
                      )}
                    </button>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}