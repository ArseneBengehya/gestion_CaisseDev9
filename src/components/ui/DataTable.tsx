'use client';

import React, { useEffect, useState } from 'react';
import { Search, Eye, Edit, Trash2, Download, Printer } from 'lucide-react';
import { exportPdf, type PdfColumn } from '@/src/lib/export-pdf';

export interface Column<T> {
  header: string;
  accessor: keyof T | ((item: T) => React.ReactNode);
  exportValue?: (item: T) => string | number | boolean | null | undefined;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  searchKey?: keyof T;
  searchPlaceholder?: string;
  exportFilename?: string;
  exportLabel?: string;
  exportColumns?: readonly PdfColumn<T>[];
  onExport?: (rows: readonly T[]) => void;
  onView?: (item: T) => void;
  onEdit?: (item: T) => void;
  onDelete?: (item: T) => void;
  canEdit?: (item: T) => boolean;
  canDelete?: (item: T) => boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export default function DataTable<T extends { id: string }>({
  data,
  columns,
  searchKey,
  searchPlaceholder = 'Rechercher...',
  exportFilename = 'tableau',
  exportLabel = 'Exporter',
  exportColumns,
  onExport,
  onView,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState('');
  const [exportError, setExportError] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 20;

  useEffect(() => {
    setCurrentPage(0);
  }, [searchTerm]);

  const filteredData = data.filter((item) => {
    if (!searchTerm) return true;
    const searchableValues = searchKey
      ? [item[searchKey], ...Object.values(item)]
      : Object.values(item);
    return searchableValues.some((value) =>
      searchableText(value).toLocaleLowerCase().includes(searchTerm.toLocaleLowerCase())
    );
  });
  const pageCount = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const safePage = Math.min(currentPage, pageCount - 1);
  const pageRows = filteredData.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const columnsForExport: readonly PdfColumn<T>[] = exportColumns ?? columns.map((column) => ({
    header: column.header,
    value: (item: T) => {
      if (column.exportValue) return column.exportValue(item);
      if (typeof column.accessor !== 'function') {
        const value = item[column.accessor];
        return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? value
          : JSON.stringify(value ?? '');
      }
      return reactNodeToText(column.accessor(item));
    },
  }));

  const handleExport = () => {
    setExportError('');
    try {
      if (onExport) onExport(filteredData);
      else exportPdf(exportFilename, columnsForExport, filteredData);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Impossible d’ouvrir le rapport PDF.');
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div data-print-hide className="flex flex-col gap-3 border-b border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900 dark:focus:ring-slate-700"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span title={filteredData.length === 0 ? 'Aucune donnée à exporter.' : undefined}>
              <button
                type="button"
                onClick={handleExport}
                disabled={filteredData.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                <Download size={16} />
                {exportLabel === 'Exporter' ? 'Exporter PDF' : exportLabel}
              </button>
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              title="Imprimer la page"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
            >
              <Printer size={16} /> Imprimer
            </button>
          </div>
        </div>
        {exportError && <p role="alert" className="px-4 pb-3 text-xs text-rose-600">{exportError}</p>}

      {/* Tableau */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
              {columns.map((col, index) => (
                <th key={index} className="px-4 py-3.5 sm:px-6">
                  {col.header}
                </th>
              ))}
              {(onView || onEdit || onDelete) && (
                <th data-print-hide className="px-4 py-3.5 text-right sm:px-6">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-800 dark:text-slate-300">
            {pageRows.length > 0 ? (
              pageRows.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                  {columns.map((col, colIndex) => {
                    const cellValue =
                      typeof col.accessor === 'function'
                        ? col.accessor(item)
                        : (item[col.accessor] as React.ReactNode);

                    return (
                      <td key={colIndex} className="px-4 py-3.5 sm:px-6 sm:py-4">
                        {cellValue}
                      </td>
                    );
                  })}

                  {/* Colonne des actions */}
                  {(onView || onEdit || onDelete) && (
                    <td data-print-hide className="space-x-1 whitespace-nowrap px-4 py-3.5 text-right sm:space-x-2 sm:px-6 sm:py-4">
                      {onView && (
                        <button
                          onClick={() => onView(item)}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                          title="Voir"
                        >
                          <Eye size={16} />
                        </button>
                      )}
                      {onEdit && (!canEdit || canEdit(item)) && (
                        <button
                          onClick={() => onEdit(item)}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                          title="Modifier"
                        >
                          <Edit size={16} />
                        </button>
                      )}
                      {onDelete && (!canDelete || canDelete(item)) && (
                        <button
                          onClick={() => onDelete(item)}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                          title="Supprimer"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-6 py-8 text-center text-sm text-slate-400"
                >
                  Aucune donnée trouvée.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {(filteredData.length > pageSize || onLoadMore) && (
        <div data-print-hide className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {filteredData.length === 0
              ? 'Aucun résultat'
              : `${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, filteredData.length)} sur ${filteredData.length} résultat(s) chargés`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {filteredData.length > pageSize && (
              <>
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setCurrentPage((page) => Math.max(0, page - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Précédent
                </button>
                <span className="px-1 text-xs text-slate-500">
                  Page {safePage + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setCurrentPage((page) => Math.min(pageCount - 1, page + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Suivant
                </button>
              </>
            )}
            {onLoadMore && (
              <span title={!hasMore ? 'Tous les enregistrements ont été chargés.' : undefined}>
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={!hasMore || isLoadingMore}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {isLoadingMore ? 'Chargement…' : hasMore ? 'Charger plus' : 'Tout est chargé'}
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const reactNodeToText = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(reactNodeToText).filter(Boolean).join(' ');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return reactNodeToText(node.props.children);
  }
  return '';
};

const searchableText = (value: unknown): string => {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(searchableText).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(searchableText).join(' ');
  return '';
};