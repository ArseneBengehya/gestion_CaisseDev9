interface CaisseEmail {
  toEmail: string;
  toName: string;
  subject: string;
  message: string;
  telephone?: string;
  role?: string;
  passwordSetupLink?: string;
}

export async function envoyerEmailCaisse({
  toEmail,
  toName,
  subject,
  message,
  telephone = '',
  role = '',
  passwordSetupLink = '',
}: CaisseEmail): Promise<void> {
  const serviceId = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID;
  const templateId = process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID;
  const publicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY;

  if (!serviceId || !templateId || !publicKey) {
    throw new Error('EmailJS n’est pas configuré. Renseignez les identifiants EmailJS dans les variables d’environnement.');
  }
  if (!toEmail.trim()) {
    throw new Error('Une adresse e-mail est nécessaire pour envoyer cette notification.');
  }

  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: {
        to_email: toEmail.trim(),
        to_name: toName,
        subject,
        message,
        telephone,
        email: toEmail.trim(),
        role,
        password_setup_link: passwordSetupLink,
      },
    }),
  });

  if (!response.ok) {
    const responseText = await response.text();
    if (responseText.toLowerCase().includes('template id not found')) {
      throw new Error('EmailJS ne trouve pas le modèle configuré. Vérifiez que NEXT_PUBLIC_EMAILJS_TEMPLATE_ID contient son Template ID exact (par exemple template_xxxxx), puis redémarrez le serveur Next.js.');
    }
    throw new Error(`L’envoi de l’e-mail a échoué (${response.status})${responseText ? ` : ${responseText}` : '.'}`);
  }
}
