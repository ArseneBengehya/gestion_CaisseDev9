'use client';

import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { exportPdf, type PdfColumn } from '@/src/lib/export-pdf';

interface ExportPdfButtonProps<T> {
  filename: string;
  columns: readonly PdfColumn<T>[];
  rows: readonly T[];
  label?: string;
  disabled?: boolean;
}

export default function ExportPdfButton<T>({
  filename,
  columns,
  rows,
  label = 'Exporter en PDF',
  disabled = false,
}: ExportPdfButtonProps<T>) {
  const [errorMessage, setErrorMessage] = useState('');
  const isDisabled = disabled || rows.length === 0;
  const disabledReason = disabled ? 'Le rapport est indisponible pendant le chargement.' : 'Aucune donnée à exporter.';

  const handleExport = () => {
    setErrorMessage('');
    try {
      exportPdf(filename, columns, rows);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Impossible d’ouvrir le rapport PDF.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span title={isDisabled ? disabledReason : undefined}>
        <button
          type="button"
          onClick={handleExport}
          disabled={isDisabled}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
        >
          <Download size={17} />
          {label}
        </button>
      </span>
      <button
        type="button"
        onClick={() => window.print()}
        title="Imprimer la page"
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
      >
        <Printer size={17} />
        Imprimer
      </button>
      {errorMessage && <p role="alert" className="w-full text-xs text-rose-600">{errorMessage}</p>}
    </div>
  );
}
