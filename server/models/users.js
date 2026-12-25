const store = require('../db/store');
const { v4: uuidv4 } = require('uuid');

async function createUser({ email, passwordHash }) {
  const now = new Date().toISOString();
  const user = {
    id: uuidv4(),
    email,
    password_hash: passwordHash,
    email_verified_at: null,
    created_at: now,
    updated_at: now,
  };
  store.insert('users', user);
  return { id: user.id, email: user.email, created_at: user.created_at };
}

async function findByEmail(email) {
  return store.findOne('users', (u) => u.email === email);
}

async function findById(id) {
  return store.get('users', id);
}

async function markEmailVerified(userId) {
  const now = new Date().toISOString();
  store.update('users', userId, { email_verified_at: now, updated_at: now });
}

async function updatePassword(userId, passwordHash) {
  store.update('users', userId, { password_hash: passwordHash, updated_at: new Date().toISOString() });
}

module.exports = { createUser, findByEmail, findById, markEmailVerified, updatePassword };
