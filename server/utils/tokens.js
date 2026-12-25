const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { env } = require('../config/env');

const SESSION_COOKIE = 'session';
const TRUSTED_DEVICE_COOKIE = 'trusted_device';

function signSession(userId) {
  return jwt.sign({ sub: userId, type: 'session' }, env.SESSION_JWT_SECRET, {
    expiresIn: `${env.SESSION_IDLE_TIMEOUT_MINUTES}m`,
  });
}

function verifySession(token) {
  try {
    return jwt.verify(token, env.SESSION_JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * Trusted-device cookie carries a random opaque id (not the user id) so a
 * leaked cookie alone can't be replayed elsewhere without the matching
 * server-side trusted_devices row, which can be revoked at any time.
 */
function signTrustedDevice(deviceRecordId) {
  return jwt.sign({ did: deviceRecordId, type: 'trusted_device' }, env.TRUSTED_DEVICE_JWT_SECRET, {
    expiresIn: `${env.TRUSTED_DEVICE_DAYS}d`,
  });
}

function verifyTrustedDevice(token) {
  try {
    return jwt.verify(token, env.TRUSTED_DEVICE_JWT_SECRET);
  } catch {
    return null;
  }
}

/** Stable fingerprint for rate-limiting/OTP binding — not used for security identity by itself. */
function fingerprintRequest(req) {
  const ua = req.headers['user-agent'] || 'unknown-ua';
  const ipSeed = req.ip || 'unknown-ip';
  return crypto.createHash('sha256').update(`${ua}::${ipSeed}`).digest('hex').slice(0, 32);
}

const cookieBaseOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

module.exports = {
  SESSION_COOKIE,
  TRUSTED_DEVICE_COOKIE,
  signSession,
  verifySession,
  signTrustedDevice,
  verifyTrustedDevice,
  fingerprintRequest,
  cookieBaseOptions,
};
