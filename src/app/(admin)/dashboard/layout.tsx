'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { User, Menu, UserCheck } from 'lucide-react';
import Sidebar from '@/src/components/Sidebar';
import ThemeToggle from '@/src/components/ui/ThemeToggle';
import PageSkeleton from '@/src/components/ui/PageSkeleton';
import ConfirmSpaceSwitchModal from '@/src/components/modals/ConfirmSpaceSwitchModal';

// Import de Firestore
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isSpaceSwitchOpen, setIsSpaceSwitchOpen] = useState(false);
  
  const [userName, setUserName] = useState('Administrateur');
  const [userPhoto, setUserPhoto] = useState<string | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem('caisse_user');
    if (!userStr) {
      router.replace('/login');
      return;
    }

    let localUser: {
      id?: string;
      role?: string;
      nomComplet?: string;
      photoUrl?: string;
      avatarUrl?: string;
    };
    try {
      localUser = JSON.parse(userStr);
    } catch (error) {
      console.error('Session administrateur invalide :', error);
      localStorage.removeItem('caisse_user');
      router.replace('/login');
      return;
    }

    if (!localUser.id) {
      localStorage.removeItem('caisse_user');
      router.replace('/login');
      return;
    }

    return onSnapshot(
      doc(db, 'membres', localUser.id),
      (docSnap) => {
        if (!docSnap.exists()) {
          localStorage.removeItem('caisse_user');
          router.replace('/login');
          return;
        }

        const data = docSnap.data();
        if (data.statut === 'INACTIF' || data.statut === 'SUPPRIME') {
          localStorage.removeItem('caisse_user');
          router.replace('/login');
          return;
        }

        const role = data.role || localUser.role || 'MEMBRE';
        localStorage.setItem('caisse_user', JSON.stringify({ ...localUser, role }));
        if (role !== 'ADMIN') {
          setIsAuthorized(false);
          router.replace('/espace_Membre');
          return;
        }

        const nomComplet = data.nomComplet || `${data.prenom || ''} ${data.nom || ''}`.trim();
        setUserName(nomComplet || localUser.nomComplet || 'Administrateur');
        setUserPhoto(data.photoUrl || data.avatarUrl || localUser.photoUrl || localUser.avatarUrl || null);
        setIsAuthorized(true);
      },
      (error) => {
        console.error('Erreur lors du chargement des données admin :', error);
        router.replace('/login');
      }
    );
  }, [router]);

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 dark:bg-slate-950 sm:p-8">
        <PageSkeleton
          layout={
            pathname.startsWith('/dashboard/membres')
              ? 'table'
              : pathname.startsWith('/dashboard/retards')
                ? 'cards'
                : pathname.startsWith('/dashboard/regles')
                  ? 'cards-table'
                  : pathname.startsWith('/dashboard/emprunts')
                    ? 'cards-table'
                    : pathname.startsWith('/dashboard/depenses')
                      ? 'cards-table'
                      : 'dashboard'
          }
          cards={
            pathname.startsWith('/dashboard/emprunts') || pathname.startsWith('/dashboard/depenses')
              ? 2
              : 3
          }
          columns={
            pathname.startsWith('/dashboard/membres')
              ? 6
              : pathname.startsWith('/dashboard/emprunts')
                ? 6
                : pathname.startsWith('/dashboard/depenses')
                  ? 5
                  : 3
          }
          rows={6}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
      <header data-print-hide className="h-16 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg md:hidden"
              title="Ouvrir le menu"
            >
              <Menu size={22} />
            </button>

            <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">
              Espace Admin
            </span>
          </div>

          {/* Actions de droite : Bouton Switch vers Vue Membre + Thème + Profil */}
          <div className="flex items-center gap-3">
            {/* Bouton pour basculer vers l'Espace Membre */}
            <button
              type="button"
              onClick={() => setIsSpaceSwitchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition shadow-sm"
              title="Voir mon compte en tant que membre"
            >
              <UserCheck size={15} className="text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Vue Membre</span>
            </button>

            <ThemeToggle />

            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200 dark:border-slate-800">
              {userPhoto ? (
                <img
                  src={userPhoto}
                  alt={userName}
                  className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <User size={16} />
                </div>
              )}
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 hidden sm:inline">
                {userName}
              </span>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50 dark:bg-slate-950">
          {children}
        </main>
      </div>
      <ConfirmSpaceSwitchModal
        isOpen={isSpaceSwitchOpen}
        destination="membre"
        onClose={() => setIsSpaceSwitchOpen(false)}
        onConfirm={() => router.push('/espace_Membre')}
      />
    </div>
  );
}