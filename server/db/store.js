// Zero-dependency, file-based data store. No native module, no database
// server, no build tools required — just a plain JSON file that lives
// inside this project's own data/ folder. Fine for an account system at
// this scale (not meant for huge concurrent write volume).
const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');

const DB_FILE = env.DB_PATH;

const COLLECTIONS = [
  'users',
  'email_verification_tokens',
  'password_reset_tokens',
  'login_otps',
  'trusted_devices',
  'provider_connections',
  'security_events',
  'oauth_states',
];

function emptyData() {
  const data = {};
  COLLECTIONS.forEach((c) => { data[c] = {}; });
  return data;
}

function ensureDir() {
  const dir = path.dirname(DB_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function load() {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) return emptyData();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw.trim()) return emptyData();
    const parsed = JSON.parse(raw);
    // Backfill any collection that didn't exist in an older version of the file.
    COLLECTIONS.forEach((c) => { if (!parsed[c]) parsed[c] = {}; });
    return parsed;
  } catch (err) {
    console.error('Could not read the database file — starting a fresh one. Original error:', err.message);
    return emptyData();
  }
}

let cache = load();

function persist() {
  ensureDir();
  // Synchronous write is intentional: keeps every request's data change
  // durable before the HTTP response is sent, with no extra async plumbing.
  fs.writeFileSync(DB_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

/** Creates the data file (with all collections) if it doesn't exist yet. */
function initSchema() {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) {
    cache = emptyData();
    persist();
  } else {
    // Re-load so any newly-added collections get backfilled into an
    // existing file (e.g. after an app update).
    cache = load();
    persist();
  }
}

function insert(collection, record) {
  cache[collection][record.id] = record;
  persist();
  return record;
}

function update(collection, id, patch) {
  if (!cache[collection][id]) return null;
  cache[collection][id] = { ...cache[collection][id], ...patch };
  persist();
  return cache[collection][id];
}

function remove(collection, id) {
  const existed = !!cache[collection][id];
  delete cache[collection][id];
  if (existed) persist();
  return existed;
}

function get(collection, id) {
  return cache[collection][id] || null;
}

function all(collection) {
  return Object.values(cache[collection]);
}

function find(collection, predicate) {
  return Object.values(cache[collection]).filter(predicate);
}

function findOne(collection, predicate) {
  return Object.values(cache[collection]).find(predicate) || null;
}

module.exports = { insert, update, remove, get, all, find, findOne, initSchema, COLLECTIONS };
