import 'server-only';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const getAdminApp = () => {
  const existingApp = getApps().find((firebaseApp) => firebaseApp.name === 'caisse-admin');
  if (existingApp) return existingApp;

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Les identifiants Firebase Admin côté serveur ne sont pas configurés.');
  }
  if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== projectId) {
    throw new Error('Le projet Firebase Admin ne correspond pas au projet Firebase de l’application.');
  }

  return initializeApp(
    {
      credential: cert({
        projectId,
        clientEmail,
        privateKey: privateKey.replace(/\\n/g, '\n'),
      }),
      projectId,
    },
    'caisse-admin'
  );
};

export const getFirebaseAdminAuth = () => getAuth(getAdminApp());
export const getFirebaseAdminFirestore = () => getFirestore(getAdminApp());
