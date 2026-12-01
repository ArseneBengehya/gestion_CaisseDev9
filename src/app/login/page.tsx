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
        setErrorMessage('Erreur de connexion. Veuillez réessayer.');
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
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto grid min-h-screen w-full max-w-7xl grid-cols-1 lg:grid-cols-[1fr_0.85fr]">
        <section className="relative hidden overflow-hidden bg-slate-900 px-12 py-10 lg:flex lg:flex-col lg:justify-between">
          <div className="absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
          <Link href="/" className="relative inline-flex w-fit items-center gap-3 text-sm font-bold">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/10 text-emerald-200">
              {logoCaisse ? <img src={logoCaisse} alt="" className="h-full w-full object-cover" /> : <Shield size={22} />}
            </span>
            CAISSE DEV9
          </Link>
          <div className="relative max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">Bienvenue</p>
            <h1 className="mt-4 text-4xl font-black leading-tight xl:text-5xl">
              Votre caisse, claire et accessible.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">
              Connectez-vous pour suivre vos contributions, vos remboursements et les actualités de la caisse.
            </p>
            <div className="mt-8 flex items-center gap-2 text-sm font-semibold text-slate-300">
              <Shield size={17} className="text-emerald-300" />
              Accès adapté à votre rôle de membre ou d’administrateur
            </div>
          </div>
          <p className="relative text-xs text-slate-500">Gestion collective · Caisse Dev9</p>
        </section>

        <section className="flex min-h-screen flex-col bg-slate-50 px-5 py-6 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-8 lg:justify-center lg:px-12">
          <Link href="/" className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            <ArrowLeft size={16} /> Accueil
          </Link>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10 lg:flex-none lg:py-0">
            <div className="mb-8 lg:hidden">
              <div className="mb-5 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-emerald-200">
                {logoCaisse ? <img src={logoCaisse} alt="Logo Caisse Dev9" className="h-full w-full object-cover" /> : <Shield size={25} />}
              </div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Caisse Dev9</p>
            </div>

            <div className="mb-7">
              <h2 className="text-3xl font-black tracking-tight">Ravi de vous revoir</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                Connectez-vous avec votre numéro de téléphone ou votre adresse e-mail.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20 sm:p-7">
              {errorMessage && (
                <div role="alert" aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                  {errorMessage}
                </div>
              )}
              {resetMessage && (
                <div role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                  {resetMessage}
                </div>
              )}

              <div>
                <label htmlFor="login-identifier" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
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
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePasswordReset()}
                    disabled={isSendingReset}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline disabled:cursor-wait disabled:opacity-60 dark:text-emerald-300"
                  >
                    {isSendingReset ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}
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
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                title={isLoading ? 'Vérification de vos identifiants en cours.' : undefined}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60 dark:bg-emerald-300 dark:text-slate-950 dark:hover:bg-emerald-200"
              >
                {isLoading ? <><Loader2 size={18} className="animate-spin" /> Connexion en cours...</> : <>Se connecter <ArrowRight size={17} /></>}
              </button>
            </form>
            <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Besoin d’aide ? Contactez l’administrateur de votre caisse.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}