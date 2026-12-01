import { CalendarDays, ShieldAlert, Wallet } from 'lucide-react';

export type ContributionTab = 'cotisations' | 'mois-special' | 'penalites';

interface ContributionTabsProps {
  activeTab: ContributionTab;
  onChange: (tab: ContributionTab) => void;
}

export default function ContributionTabs({ activeTab, onChange }: ContributionTabsProps) {
  const tabs = [
    { id: 'cotisations', label: 'Contributions', icon: Wallet },
    { id: 'mois-special', label: 'Mois spécial', icon: CalendarDays },
    { id: 'penalites', label: 'Pénalités', icon: ShieldAlert },
  ] as const;

  return (
    <div className="grid w-full min-w-0 grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-fit">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] font-semibold leading-tight transition-all sm:flex-row sm:gap-2 sm:px-4 sm:text-xs ${
            activeTab === id
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
          }`}
        >
          <Icon size={15} className="shrink-0" />
          <span className="whitespace-nowrap">{label}</span>
        </button>
      ))}
    </div>
  );
}
