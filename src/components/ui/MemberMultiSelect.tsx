'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Users } from 'lucide-react';

export interface MemberSelectOption {
  id: string;
  label: string;
}

interface MemberMultiSelectProps {
  members: readonly MemberSelectOption[];
  selectedIds: readonly string[];
  onChange: (selectedIds: string[]) => void;
  disabled?: boolean;
}

export default function MemberMultiSelect({
  members,
  selectedIds,
  onChange,
  disabled = false,
}: MemberMultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedMemberIds = useMemo(
    () => selectedIds.filter((id) => members.some((member) => member.id === id)),
    [members, selectedIds]
  );
  const filteredMembers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return term ? members.filter((member) => member.label.toLocaleLowerCase().includes(term)) : members;
  }, [members, search]);
  const allSelected = members.length > 0 && selectedMemberIds.length === members.length;

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const toggleMember = (memberId: string) => {
    onChange(
      selectedMemberIds.includes(memberId)
        ? selectedMemberIds.filter((id) => id !== memberId)
        : [...selectedMemberIds, memberId]
    );
  };

  const toggleEveryone = () => {
    onChange(allSelected ? [] : members.map((member) => member.id));
  };

  const selectionLabel = allSelected
    ? `Tout le monde (${members.length})`
    : selectedMemberIds.length > 0
      ? members.filter((member) => selectedMemberIds.includes(member.id)).map((member) => member.label).join(', ')
      : 'Sélectionner les approbateurs';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-sm text-slate-800 outline-none transition hover:border-slate-300 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Users size={16} className="shrink-0 text-slate-400" />
          <span className="truncate">{selectionLabel}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-100 p-2.5 dark:border-slate-800">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un membre..."
                aria-label="Rechercher un membre"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>
          <div role="listbox" aria-multiselectable="true" className="max-h-60 overflow-y-auto p-1.5">
            <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={members.length === 0}
                onChange={toggleEveryone}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="flex-1">Tout le monde</span>
              {allSelected && <Check size={15} className="text-emerald-600" />}
            </label>
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            {filteredMembers.length ? filteredMembers.map((member) => (
              <label key={member.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                <input
                  type="checkbox"
                  checked={selectedMemberIds.includes(member.id)}
                  onChange={() => toggleMember(member.id)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="min-w-0 flex-1 truncate">{member.label}</span>
              </label>
            )) : (
              <p className="px-3 py-5 text-center text-xs text-slate-500">
                {members.length ? 'Aucun membre ne correspond à la recherche.' : 'Aucun membre disponible.'}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800">
            <span className="text-slate-500">{selectedMemberIds.length} sélectionné(s)</span>
            <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
              Terminé
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
