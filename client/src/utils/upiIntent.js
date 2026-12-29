const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const GENERIC_UPI_SCHEME_URI = 'upi://pay';
export const GENERIC_ANDROID_UPI_INTENT =
  'intent://pay#Intent;scheme=upi;action=android.intent.action.VIEW;end';

export function isAndroidDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function prefersAndroidIntentSyntax() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (!/Android/i.test(ua)) return false;
  if (/Firefox\//i.test(ua) && !/Seamonkey/i.test(ua)) return false;
  return true;
}

export function generateClientTrRef() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, '0').slice(0, 8);
  return `ET${ts}${rand}`.replace(/[^A-Z0-9]/g, '').slice(0, 24);
}

export function buildClientUpiDeepLink({ recipientVpa, merchantName, amount, trRef, note }) {
  if (!recipientVpa || !VPA_REGEX.test(String(recipientVpa).trim())) {
    return null;
  }
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;

  const fields = [
    ['pa', String(recipientVpa).trim()],
    ['pn', String(merchantName || 'Merchant').trim().slice(0, 50)],
    ['am', num.toFixed(2)],
    ['cu', 'INR'],
    ['tr', trRef],
    ['tn', String(note || 'Personal expense payment').trim().slice(0, 80)],
  ];
  const query = fields.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return `upi://pay?${query}`;
}

export function buildAndroidLaunchTarget({ recipientVpa, merchantName, amount, trRef, note }) {
  const upiUri = buildClientUpiDeepLink({ recipientVpa, merchantName, amount, trRef, note });
  if (upiUri) {
    const query = upiUri.slice('upi://pay?'.length);
    return {
      launchMode: 'MERCHANT_ADDRESSED',
      requiresRecipientDetails: false,
      upiUri,
      androidIntentUri: `intent://pay?${query}#Intent;scheme=upi;action=android.intent.action.VIEW;end`,
      fallbackSchemeUri: upiUri,
    };
  }

  return {
    launchMode: 'GENERIC_CHOOSER',
    requiresRecipientDetails: true,
    upiUri: null,
    androidIntentUri: GENERIC_ANDROID_UPI_INTENT,
    fallbackSchemeUri: GENERIC_UPI_SCHEME_URI,
  };
}

export function getBestAndroidLaunchUrl(target) {
  if (!target) return GENERIC_ANDROID_UPI_INTENT;
  return prefersAndroidIntentSyntax()
    ? target.androidIntentUri || GENERIC_ANDROID_UPI_INTENT
    : target.fallbackSchemeUri || GENERIC_UPI_SCHEME_URI;
}
