/**
 * Short-lived, single-use OAuth state tokens.
 *
 * Flow:
 *   1. create(userId)  → returns a random `state` string
 *   2. Pass `state` to the provider's authorization URL
 *   3. On callback: verify(state) → returns userId, consumes the token
 *
 * Tokens expire after 10 minutes and are deleted immediately on first use,
 * so a replayed or guessed state value is rejected.
 */

const crypto = require('crypto');
const store  = require('../db/store');
const { v4: uuidv4 } = require('uuid');

const TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Generate a cryptographically random state token tied to `userId`.
 * Returns the raw state string to embed in the authorization URL.
 */
function create(userId) {
  // 32 bytes → 64 hex chars — unpredictable to any outside party
  const state = crypto.randomBytes(32).toString('hex');
  const record = {
    id: uuidv4(),
    state,
    user_id: userId,
    expires_at: new Date(Date.now() + TTL_MS).toISOString(),
    used: false,
    created_at: new Date().toISOString(),
  };
  store.insert('oauth_states', record);
  return state;
}

/**
 * Verify a state value received in a callback.
 * - Returns the userId it was created for on success.
 * - Throws an error (with status 400) on any failure:
 *     unknown state, expired, or already used.
 * - Immediately marks the record as used so it cannot be replayed.
 */
function verify(state) {
  if (!state) throw Object.assign(new Error('Missing OAuth state parameter.'), { status: 400 });

  const record = store.findOne('oauth_states', (r) => r.state === state);

  if (!record) {
    throw Object.assign(new Error('Invalid OAuth state — possible CSRF attempt.'), { status: 400 });
  }

  if (record.used) {
    throw Object.assign(new Error('OAuth state already used — possible replay attack.'), { status: 400 });
  }

  if (new Date(record.expires_at) < new Date()) {
    store.remove('oauth_states', record.id);
    throw Object.assign(new Error('OAuth state expired. Please try connecting again.'), { status: 400 });
  }

  // Consume immediately — single use
  store.update('oauth_states', record.id, { used: true });

  return record.user_id;
}

/**
 * Purge all expired state records (call from a periodic cleanup if desired).
 */
function purgeExpired() {
  const now = new Date().toISOString();
  const expired = store.find('oauth_states', (r) => r.expires_at < now || r.used);
  expired.forEach((r) => store.remove('oauth_states', r.id));
}

module.exports = { create, verify, purgeExpired };
