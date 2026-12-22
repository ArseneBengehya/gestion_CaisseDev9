'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, Phone, Lock, Eye, EyeOff, Loader2, ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import { collection, query, where, getDocs, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db, getFirebaseAuth } from '@/src/lib/firebase';

export default function LoginPage() {
  const router = useRouter();
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [logoCaisse, setLogoCaisse] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('passwordSetup') === 'complete') {
      setResetMessage('Votre mot de passe a été configuré. Vous pouvez maintenant vous connecter.');
    }

    const unsub = onSnapshot(
      doc(db, 'settings', 'caisse_config'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setLogoCaisse(data.caisseLogo || null);
        } else {
          setLogoCaisse(null);
        }
      },
      (err) => {
        console.error('Erreur chargement configuration caisse :', err);
      }
    );
    return () => unsub();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setResetMessage('');

    const cleanInput = identifiant.trim();
    if (!cleanInput || !motDePasse) {
      setErrorMessage("Veuillez remplir l'identifiant et le mot de passe.");
      return;
    }

    setIsLoading(true);

    try {
      const membresRef = collection(db, 'membres');
      const isEmail = cleanInput.includes('@');
      const q = query(
        membresRef,
        where(isEmail ? 'email' : 'telephone', '==', isEmail ? cleanInput.toLowerCase() : cleanInput)
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setErrorMessage('Identifiant incorrect.');
        setIsLoading(false);
        return;
      }

      const membreDoc = querySnapshot.docs[0];
      const membreData = membreDoc.data();

      // Vérification stricte du statut du membre (bloque si inactif ou supprimé logiquement)
      if (membreData.statut === 'INACTIF' || membreData.statut === 'SUPPRIME') {
        setErrorMessage(
          "Votre compte est inactif ou a été supprimé. Contactez l'administration."
        );
        setIsLoading(false);
        return;
      }

      if (typeof membreData.authUid === 'string' && membreData.authUid) {
        const memberEmail = typeof membreData.email === 'string' ? membreData.email.trim().toLowerCase() : '';
        if (!memberEmail) {
          setErrorMessage('Aucune adresse e-mail n’est associée à ce compte. Contactez l’administrateur.');
          return;
        }
        const firebaseAuth = getFirebaseAuth();
        const credential = await signInWithEmailAndPassword(firebaseAuth, memberEmail, motDePasse);
        if (credential.user.uid !== membreData.authUid) {
          await signOut(firebaseAuth);
          setErrorMessage('Ce compte d’authentification ne correspond pas au profil membre.');
          return;
        }
      } else {
        // Compatibilité avec les anciens comptes qui ne sont pas encore liés à Firebase Auth.
        if (typeof membreData.motDePasse !== 'string' || membreData.motDePasse !== motDePasse) {
          setErrorMessage('Mot de passe incorrect.');
          return;
        }
        if (membreData.role === 'ADMIN') {
          const memberEmail = typeof membreData.email === 'string' ? membreData.email.trim().toLowerCase() : '';
          if (!memberEmail) {
            setErrorMessage('Ajoutez une adresse e-mail au compte administrateur avant de continuer.');
            return;
          }

          const firebaseAuth = getFirebaseAuth();
          try {
            let authCredential: UserCredential;
            let needsPasswordSetup = false;
            try {
              authCredential = await createUserWithEmailAndPassword(firebaseAuth, memberEmail, motDePasse);
            } catch (creationError) {
              const authError = creationError as { code?: string };
              if (authError.code === 'auth/email-already-in-use') {
                authCredential = await signInWithEmailAndPassword(firebaseAuth, memberEmail, motDePasse);
              } else if (authError.code === 'auth/weak-password') {
                const temporaryPassword = window.crypto.randomUUID().replace(/-/g, '');
                authCredential = await createUserWithEmailAndPassword(firebaseAuth, memberEmail, temporaryPassword);
                needsPasswordSetup = true;
              } else {
                throw creationError;
              }
            }

            await updateDoc(doc(db, 'membres', membreDoc.id), { authUid: authCredential.user.uid });
            if (needsPasswordSetup) {
              firebaseAuth.languageCode = 'fr';
              try {
                await sendPasswordResetEmail(firebaseAuth, memberEmail, {
                  url: new URL('/login?passwordSetup=complete', window.location.origin).toString(),
                  handleCodeInApp: false,
                });
              } catch (resetError) {
                console.error('Erreur lors de l’envoi du lien de configuration à l’administrateur :', resetError);
              }
            }
          } catch (migrationError) {
            console.error('Erreur lors de la liaison du compte administrateur à Firebase Auth :', migrationError);
            await signOut(firebaseAuth);
            setErrorMessage('Impossible de sécuriser la session administrateur. Vérifiez que le fournisseur E-mail/Mot de passe est activé dans Firebase, puis réessayez.');
            return;
          }
        } else {
          await signOut(getFirebaseAuth());
        }
      }

      const userSession = {
        id: membreDoc.id,
        nomComplet:
          membreData.nomComplet ||
          `${membreData.prenom || ''} ${membreData.nom || ''}`.trim(),
        telephone: membreData.telephone || '',
        photoUrl: membreData.photoUrl || '',
        role: membreData.role || 'MEMBRE',
      };

      localStorage.setItem('caisse_user', JSON.stringify(userSession));

      if (userSession.role === 'ADMIN') {
        router.push('/dashboard');
      } else {
        router.push('/espace_Membre');
      }
    } catch (error: unknown) {
      console.error('Erreur lors de la connexion :', error);
      const firebaseError = error as { code?: string };
      if (firebaseError?.code === 'permission-denied') {
        setErrorMessage(
          'Permissions Firestore insuffisantes. Vérifiez les règles sur "membres" et "settings".'
        );
      } else {
        setErrorMessage('Erreur de connexion. Veuillez réessayez.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const cleanInput = identifiant.trim();
    setErrorMessage('');
    setResetMessage('');
    if (!cleanInput) {
      setErrorMessage('Saisissez votre téléphone ou votre adresse e-mail pour recevoir un lien.');
      return;
    }

    setIsSendingReset(true);
    try {
      const isEmail = cleanInput.includes('@');
      const memberQuery = query(
        collection(db, 'membres'),
        where(isEmail ? 'email' : 'telephone', '==', isEmail ? cleanInput.toLowerCase() : cleanInput)
      );
      const memberSnapshot = await getDocs(memberQuery);
      if (!memberSnapshot.empty) {
        const memberData = memberSnapshot.docs[0].data();
        const memberEmail = typeof memberData.email === 'string'
          ? memberData.email.trim().toLowerCase()
          : '';
        if (memberEmail) {
          const firebaseAuth = getFirebaseAuth();
          firebaseAuth.languageCode = 'fr';
          await sendPasswordResetEmail(firebaseAuth, memberEmail, {
            url: new URL('/login?passwordSetup=complete', window.location.origin).toString(),
            handleCodeInApp: false,
          });
        }
      }
      setResetMessage('Si ce compte peut utiliser la réinitialisation par e-mail, Firebase lui enverra un lien à usage unique.');
    } catch (error) {
      console.error('Erreur lors de la demande de réinitialisation du mot de passe :', error);
      setErrorMessage('Impossible d’envoyer le lien pour le moment. Réessayez ou contactez l’administrateur.');
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-white text-slate-900 selection:bg-slate-900 selection:text-gray-950 dark:bg-[#09090B] dark:text-white dark:selection:bg-white dark:selection:text-zinc-950">
      {/* Halos d'arrière-plan fluides coordonnés avec la page d'accueil */}
      {/* <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-32 h-[30rem] w-[30rem] rounded-full bg-blue-200/40 blur-3xl dark:bg-white/[0.06]" />
        <div className="absolute left-1/4 top-1/3 h-[26rem] w-[26rem] rounded-full bg-sky-200/40 blur-[120px] dark:bg-indigo-500/[0.08]" />
        <div className="absolute -right-36 bottom-0 h-[30rem] w-[30rem] rounded-full bg-cyan-100/60 blur-[120px] dark:bg-emerald-500/[0.08]" />
      </div> */} 

      <div className="relative grid min-h-screen w-full grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* Colonne gauche : Identité visuelle */}
        <section className="relative hidden min-h-screen flex-col overflow-hidden border-slate-200 bg-gradient-to-br  px-6 py-6 text-slate-900 lg:flex lg:border-r lg:px-12 lg:py-10 dark:border-white/[0.08] dark:from-white/[0.04] dark:via-[#09090B] dark:to-[#09090B] dark:text-white">
          {/* Grille géométrique ultra-fine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.035)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_75%_70%_at_50%_45%,#000_50%,transparent_100%)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)]"
          />

          <Link
            href="/"
            className="relative inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-black px-3.5 py-2 text-sm font-semibold text-white shadow-sm backdrop-blur-md transition hover:border-black hover:bg-white hover:text-black dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:border-white/25 dark:hover:bg-white/[0.08] dark:hover:text-white shadow-sm"
          >
            <ArrowLeft size={15} /> Accueil
          </Link>

          <div className="relative mx-auto flex w-full max-w-xl flex-col items-center justify-center py-28 text-center">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-[1.7rem] border border-blue-200 bg-blue-100 text-blue-700 shadow-xl shadow-blue-950/10 backdrop-blur-xl sm:h-24 sm:w-24 dark:border-white/15 dark:bg-gradient-to-br dark:from-white/15 dark:to-white/[0.03] dark:text-emerald-300 dark:shadow-black/60">
              {logoCaisse ? (
                <img src={logoCaisse} alt="Logo Caisse Dev9" className="h-full w-full object-cover" />
              ) : (
                <Shield size={36} strokeWidth={1.5} />
              )}
            </div>

            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
              Caisse Dev9
            </p>

            <h1 className="mt-4 bg-gradient-to-r text-gray-950 bg-clip-text text-2xl font-black leading-tight tracking-tight  sm:text-3xl xl:text-4xl dark:text-white">
              Connectez-vous pour accéder à votre espace.
            </h1>

            <p className="mt-3 max-w-md text-sm leading-6 text-black sm:text-base sm:leading-7 dark:text-zinc-400">
              Une gestion claire et un accès simple aux informations de votre caisse.
            </p>
          </div>

          <p className="relative hidden text-xs text-slate-500 lg:block dark:text-zinc-500 pt-17">Caisse Dev9 · Gestion collective</p>
        </section>

        {/* Colonne droite : Formulaire de connexion */}
        <section className="flex min-h-screen min-w-0 flex-col bg-white/90 px-4 pt-4 text-slate-900 backdrop-blur-sm sm:px-2 sm:pt-6 lg:justify-center lg:px-12 lg:pb-12 xl:px-1 dark:bg-[#09090B] dark:text-white">
          <div className="mb-5 w-full lg:hidden">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-black px-3 py-2 text-xs font-semibold text-white transition hover:bg-gray-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft size={14} /> Accueil
            </Link>
            <Link href="/" className="mx-auto mt-4 flex w-fit flex-col items-center gap-2 text-center" aria-label="Caisse Dev9, accueil">
              <span className="flex h-30 w-30 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-blue-700 shadow-sm dark:border-white/15 dark:bg-white/[0.08] dark:text-blue-200">
                {logoCaisse ? (
                  <img src={logoCaisse} alt="Logo Caisse Dev9" className="h-full w-full object-cover" />
                ) : (
                  <Shield size={34} />
                )}
              </span>
              <span className="text-xs font-bold tracking-wide text-black dark:text-white">
                CAISSE DEV9
              </span>
            </Link>
          </div>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col py-3 sm:py-8 lg:flex-none lg:py-0">
            <div className="mb-6 text-center lg:text-left">
              <h2 className="text-3xl font-black tracking-tight text-black dark:text-white">Connexion</h2>
              <p className="mt-2 text-sm leading-6 text-black dark:text-white">
                Connectez-vous avec votre numéro de téléphone ou votre adresse e-mail.
              </p>
            </div>

            <form
              onSubmit={handleLogin}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/[0.06] backdrop-blur-xl sm:p-7 dark:border-white/[0.09] dark:bg-white/[0.05] dark:from-white/[0.16] dark:to-white/[0.02] dark:shadow-black/60"
            >
              {errorMessage && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  {errorMessage}
                </div>
              )}
              {resetMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                >
                  {resetMessage}
                </div>
              )}

              <div>
                <label htmlFor="login-identifier" className="mb-2 block text-sm font-semibold text-black dark:text-zinc-200">
                  Téléphone ou adresse e-mail
                </label>
                <div className="relative">
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifiant}
                    onChange={(event) => setIdentifiant(event.target.value)}
                    placeholder="nom@exemple.com ou +243..."
                    required
                    className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black focus:border-gray-500 focus:ring-4 focus:ring-gray-500/10 dark:border-white/10 dark:bg-black dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-white/40 dark:focus:ring-white/10"
                  />
                  <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-black dark:text-zinc-500" />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="text-sm font-semibold text-black dark:text-zinc-200">
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePasswordReset()}
                    disabled={isSendingReset}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-black transition hover:text-blue-900 hover:underline disabled:cursor-wait disabled:opacity-60 dark:text-zinc-300 dark:hover:text-white"
                  >
                    {isSendingReset ? <Loader2 size={13} className="animate-spin text-blue-600 dark:text-emerald-400" /> : <Mail size={13} className="text-black dark:text-emerald-400" />}
                    Mot de passe oublié ?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={motDePasse}
                    onChange={(event) => setMotDePasse(event.target.value)}
                    placeholder="Saisissez votre mot de passe"
                    required
                    className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:black focus:border-gray-500 focus:ring-4 focus:ring-gray-500/10 dark:border-white/40 dark:bg-black dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-white/40 dark:focus:ring-white/10"
                  />
                  <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-black dark:text-zinc-500" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                title={isLoading ? 'Vérification de vos identifiants en cours.' : undefined}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-black border border-black py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-950/10 transition duration-200 hover:bg-white hover:text-black hover:border-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/25 disabled:cursor-wait disabled:opacity-60 dark:bg-white dark:text-black dark:shadow-[0_0_25px_rgba(255,255,255,0.14)] dark:hover:bg-black dark:hover:text-white dark:hover:border-white/40 dark:hover:shadow-[0_0_32px_rgba(255,255,255,0.22)] dark:focus-visible:ring-white/30"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Connexion en cours...
                  </>
                ) : (
                  <>
                    Se connecter <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-black dark:text-zinc-200">
              Besoin d’aide ? Contactez l’administrateur de votre caisse.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}