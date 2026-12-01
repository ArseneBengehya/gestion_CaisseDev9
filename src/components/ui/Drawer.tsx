'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  position?: 'right' | 'left';
}

export default function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  position = 'right',
}: DrawerProps) {
  // Empêcher le scroll en arrière-plan
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div className="absolute inset-0 overflow-hidden" onClick={onClose}>
        <div
          className={`pointer-events-none fixed inset-y-0 flex max-w-full pl-10 ${
            position === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            className="pointer-events-auto flex h-full w-screen max-w-lg transform flex-col bg-white text-slate-900 shadow-2xl transition-transform duration-300 ease-in-out dark:bg-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()} // Évite de fermer en cliquant à l'intérieur
          >
            {/* Header du Drawer */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:px-6">
              <div className="min-w-0">
                <h3 id="drawer-title" className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">{title}</h3>
                {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le panneau"
                title="Fermer"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>

            {/* Corps du Drawer (Scrollable) */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}