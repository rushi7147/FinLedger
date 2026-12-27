require('dotenv').config();

let upiRecipientMap = {};
if (process.env.UPI_RECIPIENT_MAP) {
  try {
    upiRecipientMap = JSON.parse(process.env.UPI_RECIPIENT_MAP);
  } catch {
    upiRecipientMap = {};
  }
}

const env = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  jwtSecret: process.env.JWT_SECRET || 'dev-fallback-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  defaultUpiVpa: (process.env.DEFAULT_UPI_VPA || '').trim(),
  upiRecipientMap,
  upiWebhookSecret: process.env.UPI_WEBHOOK_SECRET || 'dev-upi-webhook-secret',
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
};

module.exports = env;
