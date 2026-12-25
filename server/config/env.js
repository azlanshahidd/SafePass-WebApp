require('dotenv').config();
const path = require('path');

function required(name, fallback) {
  const val = process.env[name] ?? fallback;
  if (val === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

const env = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  APP_BASE_URL: required('APP_BASE_URL', 'http://localhost:3000'),

  // Self-contained JSON data file — lives inside the project by default, so
  // moving the project folder moves the data with it. Override with an
  // absolute path in .env if you want the file stored elsewhere.
  DB_PATH: process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'vaultway.json'),

  SESSION_JWT_SECRET: required('SESSION_JWT_SECRET'),
  TRUSTED_DEVICE_JWT_SECRET: required('TRUSTED_DEVICE_JWT_SECRET'),
  TOKEN_ENCRYPTION_KEY: required('TOKEN_ENCRYPTION_KEY'), // 32-byte hex

  SESSION_IDLE_TIMEOUT_MINUTES: parseInt(process.env.SESSION_IDLE_TIMEOUT_MINUTES || '20', 10),
  TRUSTED_DEVICE_DAYS: parseInt(process.env.TRUSTED_DEVICE_DAYS || '30', 10),
  OTP_TTL_MINUTES: parseInt(process.env.OTP_TTL_MINUTES || '8', 10),
  OTP_MAX_ATTEMPTS: parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10),
  OTP_RESEND_COOLDOWN_SECONDS: parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10),

  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || 'resend',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  EMAIL_FROM: process.env.EMAIL_FROM || 'Secure Cloud Platform <no-reply@example.com>',

  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || '',

  MS_CLIENT_ID: process.env.MS_CLIENT_ID || '',
  MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET || '',
  MS_TENANT_ID: process.env.MS_TENANT_ID || 'common',
  MS_REDIRECT_URI: process.env.MS_REDIRECT_URI || '',

  DROPBOX_CLIENT_ID: process.env.DROPBOX_CLIENT_ID || '',
  DROPBOX_CLIENT_SECRET: process.env.DROPBOX_CLIENT_SECRET || '',
  DROPBOX_REDIRECT_URI: process.env.DROPBOX_REDIRECT_URI || '',

  PCLOUD_CLIENT_ID: process.env.PCLOUD_CLIENT_ID || '',
  PCLOUD_CLIENT_SECRET: process.env.PCLOUD_CLIENT_SECRET || '',
  PCLOUD_REDIRECT_URI: process.env.PCLOUD_REDIRECT_URI || '',
};

module.exports = { env };
