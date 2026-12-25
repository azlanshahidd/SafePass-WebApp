const { SESSION_COOKIE, verifySession, signSession, cookieBaseOptions } = require('../utils/tokens');
const { env } = require('../config/env');
const users = require('../models/users');

/**
 * Requires a valid, non-expired session cookie. Also silently refreshes the
 * idle-timeout window on each authenticated request (rolling session).
 */
async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  const payload = token ? verifySession(token) : null;

  if (!payload) {
    return res.status(401).json({ error: 'Not signed in. Please sign in again.' });
  }

  const user = await users.findById(payload.sub);
  if (!user) {
    return res.status(401).json({ error: 'Account not found. Please sign in again.' });
  }

  req.user = user;

  // Roll the session forward so active use doesn't get logged out mid-task.
  res.cookie(SESSION_COOKIE, signSession(user.id), {
    ...cookieBaseOptions,
    maxAge: env.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000,
  });

  next();
}

module.exports = { requireAuth };
