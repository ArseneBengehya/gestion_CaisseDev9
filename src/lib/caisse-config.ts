export function isCaisseConfigComplete(config: unknown): boolean {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return false;

  const settings = config as Record<string, unknown>;
  const dateDebutCaisse = settings.dateDebutCaisse;
  const dateTimestamp = typeof dateDebutCaisse === 'string'
    ? Date.parse(`${dateDebutCaisse}T00:00:00`)
    : Number.NaN;
  const cotisationMensuelle = Number(settings.cotisationMensuelle);
  const cotisationMoisSpecial = Number(settings.cotisationMoisSpecial);

  return (
    typeof dateDebutCaisse === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(dateDebutCaisse) &&
    Number.isFinite(dateTimestamp) &&
    new Date(dateTimestamp).toISOString().slice(0, 10) === dateDebutCaisse &&
    Number.isFinite(cotisationMensuelle) &&
    cotisationMensuelle >= 0 &&
    Number.isFinite(cotisationMoisSpecial) &&
    cotisationMoisSpecial >= 0
  );
}
