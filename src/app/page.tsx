import Link from 'next/link';
import { ArrowRight, BarChart3, HandCoins, ShieldCheck, Wallet } from 'lucide-react';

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
  return (
    <main className="min-h-screen overflow-hidden bg-slate-950 text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-3" aria-label="Caisse Dev9, accueil">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950">
              <ShieldCheck size={23} />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide">CAISSE DEV9</span>
              <span className="block text-xs text-slate-400">Gestion collective</span>
            </span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold transition hover:border-white/50 hover:bg-white/10"
          >
            Se connecter <ArrowRight size={16} />
          </Link>
        </header>

        <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="max-w-2xl">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Un espace simple pour votre caisse
            </p>
            <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Bienvenue dans votre
              <span className="mt-2 block text-emerald-300">Caisse Dev9.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              Suivez les contributions, les emprunts et les dépenses avec une vue claire,
              que vous soyez membre ou administrateur.
            </p>
            <Link
              href="/login"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-200"
            >
              Accéder à mon espace <ArrowRight size={17} />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {highlights.map(({ icon: Icon, title, description }, index) => (
              <article
                key={title}
                className={`rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur ${
                  index === 1 ? 'sm:translate-y-5 lg:translate-y-0 lg:ml-8' : ''
                }`}
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-200">
                    <Icon size={20} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold">{title}</h2>
                    <p className="mt-1.5 text-sm leading-6 text-slate-400">{description}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="border-t border-white/10 py-5 text-xs text-slate-500">
          Caisse Dev9 · Espace sécurisé des membres et de l’administration
        </footer>
      </div>
    </main>
  );
}
