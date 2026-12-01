import { getFirebaseAdminAuth, getFirebaseAdminFirestore } from '@/src/lib/firebase-admin';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) {
    return Response.json({ error: 'Session administrateur manquante. Reconnectez-vous.' }, { status: 401 });
  }

  let action: unknown;
  let memberId: unknown;
  let requestedEmail: unknown;
  try {
    const body = await request.json() as {
      action?: unknown;
      email?: unknown;
      memberId?: unknown;
    };
    action = body.action;
    memberId = body.memberId;
    requestedEmail = body.email;
  } catch {
    return Response.json({ error: 'La demande reçue est invalide.' }, { status: 400 });
  }

  const isResolveRequest = action === 'resolve-existing-auth';
  if (isResolveRequest && (typeof requestedEmail !== 'string' || !requestedEmail.trim())) {
    return Response.json({ error: 'Une adresse e-mail valide est requise.' }, { status: 400 });
  }
  if (!isResolveRequest && (typeof memberId !== 'string' || !memberId.trim() || memberId.includes('/'))) {
    return Response.json({ error: 'Le membre à notifier est invalide.' }, { status: 400 });
  }

  try {
    const auth = getFirebaseAdminAuth();
    let decodedToken;
    try {
      decodedToken = await auth.verifyIdToken(token);
    } catch {
      return Response.json({ error: 'Session Firebase invalide. Reconnectez-vous.' }, { status: 401 });
    }

    const firestore = getFirebaseAdminFirestore();
    const adminSnapshot = await firestore
      .collection('membres')
      .where('authUid', '==', decodedToken.uid)
      .limit(1)
      .get();
    const adminData = adminSnapshot.docs[0]?.data();
    if (!adminData || adminData.role !== 'ADMIN' || adminData.statut === 'INACTIF' || adminData.statut === 'SUPPRIME') {
      return Response.json({ error: 'Seul un administrateur actif peut envoyer cet e-mail.' }, { status: 403 });
    }

    if (isResolveRequest) {
      const email = (requestedEmail as string).trim().toLowerCase();
      const existingMemberByEmail = await firestore
        .collection('membres')
        .where('email', '==', email)
        .limit(1)
        .get();
      if (!existingMemberByEmail.empty) {
        return Response.json(
          { error: 'Cette adresse e-mail est déjà associée à un profil membre. Vérifiez la liste des membres ou utilisez une autre adresse.' },
          { status: 409 }
        );
      }

      let existingAuthUser;
      try {
        existingAuthUser = await auth.getUserByEmail(email);
      } catch (error) {
        const firebaseError = error as { code?: string };
        if (firebaseError.code === 'auth/user-not-found') {
          return Response.json(
            { error: 'Firebase signale que cette adresse existe, mais aucun compte réutilisable n’a été trouvé. Vérifiez l’adresse ou contactez l’administrateur Firebase.' },
            { status: 404 }
          );
        }
        throw error;
      }

      const linkedMember = await firestore
        .collection('membres')
        .where('authUid', '==', existingAuthUser.uid)
        .limit(1)
        .get();
      if (!linkedMember.empty) {
        return Response.json(
          { error: 'Ce compte Firebase est déjà lié à un autre membre. Il ne sera pas réutilisé.' },
          { status: 409 }
        );
      }

      return Response.json({ authUid: existingAuthUser.uid });
    }

    const memberSnapshot = await firestore.collection('membres').doc(memberId as string).get();
    if (!memberSnapshot.exists) {
      return Response.json({ error: 'Le membre à notifier est introuvable.' }, { status: 404 });
    }

    const memberData = memberSnapshot.data();
    const email = typeof memberData?.email === 'string' ? memberData.email.trim().toLowerCase() : '';
    const authUid = typeof memberData?.authUid === 'string' ? memberData.authUid : '';
    if (!email || !authUid) {
      return Response.json({ error: 'Le compte du membre ne possède pas encore d’adresse e-mail ou de compte Firebase.' }, { status: 400 });
    }
    if (memberData?.statut === 'INACTIF' || memberData?.statut === 'SUPPRIME') {
      return Response.json({ error: 'Impossible d’envoyer un lien à un membre inactif.' }, { status: 400 });
    }

    const authMember = await auth.getUser(authUid);
    if (authMember.email?.trim().toLowerCase() !== email) {
      return Response.json({ error: 'L’adresse e-mail du membre ne correspond pas à son compte Firebase.' }, { status: 409 });
    }

    const appBaseUrl = process.env.APP_BASE_URL;
    if (!appBaseUrl) {
      throw new Error('APP_BASE_URL doit être défini dans la configuration serveur.');
    }
    const appUrl = new URL(appBaseUrl);
    if (appUrl.protocol !== 'https:' && appUrl.hostname !== 'localhost' && appUrl.hostname !== '127.0.0.1') {
      throw new Error('APP_BASE_URL doit utiliser HTTPS en production.');
    }
    const continueUrl = new URL('/login?passwordSetup=complete', appUrl.origin).toString();
    const passwordSetupLink = await auth.generatePasswordResetLink(email, {
      url: continueUrl,
      handleCodeInApp: false,
    });

    return Response.json({ passwordSetupLink });
  } catch (error) {
    console.error('Erreur serveur lors de la génération du lien de configuration du mot de passe :', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Le lien de configuration du mot de passe n’a pas pu être généré.' },
      { status: 500 }
    );
  }
}
