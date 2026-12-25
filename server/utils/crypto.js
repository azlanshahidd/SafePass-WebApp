const crypto = require('crypto');
const { env } = require('../config/env');

// TOKEN_ENCRYPTION_KEY must be a 32-byte value expressed as 64 hex chars.
const KEY = Buffer.from(env.TOKEN_ENCRYPTION_KEY, 'hex');
if (KEY.length !== 32) {
  throw new Error('TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars). Generate one with `openssl rand -hex 32`.');
}

const ALGO = 'aes-256-gcm';

/**
 * Encrypts a plaintext string (e.g. an OAuth refresh token) for storage.
 * Returns { ciphertext, iv, tag } — each hex-encoded — to store separately.
 */
function encryptSecret(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: ciphertext.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
  };
}

function decryptSecret({ ciphertext, iv, tag }) {
  const decipher = crypto.createDecipheriv(ALGO, KEY, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'hex')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

/** SHA-256 hash used for OTP codes and one-time tokens (fast, fixed-length secrets). */
function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Constant-time-ish comparison for hashed secrets. */
function safeEqual(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = { encryptSecret, decryptSecret, sha256Hex, safeEqual };
