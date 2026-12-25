const express = require('express');
const fetch = require('node-fetch');
const { Dropbox } = require('dropbox');
const { requireAuth } = require('../../middleware/requireAuth');
const providerConnections = require('../../models/providerConnections');
const securityLog = require('../../models/securityLog');
const oauthState = require('../../models/oauthState');
const { env } = require('../../config/env');

const router = express.Router();

// account_info.read + files.content read/write scoped to app folder access
// where possible, avoiding full-account "files.content.read/write" on the
// user's entire Dropbox when an app-folder app key is used.
const SCOPES = 'account_info.read files.content.write files.content.read files.metadata.read';

router.get('/connect', requireAuth, (req, res) => {
  const state = oauthState.create(req.user.id);
  const params = new URLSearchParams({
    client_id: env.DROPBOX_CLIENT_ID,
    redirect_uri: env.DROPBOX_REDIRECT_URI,
    response_type: 'code',
    token_access_type: 'offline',
    scope: SCOPES,
    state,
  });
  res.redirect(`https://www.dropbox.com/oauth2/authorize?${params.toString()}`);
});

router.get('/callback', async (req, res, next) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).send('Missing authorization code.');

    const userId = oauthState.verify(state);

    const tokenRes = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: env.DROPBOX_CLIENT_ID,
        client_secret: env.DROPBOX_CLIENT_SECRET,
        redirect_uri: env.DROPBOX_REDIRECT_URI,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.refresh_token) return res.status(400).send('Dropbox did not return a refresh token.');

    const dbx = new Dropbox({ accessToken: tokenData.access_token, fetch });
    const account = await dbx.usersGetCurrentAccount();

    await providerConnections.upsertConnection({
      userId,
      provider: 'dropbox',
      refreshToken: tokenData.refresh_token,
      accountLabel: account.result.email,
      scope: SCOPES,
    });

    await securityLog.record({ userId, userEmail: account.result.email, eventType: 'provider_connected', detail: { provider: 'dropbox' } });

    res.redirect('/settings?connected=dropbox');
  } catch (err) {
    next(err);
  }
});

async function clientFor(userId) {
  const refreshToken = await providerConnections.getDecryptedRefreshToken(userId, 'dropbox');
  if (!refreshToken) throw Object.assign(new Error('Dropbox is not connected.'), { status: 400 });
  return new Dropbox({
    clientId: env.DROPBOX_CLIENT_ID,
    clientSecret: env.DROPBOX_CLIENT_SECRET,
    refreshToken,
    fetch,
  });
}

async function listFiles(userId, { folderId = '', query } = {}) {
  const dbx = await clientFor(userId);
  if (query) {
    const { result } = await dbx.filesSearchV2({ query });
    return result.matches
      .filter((m) => m.metadata['.tag'] === 'metadata')
      .map((m) => toEntry(m.metadata.metadata));
  }
  const { result } = await dbx.filesListFolder({ path: folderId });
  return result.entries.map(toEntry);
}

function toEntry(e) {
  return {
    id: e.id || e.path_lower,
    name: e.name,
    isFolder: e['.tag'] === 'folder',
    size: e.size ?? null,
    modifiedAt: e.server_modified || null,
    thumbnailUrl: null,
    provider: 'dropbox',
  };
}

async function downloadFile(userId, filePath, res) {
  const dbx = await clientFor(userId);
  const { result } = await dbx.filesDownload({ path: filePath });
  res.setHeader('Content-Disposition', `attachment; filename="${result.name.replace(/"/g, '')}"`);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.send(result.fileBinary); // dropbox SDK buffers this response; no disk persistence on our side
}

async function uploadFile(userId, { name, folderId = '' }, buffer) {
  const dbx = await clientFor(userId);
  const path = `${folderId}/${name}`.replace(/\/+/g, '/');
  const { result } = await dbx.filesUpload({ path, contents: buffer, mode: { '.tag': 'add' }, autorename: true });
  return { id: result.id, name: result.name };
}

async function revoke(userId) {
  const dbx = await clientFor(userId);
  await dbx.authTokenRevoke();
}

module.exports = {
  router,
  listFiles,
  downloadFile,
  uploadFile,
  revoke,
  manualRevokeUrl: 'https://www.dropbox.com/account/connected_apps',
};
