type DateLike = string | Date | { toDate?: () => Date };

const isValidDate = (value: DateLike | null | undefined): boolean => {
  if (value === null || value === undefined) return false;
  if (value instanceof Date) return Number.isFinite(value.getTime());

  if (typeof value === 'object' && typeof value.toDate === 'function') {
    const date = value.toDate();
    return date instanceof Date && Number.isFinite(date.getTime());
  }

  if (typeof value !== 'string' || value.trim() === '') return false;
  const normalized = value.trim();
  const dateOnly = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (dateOnly) {
    const [, year, month, day] = dateOnly.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day;
  }

  return /^\d{4}-\d{2}-\d{2}T/.test(normalized) &&
    Number.isFinite(Date.parse(normalized));
};

const parseAmount = (value: unknown): number => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;

  const normalized = value
    .replace(/\s/g, '')
    .replace(/FC$/i, '')
    .replace(',', '.');
  return normalized === '' ? Number.NaN : Number(normalized);
};

export const readNullableAmount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const amount = parseAmount(value);
  return Number.isFinite(amount) ? amount : null;
};

export function isCaisseConfigComplete(config: unknown): boolean {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return false;

  const settings = config as Record<string, unknown>;
  const cotisationMensuelle = readNullableAmount(settings.cotisationMensuelle);

  return (
    isValidDate(settings.dateDebutCaisse as DateLike) &&
    cotisationMensuelle !== null &&
    cotisationMensuelle > 0
  );
}

export function isPenaltyConfigComplete(config: unknown): boolean {
  if (!isCaisseConfigComplete(config)) return false;
  const settings = config as Record<string, unknown>;
  const months = readNullableAmount(settings.moisRetardAvantPenalite);
  const rate = readNullableAmount(settings.tauxPenalite);
  return settings.penaliteRetardActive === true &&
    months !== null &&
    Number.isInteger(months) &&
    months >= 1 &&
    rate !== null &&
    rate >= 0 &&
    rate <= 100;
}
