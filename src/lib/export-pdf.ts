export interface PdfColumn<T> {
  header: string;
  value: (item: T) => string | number | boolean | null | undefined;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const exportPdf = <T>(
  filename: string,
  columns: readonly PdfColumn<T>[],
  rows: readonly T[]
): void => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    throw new Error('Autorisez les fenêtres contextuelles pour exporter ce rapport en PDF.');
  }

  const headers = columns.map((column) => `<th>${escapeHtml(column.header)}</th>`).join('');
  const body = rows.map((row) => (
    `<tr>${columns.map((column) => {
      const value = column.value(row);
      return `<td>${escapeHtml(value === null || value === undefined ? '' : String(value))}</td>`;
    }).join('')}</tr>`
  )).join('');
  const title = filename.replace(/[-_]+/g, ' ');

  printWindow.document.write(`<!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(title)}</title>
        <style>
          body { color: #0f172a; font: 14px Arial, sans-serif; margin: 32px; }
          h1 { font-size: 20px; margin: 0 0 8px; text-transform: capitalize; }
          p { color: #475569; font-size: 12px; margin: 0 0 20px; }
          table { border-collapse: collapse; width: 100%; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
          tr { break-inside: avoid; }
          @page { margin: 16mm; }
          @media print { body { margin: 0; } }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(title)}</h1>
        <p>Rapport généré le ${escapeHtml(new Date().toLocaleString('fr-FR'))}</p>
        <table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table>
      </body>
    </html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
};
