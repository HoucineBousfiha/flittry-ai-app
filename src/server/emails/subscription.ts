/**
 * Flittry Plus emails (Resend, from hello@flittry.com): one for each subscription moment
 * RevenueCat's webhook reports, with the receipt details, in the user's app language (EN/FR/AR,
 * right to left in Arabic). Only for signed-in users (guests have no email). Apple bills and sends
 * its own receipt; this is Flittry's summary. Rendered here; sent by `send-subscription-email`.
 */

export type SubscriptionEmailKind = 'started' | 'renewed' | 'cancelled' | 'ended' | 'resumed' | 'restored' | 'changed' | 'payment_failed' | 'linked';

/** What the webhook event says about the purchase (no personal data). */
export type SubscriptionDetails = {
  productId: string | null;
  /** The price in the currency the user paid, and that currency (ISO code). */
  price: number | null;
  currency: string | null;
  trial: boolean;
  purchasedAt: number | null;
  /** When the current period (or the trial) ends, or when Plus ends after a cancellation. */
  expiresAt: number | null;
  transactionId: string | null;
  /** Test Store or App Store sandbox (kept for the logs; the email itself looks the same). */
  sandbox: boolean;
};

/** Which subscription email a RevenueCat webhook event sends (none for the others). */
export function emailKindOf(event: { type?: string; cancel_reason?: string | null; expiration_at_ms?: number | null }, now = Date.now()): SubscriptionEmailKind | null {
  switch (event.type) {
    case 'INITIAL_PURCHASE':
      return 'started';
    case 'RENEWAL':
      return 'renewed';
    case 'CANCELLATION':
      // A refund ends access at once; otherwise Plus runs until the end of the period.
      return event.cancel_reason === 'CUSTOMER_SUPPORT' || (event.expiration_at_ms ?? 0) <= now ? 'ended' : 'cancelled';
    case 'UNCANCELLATION':
      return 'resumed';
    case 'EXPIRATION':
      return 'ended';
    case 'TRANSFER':
      return 'restored';
    case 'PRODUCT_CHANGE':
      return 'changed';
    case 'BILLING_ISSUE':
      return 'payment_failed';
    default:
      return null;
  }
}

type Lang = 'en' | 'fr' | 'ar';

const T = {
  en: {
    locale: 'en-US',
    plan: { yearly: 'Flittry Plus · Yearly', weekly: 'Flittry Plus · Weekly', other: 'Flittry Plus' },
    labels: { plan: 'Plan', amount: 'Amount', date: 'Date', trialEnds: 'Free trial ends', nextRenewal: 'Next renewal', endsOn: 'Plus ends on', order: 'Order number' },
    free: 'Free during the trial',
    billedBy: 'Billed by Apple. To change or cancel your plan: iPhone Settings → your name → Subscriptions.',
    help: 'Questions? Just reply to this email.',
    signature: 'The Flittry team 💜',
    kinds: {
      started: { subject: 'Welcome to Flittry Plus ✨', title: 'You’re on Flittry Plus', body: 'Every mood, unlimited replies, Translate, Rewrite and your own moods are yours. Here are the details of your plan.', trialBody: 'Your free trial has started. You won’t be charged before it ends, and you can cancel anytime before then.' },
      renewed: { subject: 'Your Flittry Plus receipt', title: 'Flittry Plus renewed', body: 'Thanks for staying with us. Here is your receipt.' },
      cancelled: { subject: 'Your Flittry Plus won’t renew', title: 'Renewal turned off', body: 'Your Flittry Plus stays on until the date below, then won’t renew. Your own moods will be locked, not deleted, and come back if you return.' },
      ended: { subject: 'Your Flittry Plus has ended', title: 'Flittry Plus has ended', body: 'You’re back on the free plan (3 replies a day). Your own moods are locked, not deleted: they come back as soon as you rejoin.' },
      resumed: { subject: 'Flittry Plus will keep going', title: 'Renewal is back on', body: 'Your Flittry Plus will renew as usual. Nothing else to do.' },
      restored: { subject: 'Flittry Plus is back on this account', title: 'Flittry Plus restored', body: 'Your subscription is active on this account again.' },
      changed: { subject: 'Your Flittry Plus plan changed', title: 'New plan', body: 'Your Flittry Plus plan has changed. Here are the new details.' },
      linked: { subject: 'Your Flittry Plus receipts will come here 💜', title: 'Flittry Plus is on your account', body: 'You signed in, so your Flittry Plus receipts and notices will now come to this email. Here is your plan.' },
      payment_failed: { subject: 'Action needed: your Flittry Plus payment', title: 'Your payment didn’t go through', body: 'Apple couldn’t charge your payment method. Update it in iPhone Settings → your name → Payment & Shipping to keep Flittry Plus.' },
    },
    manage: 'Manage subscription',
    updatePayment: 'Update payment method',
    why: 'You’re receiving this email because you have Flittry Plus on your Flittry account.',
    links: { site: 'flittry.com', terms: 'Terms', privacy: 'Privacy', support: 'Support' },
  },
  fr: {
    locale: 'fr-FR',
    plan: { yearly: 'Flittry Plus · Annuel', weekly: 'Flittry Plus · Hebdomadaire', other: 'Flittry Plus' },
    labels: { plan: 'Offre', amount: 'Montant', date: 'Date', trialEnds: 'Fin de l’essai gratuit', nextRenewal: 'Prochain renouvellement', endsOn: 'Plus se termine le', order: 'Numéro de commande' },
    free: 'Gratuit pendant l’essai',
    billedBy: 'Facturé par Apple. Pour changer ou annuler ton offre : Réglages de l’iPhone → ton nom → Abonnements.',
    help: 'Une question ? Réponds simplement à cet e-mail.',
    signature: 'L’équipe Flittry 💜',
    kinds: {
      started: { subject: 'Bienvenue dans Flittry Plus ✨', title: 'Tu es passé à Flittry Plus', body: 'Toutes les humeurs, des réponses illimitées, la traduction, la réécriture et tes propres humeurs sont à toi. Voici le détail de ton offre.', trialBody: 'Ton essai gratuit a commencé. Rien ne sera prélevé avant sa fin, et tu peux annuler à tout moment d’ici là.' },
      renewed: { subject: 'Ton reçu Flittry Plus', title: 'Flittry Plus renouvelé', body: 'Merci de rester avec nous. Voici ton reçu.' },
      cancelled: { subject: 'Ton Flittry Plus ne sera pas renouvelé', title: 'Renouvellement désactivé', body: 'Ton Flittry Plus reste actif jusqu’à la date ci-dessous, puis ne sera pas renouvelé. Tes humeurs perso seront verrouillées, pas supprimées, et reviendront si tu reviens.' },
      ended: { subject: 'Ton Flittry Plus est terminé', title: 'Flittry Plus est terminé', body: 'Tu es revenu à l’offre gratuite (3 réponses par jour). Tes humeurs perso sont verrouillées, pas supprimées : elles reviennent dès que tu reprends Plus.' },
      resumed: { subject: 'Flittry Plus continue', title: 'Renouvellement réactivé', body: 'Ton Flittry Plus se renouvellera comme d’habitude. Rien d’autre à faire.' },
      restored: { subject: 'Flittry Plus est de retour sur ce compte', title: 'Flittry Plus restauré', body: 'Ton abonnement est de nouveau actif sur ce compte.' },
      changed: { subject: 'Ton offre Flittry Plus a changé', title: 'Nouvelle offre', body: 'Ton offre Flittry Plus a changé. Voici le nouveau détail.' },
      linked: { subject: 'Tes reçus Flittry Plus arriveront ici 💜', title: 'Flittry Plus est sur ton compte', body: 'Tu t’es connecté : tes reçus et avis Flittry Plus arriveront désormais à cette adresse. Voici ton offre.' },
      payment_failed: { subject: 'Action requise : ton paiement Flittry Plus', title: 'Ton paiement n’est pas passé', body: 'Apple n’a pas pu débiter ton moyen de paiement. Mets-le à jour dans Réglages de l’iPhone → ton nom → Paiement et livraison pour garder Flittry Plus.' },
    },
    manage: 'Gérer l’abonnement',
    updatePayment: 'Mettre à jour le paiement',
    why: 'Tu reçois cet e-mail parce que tu as Flittry Plus sur ton compte Flittry.',
    links: { site: 'flittry.com', terms: 'Conditions', privacy: 'Confidentialité', support: 'Aide' },
  },
  ar: {
    locale: 'ar',
    plan: { yearly: 'Flittry Plus · سنوي', weekly: 'Flittry Plus · أسبوعي', other: 'Flittry Plus' },
    labels: { plan: 'الخطة', amount: 'المبلغ', date: 'التاريخ', trialEnds: 'نهاية التجربة المجانية', nextRenewal: 'التجديد القادم', endsOn: 'ينتهي Plus في', order: 'رقم الطلب' },
    free: 'مجانًا خلال التجربة',
    billedBy: 'الفوترة عبر Apple. لتغيير خطتك أو إلغائها: إعدادات iPhone ← اسمك ← الاشتراكات.',
    help: 'لديك سؤال؟ ردّ على هذه الرسالة فقط.',
    signature: 'فريق Flittry 💜',
    kinds: {
      started: { subject: 'مرحبًا بك في Flittry Plus ✨', title: 'أصبحت مشتركًا في Flittry Plus', body: 'كل الأمزجة، وردود بلا حدود، والترجمة، وإعادة الصياغة، وأمزجتك الخاصة أصبحت لك. إليك تفاصيل خطتك.', trialBody: 'بدأت تجربتك المجانية. لن يُخصم أي مبلغ قبل نهايتها، ويمكنك الإلغاء في أي وقت قبل ذلك.' },
      renewed: { subject: 'إيصال Flittry Plus الخاص بك', title: 'تم تجديد Flittry Plus', body: 'شكرًا لبقائك معنا. إليك إيصالك.' },
      cancelled: { subject: 'لن يتجدد Flittry Plus', title: 'تم إيقاف التجديد', body: 'يبقى Flittry Plus مفعّلًا حتى التاريخ أدناه، ثم لن يتجدد. ستُقفل أمزجتك الخاصة ولن تُحذف، وتعود إذا رجعت.' },
      ended: { subject: 'انتهى Flittry Plus', title: 'انتهى Flittry Plus', body: 'عدت إلى الخطة المجانية (3 ردود يوميًا). أمزجتك الخاصة مقفلة ولم تُحذف: تعود بمجرد اشتراكك من جديد.' },
      resumed: { subject: 'سيستمر Flittry Plus', title: 'عاد التجديد', body: 'سيتجدد Flittry Plus كالمعتاد. لا شيء آخر لتفعله.' },
      restored: { subject: 'عاد Flittry Plus إلى هذا الحساب', title: 'تمت استعادة Flittry Plus', body: 'اشتراكك مفعّل من جديد على هذا الحساب.' },
      changed: { subject: 'تغيّرت خطة Flittry Plus', title: 'خطة جديدة', body: 'تغيّرت خطة Flittry Plus الخاصة بك. إليك التفاصيل الجديدة.' },
      linked: { subject: 'ستصلك إيصالات Flittry Plus هنا 💜', title: 'أصبح Flittry Plus على حسابك', body: 'سجّلت الدخول، لذا ستصلك إيصالات Flittry Plus وإشعاراته على هذا البريد من الآن. إليك خطتك.' },
      payment_failed: { subject: 'إجراء مطلوب: دفع Flittry Plus', title: 'لم تتم عملية الدفع', body: 'لم تتمكن Apple من الخصم من وسيلة الدفع. حدّثها في إعدادات iPhone ← اسمك ← الدفع والشحن للاحتفاظ بـ Flittry Plus.' },
    },
    manage: 'إدارة الاشتراك',
    updatePayment: 'تحديث وسيلة الدفع',
    why: 'تصلك هذه الرسالة لأن لديك Flittry Plus على حسابك في Flittry.',
    links: { site: 'flittry.com', terms: 'الشروط', privacy: 'الخصوصية', support: 'المساعدة' },
  },
} as const;

/** Flittry's website (the footer links), and Apple's pages for the buttons. */
const SITE = 'https://flittry.com';
const APPLE_SUBSCRIPTIONS = 'https://apps.apple.com/account/subscriptions';
const APPLE_BILLING = 'https://apps.apple.com/account/billing';
/** The 3D wordmark, served by ImageKit (project rule: images through ImageKit). */
const imagekit = () => (process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT || process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/ythxcqer8').replace(/\/$/, '');
const sitePath = (lang: Lang, page: string) => `${SITE}${lang === 'en' ? '' : `/${lang}`}/${page}/`;

const langOf = (appLanguage: string | null | undefined): Lang => (appLanguage === 'fr' || appLanguage === 'ar' ? appLanguage : 'en');

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function planName(lang: Lang, productId: string | null) {
  const t = T[lang].plan;
  if (productId?.includes('yearly') || productId?.includes('annual')) return t.yearly;
  if (productId?.includes('weekly')) return t.weekly;
  return t.other;
}

function money(lang: Lang, price: number | null, currency: string | null) {
  if (price == null || !currency) return null;
  try {
    return new Intl.NumberFormat(T[lang].locale, { style: 'currency', currency }).format(price);
  } catch {
    return `${price.toFixed(2)} ${currency}`;
  }
}

function day(lang: Lang, at: number | null, timeZone: string | null) {
  if (!at) return null;
  try {
    return new Intl.DateTimeFormat(T[lang].locale, { dateStyle: 'long', timeZone: timeZone || 'UTC' }).format(at);
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

/** The email for one subscription moment: subject, HTML and plain text, in the user's language. */
export function renderSubscriptionEmail(kind: SubscriptionEmailKind, details: SubscriptionDetails, user: { appLanguage: string | null; timeZone: string | null }) {
  const lang = langOf(user.appLanguage);
  const t = T[lang];
  const k = t.kinds[kind];
  const trialStart = kind === 'started' && details.trial;
  const body = trialStart && 'trialBody' in k ? k.trialBody : k.body;
  const rows: [string, string][] = [[t.labels.plan, planName(lang, details.productId)]];
  if (kind !== 'payment_failed') {
    const amount = trialStart ? t.free : money(lang, details.price, details.currency);
    if (amount && (kind === 'started' || kind === 'renewed' || kind === 'changed' || kind === 'restored')) rows.push([t.labels.amount, amount]);
    const date = day(lang, details.purchasedAt, user.timeZone);
    if (date && kind !== 'cancelled' && kind !== 'ended') rows.push([t.labels.date, date]);
    const until = day(lang, details.expiresAt, user.timeZone);
    if (until) rows.push([trialStart ? t.labels.trialEnds : kind === 'cancelled' || kind === 'ended' ? t.labels.endsOn : t.labels.nextRenewal, until]);
    if (details.transactionId && (kind === 'started' || kind === 'renewed' || kind === 'changed')) rows.push([t.labels.order, details.transactionId]);
  }
  const subject = k.subject;
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const align = lang === 'ar' ? 'right' : 'left';
  const logo = imagekit() ? `<img src="${imagekit()}/flittry/brand/wordmark-3d.png?tr=w-320" width="132" alt="Flittry" style="display:block;border:0;width:132px;height:auto;">` : '<span style="font-size:26px;font-weight:800;color:#5B39E3;">Flittry</span>';
  // The button: Apple's subscriptions page (or billing, when a payment failed); none once Plus has ended.
  const button = kind === 'ended' ? null : kind === 'payment_failed' ? { label: t.updatePayment, url: APPLE_BILLING } : { label: t.manage, url: APPLE_SUBSCRIPTIONS };
  const link = (label: string, url: string) => `<a href="${url}" style="color:#6B6E80;text-decoration:underline;">${escape(label)}</a>`;
  const footerLinks = [link(t.links.site, lang === 'en' ? `${SITE}/` : `${SITE}/${lang}/`), link(t.links.terms, sitePath(lang, 'terms')), link(t.links.privacy, sitePath(lang, 'privacy')), link(t.links.support, sitePath(lang, 'contact'))].join(' &nbsp;·&nbsp; ');
  const html = `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#F4F2FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1E26;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escape(body)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F2FF;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td align="center" style="padding-bottom:18px;">${logo}</td></tr>
<tr><td style="background:#FFFFFF;border-radius:20px;padding:32px 28px;text-align:${align};" dir="${dir}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:22px;line-height:28px;font-weight:700;padding-bottom:10px;">${escape(k.title)}</td></tr>
<tr><td style="font-size:16px;line-height:24px;color:#3D4050;padding-bottom:22px;">${escape(body)}</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E6E3F5;border-radius:14px;border-collapse:separate;">
${rows.map(([label, value], i) => `<tr><td style="padding:12px 14px;font-size:14px;color:#6B6E80;${i ? 'border-top:1px solid #EFEDF8;' : ''}">${escape(label)}</td><td style="padding:12px 14px;font-size:14px;font-weight:600;text-align:${lang === 'ar' ? 'left' : 'right'};${i ? 'border-top:1px solid #EFEDF8;' : ''}">${escape(value)}</td></tr>`).join('\n')}
</table></td></tr>
${button ? `<tr><td align="center" style="padding-top:24px;"><a href="${button.url}" style="display:inline-block;background:#5B39E3;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:999px;">${escape(button.label)}</a></td></tr>` : ''}
<tr><td style="font-size:13px;line-height:20px;color:#6B6E80;padding-top:24px;">${escape(t.billedBy)}</td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#6B6E80;padding-top:8px;">${escape(t.help)}</td></tr>
<tr><td style="font-size:15px;font-weight:600;padding-top:20px;">${escape(t.signature)}</td></tr>
</table></td></tr>
<tr><td align="center" style="padding:20px 16px 0;font-size:12px;line-height:18px;color:#8A8DA0;">${escape(t.why)}</td></tr>
<tr><td align="center" style="padding:8px 16px 0;font-size:12px;line-height:18px;">${footerLinks}</td></tr>
</table>
</td></tr></table></body></html>`;
  const text = [k.title, '', body, '', ...rows.map(([label, value]) => `${label}: ${value}`), '', ...(button ? [`${button.label}: ${button.url}`, ''] : []), t.billedBy, t.help, '', t.signature, '', t.why, `${SITE}`].join('\n');
  return { subject, html, text, lang };
}
