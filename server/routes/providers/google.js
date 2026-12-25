const express = require('express');
const { google } = require('googleapis');
const { requireAuth } = require('../../middleware/requireAuth');
const providerConnections = require('../../models/providerConnections');
const securityLog = require('../../models/securityLog');
const oauthState = require('../../models/oauthState');
const { env } = require('../../config/env');

const router = express.Router();

// Read all files in the user's Drive, plus upload/manage them.
// drive.readonly → list/download existing files; drive → full access including upload.
const SCOPES = ['https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/userinfo.email'];

function oauthClient() {
  return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);
}

// GET /api/providers/google/connect — redirect user to Google's own consent screen
router.get('/connect', requireAuth, (req, res) => {
  const client = oauthClient();
  const state = oauthState.create(req.user.id); // random 32-byte token tied to this user
  const url = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
  });
  res.redirect(url);
});

// GET /api/providers/google/callback
router.get('/callback', async (req, res, next) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).send('Missing authorization code.');

    // Verify state and resolve back to the user — throws 400 on any mismatch
    const userId = oauthState.verify(state);

    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      // Happens if the user previously connected without revoking — Google
      // only issues a refresh token on first consent (or with prompt=consent, which we set).
      return res.status(400).send('Google did not return a refresh token. Please disconnect and reconnect.');
    }

    client.setCredentials(tokens);
    const oauth2 = google.oauth2({ auth: client, version: 'v2' });
    const { data: profile } = await oauth2.userinfo.get();

    await providerConnections.upsertConnection({
      userId,
      provider: 'google',
      refreshToken: tokens.refresh_token,
      accountLabel: profile.email,
      scope: SCOPES.join(' '),
    });

    await securityLog.record({ userId, userEmail: profile.email, eventType: 'provider_connected', detail: { provider: 'google' } });

    res.redirect('/settings?connected=google');
  } catch (err) {
    next(err);
  }
});

// --- Adapter used by the unified files service -----------------------------

async function driveClientFor(userId) {
  const refreshToken = await providerConnections.getDecryptedRefreshToken(userId, 'google');
  if (!refreshToken) throw Object.assign(new Error('Google Drive is not connected.'), { status: 400 });
  const client = oauthClient();
  client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: 'v3', auth: client });
}

async function listFiles(userId, { folderId = 'root', query } = {}) {
  const drive = await driveClientFor(userId);
  const q = query
    ? `name contains '${query.replace(/'/g, "\\'")}' and trashed = false`
    : `'${folderId}' in parents and trashed = false`;
  const { data } = await drive.files.list({
    q,
    fields: 'files(id, name, mimeType, size, modifiedTime, thumbnailLink, iconLink)',
    pageSize: 100,
  });
  return data.files.map((f) => ({
    id: f.id,
    name: f.name,
    isFolder: f.mimeType === 'application/vnd.google-apps.folder',
    size: f.size ? parseInt(f.size, 10) : null,
    modifiedAt: f.modifiedTime,
    thumbnailUrl: f.thumbnailLink || f.iconLink || null,
    provider: 'google',
  }));
}

async function downloadFile(userId, fileId, res) {
  const drive = await driveClientFor(userId);
  const { data: meta } = await drive.files.get({ fileId, fields: 'name, mimeType' });
  const stream = await drive.files.get({ fileId, alt: 'media' }, { responseType: 'stream' });
  res.setHeader('Content-Disposition', `attachment; filename="${meta.name.replace(/"/g, '')}"`);
  res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
  stream.data.pipe(res); // streamed straight through — never written to disk
}

async function uploadFile(userId, { name, mimeType, folderId = 'root' }, readStream) {
  const drive = await driveClientFor(userId);
  const { data } = await drive.files.create({
    requestBody: { name, parents: [folderId] },
    media: { mimeType, body: readStream }, // streamed straight through — never written to disk
    fields: 'id, name',
  });
  return data;
}

async function revoke(userId) {
  const refreshToken = await providerConnections.getDecryptedRefreshToken(userId, 'google');
  if (!refreshToken) return;
  const client = oauthClient();
  await client.revokeToken(refreshToken);
}

module.exports = {
  router,
  listFiles,
  downloadFile,
  uploadFile,
  revoke,
  manualRevokeUrl: 'https://myaccount.google.com/permissions',
};
