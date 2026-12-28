'use client';

import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Settings, FileText, Calendar, Save, Plus, Image as ImageIcon, Upload, X, Eye, Pencil, ShieldAlert } from 'lucide-react';
import AddRegleModal from '@/src/components/modals/AddRegleModal';
import AddPalierModal from '@/src/components/modals/AddPalierModal';
import ViewPaliersModal from '@/src/components/modals/ViewPaliersModal';
import Modal from '@/src/components/ui/Modal';
import Toast from '@/src/components/ui/Toast';
import ExportPdfButton from '@/src/components/ui/ExportPdfButton';
import PageSkeleton from '@/src/components/ui/PageSkeleton';

import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import type { PdfColumn } from '@/src/lib/export-pdf';
import { isCaisseConfigComplete, readNullableAmount } from '@/src/lib/caisse-config';

interface PalierPret {
  id: string | number;
  min: number;
  max: number | string;
  delai: string;
  taux: number;
}

interface RegleItem {
  id: string;
  titre: string;
  contenu: string[];
}

interface RuleExportRow {
  rubrique: string;
  nom: string;
  valeur: string;
}

interface ConfigDraft {
  cotisationMensuelle: number | null;
  cotisationMoisSpecial: number | null;
  moisSpecial: string;
  moisSpecialActif: boolean;
  moisSpecialActifDepuis: string;
  dateDebutCaisse: string | null;
  penaliteRetardActive: boolean | null;
  moisRetardAvantPenalite: number | null;
  tauxPenalite: number | null;
  reserveMinimumPercent: number | null;
  caisseLogo: string;
}

const MAX_LOGO_SIZE_BYTES = 15 * 1024 * 1024;
const ACCEPTED_LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SETTINGS_CONFIG_REF = doc(db, 'settings', 'caisse_config');

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value || 'Non définie'
    : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
};

const normaliserMoisConfig = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const month = value.match(/^(?:\d{4}-)?(\d{1,2})$/)?.[1];
  return month && Number(month) >= 1 && Number(month) <= 12
    ? String(Number(month)).padStart(2, '0')
    : '';
};

const dateActivationLocaleKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;

const compressLogo = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const ratio = Math.min(1, 512 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Canvas indisponible'));
        return;
      }

      try {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL('image/webp', 0.85);
        if (compressed.length > 700_000) {
          context.globalCompositeOperation = 'destination-over';
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          compressed = canvas.toDataURL('image/jpeg', 0.7);
        }
        resolve(compressed);
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image illisible'));
    };
    image.src = objectUrl;
  });

export default function ReglesEtParametresPage() {
  const [activeTab, setActiveTab] = useState<'regles' | 'parametres'>('regles');

  const [cotisationMensuelle, setCotisationMensuelle] = useState<number | null>(null);
  const [cotisationMoisSpecial, setCotisationMoisSpecial] = useState<number | null>(null);
  const [moisSpecial, setMoisSpecial] = useState('');
  const [moisSpecialActif, setMoisSpecialActif] = useState(false);
  const [moisSpecialActifDepuis, setMoisSpecialActifDepuis] = useState('');
  const [dateDebutCaisse, setDateDebutCaisse] = useState<string | null>(null);
  const [penaliteRetardActive, setPenaliteRetardActive] = useState<boolean | null>(null);
  const [moisRetardAvantPenalite, setMoisRetardAvantPenalite] = useState<number | null>(null);
  const [tauxPenalite, setTauxPenalite] = useState<number | null>(null);
  const [reserveMinimumPercent, setReserveMinimumPercent] = useState<number | null>(null);
  const [caisseLogo, setCaisseLogo] = useState<string>('');
  const [logoError, setLogoError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [paliersPrets, setPaliersPrets] = useState<PalierPret[]>([]);
  const [regles, setRegles] = useState<RegleItem[]>([]);

  const [isRegleModalOpen, setIsRegleModalOpen] = useState(false);
  const [isPalierModalOpen, setIsPalierModalOpen] = useState(false);
  const [isViewPaliersModalOpen, setIsViewPaliersModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [draftConfig, setDraftConfig] = useState<ConfigDraft>({
    cotisationMensuelle: null,
    cotisationMoisSpecial: null,
    moisSpecial: '',
    moisSpecialActif: false,
    moisSpecialActifDepuis: '',
    dateDebutCaisse: null,
    penaliteRetardActive: null,
    moisRetardAvantPenalite: null,
    tauxPenalite: null,
    reserveMinimumPercent: null,
    caisseLogo: '',
  });
  const [isLoading, setIsLoading] = useState(true);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'parametres') {
      setActiveTab('parametres');
    }
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'caisse_config'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const cotisationStandard = readNullableAmount(data.cotisationMensuelle);
        const cotisationSpeciale = readNullableAmount(data.cotisationMoisSpecial);
        const seuilPenalite = readNullableAmount(data.moisRetardAvantPenalite);
        const tauxPenaliteConfig = readNullableAmount(data.tauxPenalite);
        const reserveMinimumConfig = readNullableAmount(data.reserveMinimumPercent);
        setCotisationMensuelle(cotisationStandard);
        setCotisationMoisSpecial(cotisationSpeciale);
        setMoisSpecial(normaliserMoisConfig(data.moisSpecial));
        setMoisSpecialActif(data.moisSpecialActif === true);
        setMoisSpecialActifDepuis(typeof data.moisSpecialActifDepuis === 'string' ? data.moisSpecialActifDepuis : '');
        setDateDebutCaisse(typeof data.dateDebutCaisse === 'string' && data.dateDebutCaisse ? data.dateDebutCaisse : null);
        setCaisseLogo(data.caisseLogo || '');
        setPenaliteRetardActive(typeof data.penaliteRetardActive === 'boolean' ? data.penaliteRetardActive : null);
        setMoisRetardAvantPenalite(
          seuilPenalite !== null && seuilPenalite >= 1 ? Math.floor(seuilPenalite) : null
        );
        setTauxPenalite(
          tauxPenaliteConfig !== null && tauxPenaliteConfig >= 0 && tauxPenaliteConfig <= 100
            ? tauxPenaliteConfig
            : null
        );
        setReserveMinimumPercent(
          reserveMinimumConfig !== null && reserveMinimumConfig >= 0 && reserveMinimumConfig <= 100
            ? reserveMinimumConfig
            : null
        );
        
        if (Array.isArray(data.paliersPrets)) {
          setPaliersPrets(data.paliersPrets);
        } else {
          setPaliersPrets([]);
        }

        if (Array.isArray(data.reglesGroupe)) setRegles(data.reglesGroupe);
      } else {
        setCotisationMensuelle(null);
        setCotisationMoisSpecial(null);
        setMoisSpecial('');
        setMoisSpecialActif(false);
        setMoisSpecialActifDepuis('');
        setDateDebutCaisse(null);
        setPenaliteRetardActive(null);
        setMoisRetardAvantPenalite(null);
        setTauxPenalite(null);
        setReserveMinimumPercent(null);
        setCaisseLogo('');
        setPaliersPrets([]);
        setRegles([]);
      }
      setIsLoading(false);
    }, (error) => {
      console.error('Erreur de chargement des paramètres de la caisse :', error);
      setIsLoading(false);
      showToast('error', 'Impossible de charger les paramètres de la caisse.');
    });
    return () => unsub();
  }, []);

  const exportRows: RuleExportRow[] = activeTab === 'regles'
    ? regles.flatMap((regle) =>
        regle.contenu.length > 0
          ? regle.contenu.map((ligne, index) => ({
              rubrique: 'Règle du groupe',
              nom: `${regle.titre} — règle ${index + 1}`,
              valeur: ligne,
            }))
          : [{ rubrique: 'Règle du groupe', nom: regle.titre, valeur: 'Aucun contenu' }]
      )
    : [
        { rubrique: 'Caisse', nom: 'Date de début', valeur: dateDebutCaisse ? formatDate(dateDebutCaisse) : 'Non défini' },
        { rubrique: 'Cotisations', nom: 'Cotisation standard', valeur: cotisationMensuelle === null ? 'Non défini' : `${cotisationMensuelle.toLocaleString('fr-FR')} FC` },
        { rubrique: 'Cotisations', nom: 'Cotisation mois spécial', valeur: cotisationMoisSpecial === null ? 'Non défini' : `${cotisationMoisSpecial.toLocaleString('fr-FR')} FC` },
        { rubrique: 'Cotisations', nom: 'Mois spécial configuré', valeur: moisSpecial ? new Date(2000, Number(moisSpecial) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' }) : 'Non défini' },
        { rubrique: 'Cotisations', nom: 'Mois spécial', valeur: moisSpecialActif ? 'Activé' : 'Désactivé' },
        { rubrique: 'Pénalités', nom: 'État', valeur: penaliteRetardActive === null ? 'Non défini' : penaliteRetardActive ? 'Activées' : 'Désactivées' },
        { rubrique: 'Pénalités', nom: 'Seuil de retard', valeur: moisRetardAvantPenalite === null ? 'Non défini' : `${moisRetardAvantPenalite} mois impayés` },
        { rubrique: 'Pénalités', nom: 'Taux', valeur: tauxPenalite === null ? 'Non défini' : `${tauxPenalite}% du montant dû` },
        { rubrique: 'Caisse', nom: 'Réserve minimale', valeur: reserveMinimumPercent === null ? 'Non défini' : `${reserveMinimumPercent}% des contributions` },
        ...paliersPrets.map((palier, index) => ({
          rubrique: 'Règles d’emprunt',
          nom: `Palier ${index + 1}`,
          valeur: `${palier.min.toLocaleString('fr-FR')}–${typeof palier.max === 'number' ? palier.max.toLocaleString('fr-FR') : palier.max} FC · ${palier.taux}% · ${palier.delai}`,
        })),
      ];
  const exportColumns: PdfColumn<RuleExportRow>[] = [
    { header: 'Rubrique', value: (row) => row.rubrique },
    { header: activeTab === 'regles' ? 'Nom' : 'Paramètre', value: (row) => row.nom },
    { header: 'Valeur', value: (row) => row.valeur },
  ];

  const openSettingsModal = () => {
    setDraftConfig({
      cotisationMensuelle,
      cotisationMoisSpecial,
      moisSpecial,
      moisSpecialActif,
      moisSpecialActifDepuis,
      dateDebutCaisse,
      penaliteRetardActive,
      moisRetardAvantPenalite,
      tauxPenalite,
      reserveMinimumPercent,
      caisseLogo,
    });
    setLogoError('');
    setIsSettingsModalOpen(true);
  };

  const updateDraft = <K extends keyof ConfigDraft>(key: K, value: ConfigDraft[K]) => {
    setDraftConfig((current) => ({ ...current, [key]: value }));
  };

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ACCEPTED_LOGO_TYPES.includes(file.type)) {
      setLogoError('Format non accepté (JPG, PNG ou WEBP).');
      return;
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      setLogoError('Fichier trop volumineux (Max 15 Mo).');
      return;
    }

    setIsProcessingLogo(true);
    try {
      updateDraft('caisseLogo', await compressLogo(file));
      setLogoError('');
    } catch (error) {
      console.error('Erreur lors du traitement du logo :', error);
      setLogoError('Impossible de traiter cette image.');
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const removeLogo = () => {
    updateDraft('caisseLogo', '');
    setLogoError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddPalier = async (min: number, max: number | string, delai: string, taux: number) => {
    const nouveauPalier: PalierPret = {
      id: Date.now(),
      min,
      max,
      delai,
      taux,
    };

    const updatedPaliers = [...paliersPrets, nouveauPalier];

    try {
      await setDoc(
        doc(db, 'settings', 'caisse_config'),
        {
          cotisationMensuelle,
          cotisationMoisSpecial,
          dateDebutCaisse,
          penaliteRetardActive,
          moisRetardAvantPenalite,
          tauxPenalite,
          reserveMinimumPercent,
          caisseLogo: caisseLogo || '',
          paliersPrets: updatedPaliers,
          reglesGroupe: regles,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setPaliersPrets(updatedPaliers);
      showToast('success', 'Nouveau pourcentage de remboursement configuré et enregistré !');
    } catch (error) {
      console.error('Erreur lors de l’enregistrement du palier :', error);
      showToast('error', 'Erreur lors de l’enregistrement de la regle');
    }
  };

  const handleRemovePalier = async (id: string | number) => {
    const updatedPaliers = paliersPrets.filter((p) => p.id !== id);

    try {
      await setDoc(
        doc(db, 'settings', 'caisse_config'),
        {
          cotisationMensuelle,
          cotisationMoisSpecial,
          dateDebutCaisse,
          penaliteRetardActive,
          moisRetardAvantPenalite,
          tauxPenalite,
          reserveMinimumPercent,
          caisseLogo: caisseLogo || '',
          paliersPrets: updatedPaliers,
          reglesGroupe: regles,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setPaliersPrets(updatedPaliers);
      showToast('success', 'Palier supprimé avec succès.');
    } catch (error) {
      console.error('Erreur lors de la suppression :', error);
      showToast('error', 'Erreur lors de la suppression.');
    }
  };

  const handleSaveParameters = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (logoError) return;

    if (
      !draftConfig.dateDebutCaisse ||
      (draftConfig.moisSpecialActif && !/^(0[1-9]|1[0-2])$/.test(draftConfig.moisSpecial)) ||
      draftConfig.cotisationMensuelle === null || draftConfig.cotisationMensuelle <= 0 ||
      (draftConfig.cotisationMoisSpecial !== null &&
        (!Number.isFinite(draftConfig.cotisationMoisSpecial) || draftConfig.cotisationMoisSpecial < 0)) ||
      (draftConfig.penaliteRetardActive === true &&
        (draftConfig.moisRetardAvantPenalite === null ||
          !Number.isInteger(draftConfig.moisRetardAvantPenalite) ||
          draftConfig.moisRetardAvantPenalite < 1 ||
          draftConfig.tauxPenalite === null ||
          !Number.isFinite(draftConfig.tauxPenalite) ||
          draftConfig.tauxPenalite < 0 ||
          draftConfig.tauxPenalite > 100)) ||
      (draftConfig.reserveMinimumPercent !== null &&
        (!Number.isFinite(draftConfig.reserveMinimumPercent) ||
          draftConfig.reserveMinimumPercent < 0 ||
          draftConfig.reserveMinimumPercent > 100))
    ) {
      showToast('error', 'La date de début doit être valide et la cotisation standard supérieure à zéro. Vérifiez aussi les autres paramètres.');
      return;
    }

    const configASauvegarder = {
      ...draftConfig,
      moisSpecialActifDepuis: draftConfig.moisSpecialActif
        ? draftConfig.moisSpecialActifDepuis || dateActivationLocaleKey(new Date())
        : '',
    };
    if (!isCaisseConfigComplete(configASauvegarder)) {
      showToast('error', 'La date de début ou la cotisation standard n’est pas valide.');
      return;
    }

    setIsSavingSettings(true);
    try {
      const savedConfig = {
        ...configASauvegarder,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(SETTINGS_CONFIG_REF, savedConfig, { merge: true });
      setCotisationMensuelle(configASauvegarder.cotisationMensuelle);
      setCotisationMoisSpecial(configASauvegarder.cotisationMoisSpecial);
      setMoisSpecial(configASauvegarder.moisSpecial);
      setMoisSpecialActif(configASauvegarder.moisSpecialActif);
      setMoisSpecialActifDepuis(configASauvegarder.moisSpecialActifDepuis);
      setDateDebutCaisse(configASauvegarder.dateDebutCaisse);
      setPenaliteRetardActive(configASauvegarder.penaliteRetardActive);
      setMoisRetardAvantPenalite(configASauvegarder.moisRetardAvantPenalite);
      setTauxPenalite(configASauvegarder.tauxPenalite);
      setReserveMinimumPercent(configASauvegarder.reserveMinimumPercent);
      setCaisseLogo(configASauvegarder.caisseLogo);
      setIsSettingsModalOpen(false);
      showToast('success', 'Paramètres sauvegardés avec succès !');
    } catch (error) {
      console.error('Erreur sauvegarde :', error);
      showToast('error', 'Erreur lors de la sauvegarde.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddRegle = async (titre: string, contenu: string[]) => {
    const updated = [...regles, { id: Date.now().toString(), titre, contenu }];
    try {
      await setDoc(
        doc(db, 'settings', 'caisse_config'),
        {
          cotisationMensuelle,
          cotisationMoisSpecial,
          dateDebutCaisse,
          penaliteRetardActive,
          moisRetardAvantPenalite,
          tauxPenalite,
          reserveMinimumPercent,
          caisseLogo: caisseLogo || '',
          paliersPrets,
          reglesGroupe: updated,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setRegles(updated);
      showToast('success', 'Nouvelle règle enregistrée !');
    } catch (error) {
      console.error('Erreur sauvegarde règle :', error);
      showToast('error', 'Erreur lors de l’enregistrement.');
    }
  };

  return (
    <div className="relative  pb-8">
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

      {/* En-tête + onglets */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Règles & Paramètres</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
          Configurez les paramètres globaux, les pénalités de retard et les pourcentages d'emprunt.
          </p>
        </div>

        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              onClick={() => setActiveTab('regles')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'regles' ? 'bg-white shadow-sm dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <BookOpen size={15} /> Règles
            </button>
            <button
              onClick={() => setActiveTab('parametres')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'parametres' ? 'bg-white shadow-sm dark:bg-slate-900 text-slate-900 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <Settings size={15} /> Paramètres
            </button>
          </div>
        </div>
      </div>

      {/* ───────── RÈGLES ───────── */}
      {activeTab === 'regles' && (
        <div className="animate-f flex flex-col gap-2">
            <div className='flex gap-4'>
            <button
              onClick={() => setIsRegleModalOpen(true)}
              className="inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold rounded-xl shadow-sm transition-colors shrink-0 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            >
              <Plus size={16} /> Ajouter une règle
            </button>
            </div>
          {/* <div className="flex flex-col gap-4  items-center justify-center sm:flex-row sm:items-center sm:justify-between"> */}
            {/* <div className="flex items-start gap-3">
              <div className="rounded-xl bg-slate-100 p-2.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200"><FileText size={20} /></div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Charte Officielle - Caisse Dev9</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Consultez ou ajoutez les règles régissant le groupe.</p>
              </div>
            </div> */}
            <ExportPdfButton
              filename={activeTab === 'regles' ? 'regles-du-groupe' : 'parametres-de-la-caisse'}
              columns={exportColumns}
              rows={exportRows}
              label={activeTab === 'regles' ? 'Exporter les règles' : 'Exporter les paramètres'}
              disabled={isLoading}
          />
          {/* </div> */}

          {isLoading ? (
            <PageSkeleton layout="activity-list" rows={3} />
          ) : regles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-400 dark:border-slate-800 dark:bg-slate-900">Aucune règle enregistrée. Cliquez sur "Ajouter une règle" pour en créer une.</div>
          ) : (
            regles.map((r) => (
              <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">{r.titre}</h4>
                <div className="flex flex-col gap-3">
                  {r.contenu.map((ligne, i) => (
                    <p key={i} className="text-sm text-slate-700 dark:text-slate-300">{i + 1}. {ligne}</p>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <AddRegleModal isOpen={isRegleModalOpen} onClose={() => setIsRegleModalOpen(false)} onAdd={handleAddRegle} />

      {/* ───────── PARAMÈTRES (affichage) ───────── */}
      {activeTab === 'parametres' && (
        <div className="animate-fadeIn overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Configuration de la Caisse</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Logo, date de début, cotisations, pénalités et taux d'emprunt.</p>
            </div>
            <button
              type="button"
              onClick={openSettingsModal}
              disabled={isLoading}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            >
              <Pencil size={15} /> Modifier les paramètres
            </button>
          </div>

          {isLoading ? (
            <div className="p-6">
              <PageSkeleton layout="cards-table" cards={3} columns={3} rows={4} showSearch={false} />
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              <section className="flex flex-col items-center px-6 py-6">
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  {caisseLogo ? <img src={caisseLogo} alt="Logo de la caisse" className="h-full w-full object-cover" /> : <ImageIcon size={28} />}
                </div>
                <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Logo de la Caisse</h4>
                {!caisseLogo && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Aucun logo défini.</p>}
              </section>

              <section className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-3 md:gap-8">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Calendar size={16} className="text-slate-500" /> Date de début
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Date à partir de laquelle la caisse commence à fonctionner.</p>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {dateDebutCaisse ? formatDate(dateDebutCaisse) : 'Non défini'}
                </p>
              </section>

              <section className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-3 md:gap-8">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Cotisations</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Montants demandés à chaque membre.</p>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-2 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cotisation standard</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{cotisationMensuelle?.toLocaleString('fr-FR') ?? 'Non défini'}{cotisationMensuelle !== null && ' FC'}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cotisation mois spécial</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{cotisationMoisSpecial?.toLocaleString('fr-FR') ?? 'Non défini'}{cotisationMoisSpecial !== null && ' FC'}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Mois spécial configuré</p>
                    <p className="mt-1 text-lg font-bold capitalize text-slate-900 dark:text-white">
                      {moisSpecial
                        ? new Date(2000, Number(moisSpecial) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })
                        : 'Non défini'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {moisSpecialActif ? 'Règle activée' : 'Règle désactivée'}
                    </p>
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-3 md:gap-8">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <ShieldAlert size={16} className="text-slate-500" /> Pénalités de retard
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Pénalité déclenchée selon le nombre de mois impayés.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40 md:col-span-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {penaliteRetardActive === null
                      ? 'Non défini'
                      : penaliteRetardActive
                        ? tauxPenalite !== null && moisRetardAvantPenalite !== null
                          ? `${tauxPenalite}% du montant exigible tous les ${moisRetardAvantPenalite} mois impayés`
                          : 'Paramètres des pénalités non définis'
                        : 'Pénalités désactivées'}
                  </p>
                  {penaliteRetardActive === true && tauxPenalite !== null && moisRetardAvantPenalite !== null && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Le taux est appliqué aux cotisations qui auraient dû être versées à chaque tranche complète de {moisRetardAvantPenalite} mois impayés.
                    </p>
                  )}
                </div>
              </section>

              <section className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-3 md:gap-8">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Réserve minimale</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Montant à conserver pour les emprunts, calculé sur le total des contributions.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40 md:col-span-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{reserveMinimumPercent === null ? 'Non défini' : `${reserveMinimumPercent}% des contributions`}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Les dépenses peuvent utiliser la réserve, mais le solde ne peut pas devenir négatif.</p>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-3 md:gap-8">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Remboursement & taux d'intérêt</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Tranches et pourcentages appliqués lors d'un emprunt.</p>
                </div>
                <div className="space-y-3 md:col-span-2">
                  {paliersPrets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-400 dark:border-slate-700">
                      Aucun palier configuré.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Tranche (FC)</th>
                            <th className="px-4 py-3 font-semibold">Délai</th>
                            <th className="px-4 py-3 font-semibold">Taux</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {paliersPrets.slice(0, 3).map((palier) => (
                            <tr key={palier.id} className="text-slate-700 dark:text-slate-300">
                              <td className="px-4 py-3">{palier.min.toLocaleString('fr-FR')} – {typeof palier.max === 'number' ? palier.max.toLocaleString('fr-FR') : palier.max}</td>
                              <td className="px-4 py-3">{palier.delai}</td>
                              <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{palier.taux} %</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setIsViewPaliersModalOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Eye size={15} /> Voir tous les paliers ({paliersPrets.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPalierModalOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                    >
                      <Plus size={15} /> Configurer les pourcentages
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={isSettingsModalOpen}
        onClose={() => !isSavingSettings && setIsSettingsModalOpen(false)}
        title="Modifier les paramètres de la caisse"
        subtitle="Configurez les cotisations, la réserve, les pénalités et les paliers d’emprunt."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveParameters} className="space-y-5">
          <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                {draftConfig.caisseLogo ? <img src={draftConfig.caisseLogo} alt="Logo de la caisse" className="h-full w-full object-cover" /> : <ImageIcon size={28} />}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Logo de la caisse</h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Choisissez une image JPG, PNG ou WEBP (15 Mo maximum).</p>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleLogoChange} className="sr-only" />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Upload size={14} /> {draftConfig.caisseLogo ? 'Changer le logo' : 'Sélectionner un logo'}
                  </button>
                  {draftConfig.caisseLogo && (
                    <button type="button" onClick={removeLogo} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
                      <X size={14} /> Supprimer
                    </button>
                  )}
                </div>
                {logoError && <p className="mt-2 text-xs text-rose-600">{logoError}</p>}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
            <h4 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">Démarrage et cotisations</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Date de début</label>
                <input type="date" required value={draftConfig.dateDebutCaisse ?? ''} onChange={(event) => updateDraft('dateDebutCaisse', event.target.value || null)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Cotisation standard (FC)</label>
                <input type="number" min="1" required value={draftConfig.cotisationMensuelle ?? ''} onChange={(event) => updateDraft('cotisationMensuelle', event.target.value === '' ? null : Number(event.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Cotisation mois spécial (FC)</label>
                <input type="number" min="0" value={draftConfig.cotisationMoisSpecial ?? ''} onChange={(event) => updateDraft('cotisationMoisSpecial', event.target.value === '' ? null : Number(event.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Mois spécial concerné</label>
                <select required={draftConfig.moisSpecialActif} value={draftConfig.moisSpecial} onChange={(event) => updateDraft('moisSpecial', event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700">
                  <option value="">Choisir un mois</option>
                  {Array.from({ length: 12 }, (_, index) => {
                    const value = String(index + 1).padStart(2, '0');
                    return <option key={value} value={value}>{new Date(2000, index, 1).toLocaleDateString('fr-FR', { month: 'long' })}</option>;
                  })}
                </select>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {draftConfig.moisSpecialActif
                    ? 'La règle s’applique à partir de son activation et se répète chaque année.'
                    : 'Activez la règle pour appliquer ce mois spécial.'}
                </p>
              </div>
              <div className="flex items-center pt-5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={draftConfig.moisSpecialActif}
                    onChange={(event) => {
                      const active = event.target.checked;
                      setDraftConfig((current) => ({
                        ...current,
                        moisSpecialActif: active,
                        moisSpecialActifDepuis: active
                          ? current.moisSpecialActif ? current.moisSpecialActifDepuis : dateActivationLocaleKey(new Date())
                          : '',
                      }));
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400 dark:border-slate-600"
                  />
                  Activer le mois spécial
                </label>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><ShieldAlert size={16} /> Pénalités de retard</h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Une pénalité est appliquée à chaque seuil de mois impayés atteint. Les pénalités déjà enregistrées restent inchangées.</p>
              </div>
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={draftConfig.penaliteRetardActive === true} onChange={(event) => updateDraft('penaliteRetardActive', event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400 dark:border-slate-600" />
                Activer les pénalités
              </label>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Seuil avant pénalité (mois impayés)</label>
                <input type="number" min="1" step="1" value={draftConfig.moisRetardAvantPenalite ?? ''} onChange={(event) => updateDraft('moisRetardAvantPenalite', event.target.value === '' ? null : Number(event.target.value))} disabled={draftConfig.penaliteRetardActive !== true} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Pourcentage du montant exigible (%)</label>
                <input type="number" min="0" max="100" step="0.1" value={draftConfig.tauxPenalite ?? ''} onChange={(event) => updateDraft('tauxPenalite', event.target.value === '' ? null : Number(event.target.value))} disabled={draftConfig.penaliteRetardActive !== true} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700" />
              </div>
              <div className="flex items-center rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60 sm:col-span-2">
                <p className="text-slate-600 dark:text-slate-300">
                  {draftConfig.penaliteRetardActive === null
                    ? 'État des pénalités : Non défini.'
                    : draftConfig.penaliteRetardActive
                      ? draftConfig.tauxPenalite !== null && draftConfig.moisRetardAvantPenalite !== null
                        ? <>Une pénalité de <strong className="text-slate-900 dark:text-white">{draftConfig.tauxPenalite}% du montant dû</strong> sera créée à {draftConfig.moisRetardAvantPenalite} mois impayés, puis à chaque tranche complète de {draftConfig.moisRetardAvantPenalite} mois.</>
                        : 'Renseignez le seuil et le taux avant d’activer les pénalités.'
                      : 'Les pénalités sont désactivées.'}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
            <h4 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">Réserve minimale de la caisse</h4>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">Les emprunts sont bloqués si le solde actuel ou après l’emprunt atteint cette réserve. Les dépenses peuvent utiliser la réserve sans rendre le solde négatif.</p>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Pourcentage des contributions à conserver (%)</label>
            <input type="number" min="0" max="100" step="0.1" value={draftConfig.reserveMinimumPercent ?? ''} onChange={(event) => updateDraft('reserveMinimumPercent', event.target.value === '' ? null : Number(event.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-slate-700 sm:max-w-xs" />
          </section>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button type="button" onClick={() => setIsSettingsModalOpen(false)} disabled={isSavingSettings} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">
              Annuler
            </button>
            <button type="submit" disabled={isSavingSettings || isProcessingLogo || !!logoError} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100">
              <Save size={16} /> {isSavingSettings ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <AddPalierModal
        isOpen={isPalierModalOpen}
        onClose={() => setIsPalierModalOpen(false)}
        onAdd={handleAddPalier}
      />

      <ViewPaliersModal
        isOpen={isViewPaliersModalOpen}
        onClose={() => setIsViewPaliersModalOpen(false)}
        paliers={paliersPrets}
        onRemovePalier={handleRemovePalier}
      />
    </div>
  );
}