'use client';

import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import Modal from '@/src/components/ui/Modal';

interface ConfirmSpaceSwitchModalProps {
  isOpen: boolean;
  destination: 'admin' | 'membre';
  onClose: () => void;
  onConfirm: () => void;
}

export default function ConfirmSpaceSwitchModal({
  isOpen,
  destination,
  onClose,
  onConfirm,
}: ConfirmSpaceSwitchModalProps) {
  const isAdminDestination = destination === 'admin';
  const question = isAdminDestination
    ? 'Voulez-vous passer au côté administrateur ?'
    : 'Voulez-vous passer à votre espace membre ?';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Confirmer le changement d’espace"
      subtitle={question}
      maxWidth="sm"
    >
      <div className="space-y-5">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Vous pourrez revenir à cet espace à tout moment depuis le menu.
        </p>
        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Non
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <ArrowRightLeft size={16} />
            Oui
          </button>
        </div>
      </div>
    </Modal>
  );
}
