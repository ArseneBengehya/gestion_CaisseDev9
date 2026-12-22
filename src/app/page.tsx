'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  HandCoins,
  ShieldCheck,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';

const highlights = [
  {
    icon: Wallet,
    title: 'Contributions organisées',
    description: 'Retrouvez les versements et leur historique.',
  },
  {
    icon: HandCoins,
    title: 'Emprunts encadrés',
    description: 'Suivez simplement les demandes, les échéances et les remboursements.',
  },
  {
    icon: BarChart3,
    title: 'Suivi en temps réel',
    description: 'Consultez les informations utiles et les opérations effectuées.',
  },
  {
    icon: UsersRound,
    title: 'Espace pour chaque membre',
    description: 'Accédez à votre profil et aux informations partagées par la caisse.',
  },
];

export default function Home() {
  const [logoCaisse, setLogoCaisse] = useState('');

  useEffect(() => onSnapshot(
    doc(db, 'settings', 'caisse_config'),
    (snapshot) => {
      const logo = snapshot.exists() ? snapshot.data().caisseLogo : '';
      setLogoCaisse(typeof logo === 'string' ? logo : '');
    },
    (error) => {
      console.error('Erreur lors du chargement du logo de la caisse :', error);
    }
  ), []);

  return (
    <main className="relative min-h-screen overflow-hidden bg-white text-slate-900 selection:bg-gray-200 selection:text-blue-950 dark:bg-[#09090B] dark:text-white dark:selection:bg-white dark:selection:text-zinc-950">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.035)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_30%,#000_55%,transparent_100%)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)]" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="home-reveal flex items-center justify-between gap-4">
          <Link href="/" className="group inline-flex min-w-0 items-center gap-3" aria-label="Caisse Dev9, accueil">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-blue-200 bg-blue-100 text-blue-700 shadow-lg shadow-blue-950/10 transition group-hover:border-blue-300 dark:border-white/15 dark:bg-gradient-to-br dark:from-white/15 dark:to-white/[0.03] dark:text-white dark:shadow-black/50 dark:group-hover:border-white/30">
              {logoCaisse ? (
                <img src={logoCaisse} alt="Logo Caisse Dev9" className="h-full w-full object-cover" />
              ) : (
                <ShieldCheck size={22} className="text-blue-700 dark:text-blue-300" />
              )}
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wider text-slate-900 dark:text-white">CAISSE DEV9</span>
              <span className="block text-xs text-black dark:text-white">Gestion collective</span>
            </span>
          </Link>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-black bg-white px-4 py-2.5 text-sm font-semibold text-black shadow-sm backdrop-blur-md transition hover:border-black hover:bg-black hover:text-white dark:border-white/15 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:border-white/35 dark:hover:bg-white/[0.12] dark:hover:text-white"
          >
            Se connecter <ArrowRight size={16} />
          </Link>
        </header>

        <section className="grid flex-1 items-center gap-12 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="max-w-2xl">
            <h1
              className="home-reveal text-4xl font-black leading-tight tracking-tight text-black sm:text-5xl lg:text-6xl dark:text-white"
              style={{ animationDelay: '80ms' }}
            >
              Bienvenue dans
              <span className="mt-2 block text-black dark:text-white">
                Caisse Dev9.
              </span>
            </h1>
            <p
              className="home-reveal mt-6 max-w-sm leading-7 text-black dark:text-white"
              style={{ animationDelay: '150ms' }}
            >
              Un espace commun pour mieux organiser les contributions, les emprunts et les
              opérations de votre caisse.
            </p>
            <Link
              href="/login"
              className="home-reveal mt-8 inline-flex items-center justify-center gap-2.5 rounded-xl border border-black bg-black px-6 py-3.5 text-sm font-bold text-white shadow-lg transition duration-200 hover:border-black hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/25 dark:border-white/15 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:border-white/35 dark:hover:bg-white/[0.12] dark:hover:text-white"
              style={{ animationDelay: '220ms' }}
            >
              Accéder à mon espace <ArrowRight size={17} />
            </Link>
            <div
              className="home-reveal mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500 dark:text-zinc-400"
              style={{ animationDelay: '290ms' }}
            >
              
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1">
            {highlights.map(({ icon: Icon, title, description }, index) => (
              <article
                key={title}
                style={{ animationDelay: `${340 + index * 70}ms` }}
                className={`home-reveal group rounded-2xl border border-slate-900 bg-white/5 p-5 shadow-xl shadow-slate-900/[0.04] backdrop-blur-xl transition duration-300 hover:-translate-y-0.5 hover:border-gray-300 dark:border-white/[0.08] dark:bg-gradient-to-br dark:from-white/[0.07] dark:via-white/[0.03] dark:to-transparent dark:shadow-black/40 dark:hover:border-white/25 dark:hover:from-white/[0.11] ${
                  index === 1 ? 'sm:translate-y-5 lg:translate-y-0 lg:ml-8' : ''
                }`}
              >
                <div className="flex items-start gap-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black bg-black text-white  transition group-hover:border-black group-hover:text-black group-hover:bg-white dark:border-white/15 dark:bg-white dark:text-black dark:group-hover:border-white/40 dark:group-hover:bg-white/[0.12] dark:group-hover:text-white">
                    <Icon size={20} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
                    <p className="mt-1.5 text-xs leading-6 text-black transition group-hover:text-slate-700 dark:text-zinc-400 dark:group-hover:text-zinc-300">
                      {description}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="home-reveal border-t border-slate-200 py-5 text-xs text-black dark:border-white/[0.08] dark:text-zinc-500" style={{ animationDelay: '650ms' }}>
          Caisse Dev9 · Gestion collective
        </footer>
      </div>
    </main>
  );
}
