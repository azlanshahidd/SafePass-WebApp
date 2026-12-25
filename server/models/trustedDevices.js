const store = require('../db/store');
const { env } = require('../config/env');
const { v4: uuidv4 } = require('uuid');

async function createTrustedDevice({ userId, deviceFingerprint, deviceLabel, ipAddress, trustTokenHash }) {
  const now = Date.now();
  const record = {
    id: uuidv4(),
    user_id: userId,
    device_fingerprint: deviceFingerprint,
    device_label: deviceLabel || null,
    ip_address: ipAddress || null,
    approx_location: null,
    trust_token_hash: trustTokenHash,
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + env.TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    revoked_at: null,
  };
  store.insert('trusted_devices', record);
  return record;
}

async function findActiveById(id) {
  const rec = store.get('trusted_devices', id);
  if (!rec || rec.revoked_at) return null;
  if (rec.expires_at <= new Date().toISOString()) return null;
  return rec;
}

async function listForUser(userId) {
  const list = store.find('trusted_devices', (d) => d.user_id === userId);
  list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Only return the fields Settings actually displays — never the token hash
  // or raw device fingerprint used internally for matching.
  return list.map((d) => ({
    id: d.id,
    device_label: d.device_label,
    ip_address: d.ip_address,
    approx_location: d.approx_location,
    created_at: d.created_at,
    expires_at: d.expires_at,
    revoked_at: d.revoked_at,
  }));
}

async function revoke(id, userId) {
  const rec = store.get('trusted_devices', id);
  if (rec && rec.user_id === userId) {
    store.update('trusted_devices', id, { revoked_at: new Date().toISOString() });
  }
}

async function revokeAll(userId) {
  const now = new Date().toISOString();
  store
    .find('trusted_devices', (d) => d.user_id === userId && !d.revoked_at)
    .forEach((d) => store.update('trusted_devices', d.id, { revoked_at: now }));
}

module.exports = { createTrustedDevice, findActiveById, listForUser, revoke, revokeAll };
