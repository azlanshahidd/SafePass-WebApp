const store = require('../db/store');
const { encryptSecret, decryptSecret } = require('../utils/crypto');
const { v4: uuidv4 } = require('uuid');

async function upsertConnection({ userId, provider, refreshToken, accountLabel, scope }) {
  const { ciphertext, iv, tag } = encryptSecret(refreshToken);
  const now = new Date().toISOString();
  const existing = store.findOne('provider_connections', (c) => c.user_id === userId && c.provider === provider);

  if (existing) {
    const updated = store.update('provider_connections', existing.id, {
      account_label: accountLabel,
      encrypted_refresh_token: ciphertext,
      encryption_iv: iv,
      encryption_tag: tag,
      scope,
      updated_at: now,
    });
    return summarize(updated);
  }

  const record = {
    id: uuidv4(),
    user_id: userId,
    provider,
    account_label: accountLabel,
    encrypted_refresh_token: ciphertext,
    encryption_iv: iv,
    encryption_tag: tag,
    scope,
    connected_at: now,
    updated_at: now,
  };
  store.insert('provider_connections', record);
  return summarize(record);
}

function summarize(rec) {
  return {
    id: rec.id,
    provider: rec.provider,
    account_label: rec.account_label,
    connected_at: rec.connected_at,
    updated_at: rec.updated_at,
  };
}

async function listForUser(userId) {
  const list = store
    .find('provider_connections', (c) => c.user_id === userId)
    .map((c) => ({ ...summarize(c), scope: c.scope }));
  list.sort((a, b) => a.connected_at.localeCompare(b.connected_at));
  return list;
}

/** Returns the decrypted refresh token for a given user+provider, or null. */
async function getDecryptedRefreshToken(userId, provider) {
  const rec = store.findOne('provider_connections', (c) => c.user_id === userId && c.provider === provider);
  if (!rec) return null;
  return decryptSecret({ ciphertext: rec.encrypted_refresh_token, iv: rec.encryption_iv, tag: rec.encryption_tag });
}

async function remove(userId, provider) {
  const rec = store.findOne('provider_connections', (c) => c.user_id === userId && c.provider === provider);
  if (rec) store.remove('provider_connections', rec.id);
}

module.exports = { upsertConnection, listForUser, getDecryptedRefreshToken, remove };
