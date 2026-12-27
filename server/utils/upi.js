const crypto = require('crypto');
const env = require('../config/env');
const { paiseToRupees } = require('./money');

const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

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
 * Builds standard Android-compatible `upi://pay` intent URI only when a valid
 * configured recipient VPA is present. Never generates an invalid UPI link.
 */
function buildAndroidUpiUri({ recipientVpa, merchantName, amountPaise, trRef, note }) {
  if (!recipientVpa || !VPA_REGEX.test(recipientVpa)) {
    return null;
  }
  const amount = paiseToRupees(amountPaise).toFixed(2);
  const params = new URLSearchParams({
    pa: recipientVpa,
    pn: String(merchantName || 'Merchant').trim().slice(0, 50),
    am: amount,
    cu: 'INR',
    tr: trRef,
    tn: String(note || 'Personal expense payment').trim().slice(0, 80),
  });
  return `upi://pay?${params.toString()}`;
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
  generateTransactionRef,
  resolveConfiguredRecipientVpa,
  buildAndroidUpiUri,
  verifyWebhookSignature,
};
