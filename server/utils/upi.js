const crypto = require('crypto');
const env = require('../config/env');
const { paiseToRupees } = require('./money');

const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const GENERIC_UPI_SCHEME_URI = 'upi://pay';
const GENERIC_ANDROID_UPI_INTENT = 'intent://pay#Intent;scheme=upi;action=android.intent.action.VIEW;end';

/**
 * Generates a unique transaction reference (`tr` param) for personal UPI tracking.
 */
function generateTransactionRef() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ET${ts}${rand}`;
}

/**
 * Resolves a legitimate, explicitly configured recipient UPI VPA from server environment config
 * (e.g., UPI_RECIPIENT_MAP or DEFAULT_UPI_VPA). Never invents or fabricates a recipient ID.
 */
function resolveConfiguredRecipientVpa(merchantName) {
  const target = String(merchantName || '').trim().toLowerCase();
  if (target && env.upiRecipientMap && typeof env.upiRecipientMap === 'object') {
    for (const [key, val] of Object.entries(env.upiRecipientMap)) {
      if (key.trim().toLowerCase() === target && VPA_REGEX.test(String(val || '').trim())) {
        return String(val).trim();
      }
    }
  }
  if (env.defaultUpiVpa && VPA_REGEX.test(env.defaultUpiVpa)) {
    return env.defaultUpiVpa;
  }
  return null;
}

/**
 * Builds standard NPCI/Android `upi://pay` URI using RFC 3986 `%20` percent encoding
 * (never `+`) only when a valid configured recipient VPA is present.
 */
function buildAndroidUpiUri({ recipientVpa, merchantName, amountPaise, trRef, note }) {
  if (!recipientVpa || !VPA_REGEX.test(recipientVpa)) {
    return null;
  }
  const amount = paiseToRupees(amountPaise).toFixed(2);
  const fields = [
    ['pa', recipientVpa],
    ['pn', String(merchantName || 'Merchant').trim().slice(0, 50)],
    ['am', amount],
    ['cu', 'INR'],
    ['tr', trRef],
    ['tn', String(note || 'Personal expense payment').trim().slice(0, 80)],
  ];
  const query = fields.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return `upi://pay?${query}`;
}

/**
 * Builds an Android Chrome `intent://` URI that invokes the system UPI app chooser
 * (Google Pay, PhonePe, Paytm, BHIM, etc.). If no valid `upi://pay?...` exists,
 * returns the generic Android UPI chooser intent without fabricating a payee address.
 */
function buildAndroidIntentUri(upiUri) {
  if (!upiUri || !upiUri.startsWith('upi://pay?')) {
    return GENERIC_ANDROID_UPI_INTENT;
  }
  const query = upiUri.slice('upi://pay?'.length);
  return `intent://pay?${query}#Intent;scheme=upi;action=android.intent.action.VIEW;end`;
}

function verifyWebhookSignature(rawPayloadString, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawPayloadString)
    .digest('hex');

  const sigBuf = Buffer.from(String(signatureHeader).trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = {
  GENERIC_UPI_SCHEME_URI,
  GENERIC_ANDROID_UPI_INTENT,
  generateTransactionRef,
  resolveConfiguredRecipientVpa,
  buildAndroidUpiUri,
  buildAndroidIntentUri,
  verifyWebhookSignature,
};
