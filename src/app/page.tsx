'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BarChart3, HandCoins, ShieldCheck, Wallet } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';

const highlights = [
  {
    icon: Wallet,
    title: 'Contributions suivies',
    description: 'Consultez les versements et leur historique depuis un espace unique.',
  },
  {
    icon: HandCoins,
    title: 'Emprunts encadrés',
    description: 'Retrouvez les demandes, échéances et remboursements de la caisse.',
  },
  {
    icon: BarChart3,
    title: 'Vue claire de la caisse',
    description: 'Les membres et administrateurs accèdent aux informations utiles selon leur rôle.',
  },
];

export default function Home() {
  const [caisseLogo, setCaisseLogo] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'settings', 'caisse_config'),
      (snapshot) => {
        setCaisseLogo(snapshot.exists() && typeof snapshot.data().caisseLogo === 'string'
          ? snapshot.data().caisseLogo
          : null);
      },
      (error) => {
        console.error('Erreur lors du chargement du logo de la caisse :', error);
      }
    );

    return () => unsubscribe();
  }, []);

  return (
    <main
      className="min-h-screen overflow-hidden text-gray-900"
      style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
    >
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
          <Link
            href="/"
            className="inline-flex items-center gap-3 justify-self-center sm:justify-self-center"
            aria-label="Caisse Dev9, accueil"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-[#ffffff] text-gray-700">
              {caisseLogo ? (
                <Image
                  src={caisseLogo}
                  alt="Logo de la caisse"
                  width={48}
                  height={48}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              ) : (
                <ShieldCheck size={23} />
              )}
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide text-gray-950">CAISSE DEV9</span>
              <span className="block text-xs text-gray-500">Gestion collective</span>
            </span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 justify-self-center rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-800 transition hover:border-gray-500 hover:bg-gray-50 sm:justify-self-end"
          >
            Se connecter <ArrowRight size={16} />
          </Link>
        </header>

        <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="max-w-2xl">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600">
              <span className="h-2 w-2 rounded-full bg-gray-400" />
              Un espace simple pour votre caisse
            </p>
            <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Bienvenue dans votre
              <span className="mt-2 block text-gray-800">Caisse Dev9.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-gray-600 sm:text-lg">
              Suivez les contributions, les emprunts et les dépenses avec une vue claire,
              que vous soyez membre ou administrateur.
            </p>
            <Link
              href="/login"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-950 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-gray-800"
            >
              Accéder à mon espace <ArrowRight size={17} />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {highlights.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="rounded-2xl border border-gray-200 bg-[#ffffff] p-5 shadow-sm"
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                    <Icon size={20} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">{title}</h2>
                    <p className="mt-1.5 text-sm leading-6 text-gray-600">{description}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="border-t border-gray-200 py-5 text-xs text-gray-500">
          Caisse Dev9 · Espace sécurisé des membres et de l’administration
        </footer>
      </div>
    </main>
  );
}
