# Configuration EmailJS

Créez un service EmailJS et un modèle de courriel, puis définissez ces variables dans `.env.local` :

```env
NEXT_PUBLIC_EMAILJS_SERVICE_ID=service_id
NEXT_PUBLIC_EMAILJS_TEMPLATE_ID=template_xxxxx
NEXT_PUBLIC_EMAILJS_PUBLIC_KEY=public_key
```

Le modèle doit utiliser `{{to_email}}` comme destinataire, `{{subject}}` comme objet et `{{message}}` comme contenu. Les variables `{{to_name}}`, `{{telephone}}`, `{{email}}` et `{{role}}` sont également fournies.

Pour le courriel de bienvenue, ajoutez un bouton/lien dans le modèle avec `{{password_setup_link}}`, par exemple :

```html
<a href="{{password_setup_link}}">Choisir mon mot de passe</a>
```

Le contenu `{{message}}` inclut aussi l’URL en texte brut pour les modèles qui n’ont pas encore ce bouton. Le serveur génère le lien Firebase, puis le navigateur l’envoie dans le courriel EmailJS avec la clé publique.

Utilisez le **Template ID exact** affiché dans EmailJS (souvent de la forme `template_xxxxx`), et non le nom du modèle ni son Service ID. Après toute modification de `.env.local`, redémarrez le serveur Next.js.

La clé publique EmailJS est conçue pour être utilisée côté navigateur : configurez les restrictions de domaine, les limites d’envoi et les protections anti-abus dans le tableau de bord EmailJS. Les mots de passe ne sont jamais inclus dans les e-mails.

## Configuration serveur Firebase Admin

Dans Firebase Console → **Paramètres du projet → Comptes de service**, créez une clé privée de compte de service. Configurez les valeurs suivantes dans `.env.local` en développement et dans les variables d’environnement privées de l’hébergeur en production :

```env
FIREBASE_ADMIN_PROJECT_ID=gestion-caisse-dev9
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-fbsvc@gestion-caisse-dev9.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCySvktr80MpZJy\nCXxjYzz208jsVwPUqGsyWBIIMK4qrzVqm1pky1ecAyu349M9x5gsL6KcV9fbvTpo\nDdOL/SqPlecjD1fZO0AKNCy9CIazMfqQg5YdmPjZuCz0rnV1GNTPgGwuMHbReawg\nEj1BDXtb4hHw2pkNH+IoWEkk6KNGY4WN5g6Y3Ot1HYQDpG6aFYiQNtryq1mTKl/9\nBwaInbTPWLfZdQuNYW0XE9PY6yVM9cV1KMbfwfobXLZjk9uCVIFNz/dsxlPbw8iA\ngd0C0m2i2JuI1aebMMQBKLQcbjd2rMD+7wOzNZU3IHyYIvqw6FBric4vtXXVWlgb\nVjP4SDu/AgMBAAECggEAVslR46BIgphx4ZqmdsaOnWNX0VtF3RUiIP5nwJ7ZmKNy\nr/LxHFEy0xlkBX4bjF4Ev7VsRQgpZagFrzLTv7e7KOuB+Dn2vCIwOQdOo7Frx/xT\nCFdVEhEtSOVy1KO7PwWYSW0su4sRu0OrumzGbkz+uCoiK4hsqcvUTWk0KYgoOhFV\np/aTJxBdyf0CfhZvmE32DlePf0vYUMm0u9YgfcgNSdstr6lyBd2GLxH4aDQ1jmwu\n/XmEp1IUACUHzjl7csOVXqafYUv7HPYhMBaLeYNsgLQCriJyTE7Jdtyj6auYG5pw\nAT1dgw3hb92qMiCZT6m0vhgM0gUY6l2fU0eT5PAKUQKBgQDX7+AJqkAM+9WJnlya\n3atlvqYfjyoT4g5reXMIC0GFECunkRQhUXIq9dj4J+q/jj5hGIIlTCp7hKAtFLYg\nVTWWPmMUuoxuWWUJmbr5c8kVfklpz69y2eqSeOqhNZ0ocvvKCu70obKrwFumLAMp\n5MFFt4Jpe2OLEYFkLaVl3yVJVwKBgQDTXye4/O7T6QU9YtdzMP6sM4LuOiRrijRl\nAnnOdCzjOxVo+3/q24k215W4Lh6lGpxaY8n2pBfNBY0R5Yeq4kXgrql7En9ChHh8\n975YkXoTsrLxFxIf3kqRn9GOUB1Fr5xcLEBU6cLhxzeLQWbZDYvzZIlfR26IuuMv\n3d/eiXPX2QKBgGCeiFRKxVYJ6MYnAbCZtvNTlulQGbfD0kfsk7fpsWtkjOPxWlx+\nIONwFaET20nSz76KRNGDfw69jR4ewk89UTjkuVixD9zgSwE8tBih4junwhmCQDLX\npsnbKMDxSFys9lS1B66WG2gWLevwjYnVPVWAgu3HtAap0oeMlRE8A2cJAoGBAMBR\nKsZAtFhxAwh4X0l6wa0SbUWt9yc1pzhkiUlUIOdbAb70Xc3lk7Incx0SMWXNkYcY\nllDnupQbQeCPs+HCYQvuP1wwV0PBXhNuIm1ZZ/Z2OCPt9tqyGazn+fX/ZLLb9mtT\nA/F+g4eECECW8Cn7DmQVDHx5dNPJHx6VRLSo4ZL5AoGAfoZTXvrpW64cQJX2tBkz\nIjs4CB3fzLKo/wXyXm9AcDfayoOEafdMKDqI/iMtuupMDwLvYX0q+MOBM2sbrWGw\nv7pDcbo7SL2Vf15AfIGjAUQt7U8abYoRlbTBZVfKyJzQec3Tw0fo4CBarmUr0FRk\nazbqolCWRHM4+odJ23FcNPs=\n-----END PRIVATE KEY-----\n"
APP_BASE_URL=http://localhost:3000
```

Remplacez `APP_BASE_URL` par l’URL exacte de l’application en production. Le domaine correspondant doit aussi figurer dans **Authentication → Paramètres → Domaines autorisés**. Le projet Admin doit être le même que `NEXT_PUBLIC_FIREBASE_PROJECT_ID`.

**Ne préfixez jamais ces variables par `NEXT_PUBLIC_` et ne publiez ni ne partagez la clé privée.** Le compte de service est utilisé uniquement côté serveur pour générer le lien d’action Firebase; il ne transmet pas le mot de passe. L’envoi EmailJS s’effectue depuis le navigateur, car les appels serveur sont désactivés dans les paramètres de sécurité EmailJS. N’activez pas l’accès EmailJS depuis les environnements serveur pour ce parcours. Si une clé a été exposée, révoquez-la dans Firebase Console et créez-en une nouvelle.

Dans Firebase Console → **Authentication → Sign-in method**, activez également **E-mail/Mot de passe**. Les nouveaux membres reçoivent un seul e-mail EmailJS de bienvenue contenant le lien Firebase à usage unique. La connexion accepte l’adresse e-mail ou le numéro de téléphone enregistré avec le mot de passe choisi via ce lien. La fonction « Mot de passe oublié » continue d’utiliser l’e-mail de réinitialisation Firebase.

Un ancien compte administrateur sera lié à Firebase Auth à sa prochaine connexion. Il doit donc avoir une adresse e-mail; si son ancien mot de passe ne respecte pas les exigences Firebase, un lien de configuration lui sera envoyé.
