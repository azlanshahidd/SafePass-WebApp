const store = require('../db/store');
const { env } = require('../config/env');
const { v4: uuidv4 } = require('uuid');

async function invalidatePendingOtps(userId, deviceFingerprint) {
  const now = new Date().toISOString();
  store
    .find('login_otps', (o) => o.user_id === userId && o.device_fingerprint === deviceFingerprint && !o.consumed_at)
    .forEach((o) => store.update('login_otps', o.id, { consumed_at: now }));
}

async function createOtp({ userId, codeHash, deviceFingerprint }) {
  const now = Date.now();
  const record = {
    id: uuidv4(),
    user_id: userId,
    code_hash: codeHash,
    device_fingerprint: deviceFingerprint,
    attempt_count: 0,
    max_attempts: env.OTP_MAX_ATTEMPTS,
    locked_at: null,
    expires_at: new Date(now + env.OTP_TTL_MINUTES * 60 * 1000).toISOString(),
    consumed_at: null,
    created_at: new Date(now).toISOString(),
  };
  store.insert('login_otps', record);
  return record;
}

async function getActiveOtp(userId, deviceFingerprint) {
  const nowIso = new Date().toISOString();
  const matches = store.find(
    'login_otps',
    (o) =>
      o.user_id === userId &&
      o.device_fingerprint === deviceFingerprint &&
      !o.consumed_at &&
      !o.locked_at &&
      o.expires_at > nowIso
  );
  matches.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return matches[0] || null;
}

async function getMostRecentOtp(userId, deviceFingerprint) {
  const matches = store.find(
    'login_otps',
    (o) => o.user_id === userId && o.device_fingerprint === deviceFingerprint
  );
  matches.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return matches[0] || null;
}

async function incrementAttempt(otpId) {
  const otp = store.get('login_otps', otpId);
  if (!otp) return null;
  return store.update('login_otps', otpId, { attempt_count: otp.attempt_count + 1 });
}

async function lockOtp(otpId) {
  store.update('login_otps', otpId, { locked_at: new Date().toISOString() });
}

async function consumeOtp(otpId) {
  store.update('login_otps', otpId, { consumed_at: new Date().toISOString() });
}

module.exports = {
  invalidatePendingOtps,
  createOtp,
  getActiveOtp,
  getMostRecentOtp,
  incrementAttempt,
  lockOtp,
  consumeOtp,
};
