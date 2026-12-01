import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Une seule instance Firebase pour l'application.
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const getFirebaseAuth = (): Auth => getAuth(app);

export const getMemberProvisioningAuth = async (): Promise<Auth> => {
  const memberApp = getApps().find((firebaseApp) => firebaseApp.name === 'member-provisioning')
    || initializeApp(firebaseConfig, 'member-provisioning');
  const memberAuth = getAuth(memberApp);
  await setPersistence(memberAuth, inMemoryPersistence);
  return memberAuth;
};

const db = typeof window === 'undefined'
  ? getFirestore(app)
  : initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });

export { db };

// Firebase Storage stocke le fichier image lui-même.
export const storage = getStorage(app);
