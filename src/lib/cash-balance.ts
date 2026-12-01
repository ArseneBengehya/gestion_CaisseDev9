import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';

const sumField = (
  documents: readonly { data: () => Record<string, unknown> }[],
  field: string,
  fallbackField?: string
): number =>
  documents.reduce((total, document) => {
    const data = document.data();
    const amount = Number(data[field] ?? (fallbackField ? data[fallbackField] : undefined));
    return total + (Number.isFinite(amount) ? amount : 0);
  }, 0);

export async function fetchCaisseCashBalance(): Promise<{
  totalContributions: number;
  soldeActuel: number;
}> {
  const [
    contributions,
    contributionsSpeciales,
    depenses,
    emprunts,
    paiementsEmprunts,
    paiementsPenalites,
  ] = await Promise.all([
    getDocs(collection(db, 'contributions')),
    getDocs(collection(db, 'contributions_speciales')),
    getDocs(collection(db, 'depenses')),
    getDocs(collection(db, 'emprunts')),
    getDocs(collection(db, 'paiements_emprunts')),
    getDocs(collection(db, 'paiements_penalites')),
  ]);

  const totalContributions =
    sumField(contributions.docs, 'montantVerse', 'montantTotal') +
    sumField(contributionsSpeciales.docs, 'montantVerse', 'montantTotal');
  const totalAutresEntrees =
    sumField(paiementsEmprunts.docs, 'montantVerse') +
    sumField(paiementsPenalites.docs, 'montantVerse');
  const totalDepenses = sumField(depenses.docs, 'montant');
  const totalEmpruntsAccordes = sumField(emprunts.docs, 'montantEmprunte');

  return {
    totalContributions,
    soldeActuel: totalContributions + totalAutresEntrees - totalDepenses - totalEmpruntsAccordes,
  };
}
