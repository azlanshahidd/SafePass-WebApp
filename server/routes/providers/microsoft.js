const express = require('express');
const fetch = require('node-fetch');
const msal = require('@azure/msal-node');
const { requireAuth } = require('../../middleware/requireAuth');
const providerConnections = require('../../models/providerConnections');
const securityLog = require('../../models/securityLog');
const oauthState = require('../../models/oauthState');
const { env } = require('../../config/env');

const router = express.Router();

// Files.ReadWrite (app-created/opened files) rather than Files.ReadWrite.All.
const SCOPES = ['Files.ReadWrite', 'User.Read', 'offline_access'];

// Built lazily (not at module load) so the server can start up fine before
// OneDrive is configured — MS_CLIENT_SECRET is only required once someone
// actually tries to connect Microsoft/OneDrive.
let _msalClient = null;
function getMsalClient() {
  if (!env.MS_CLIENT_ID || !env.MS_CLIENT_SECRET) {
    throw Object.assign(new Error('OneDrive is not configured on this server yet.'), { status: 501 });
  }
  if (!_msalClient) {
    _msalClient = new msal.ConfidentialClientApplication({
      auth: {
        clientId: env.MS_CLIENT_ID,
        authority: `https://login.microsoftonline.com/${env.MS_TENANT_ID}`,
        clientSecret: env.MS_CLIENT_SECRET,
      },
    });
  }
  return _msalClient;
}

router.get('/connect', requireAuth, async (req, res, next) => {
  try {
    const msalClient = getMsalClient();
    const state = oauthState.create(req.user.id);
    const url = await msalClient.getAuthCodeUrl({
      scopes: SCOPES,
      redirectUri: env.MS_REDIRECT_URI,
      state,
    });
    res.redirect(url);
  } catch (err) {
    next(err);
  }
});

router.get('/callback', async (req, res, next) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).send('Missing authorization code.');

    const userId = oauthState.verify(state);
    const msalClient = getMsalClient();

    const result = await msalClient.acquireTokenByCode({
      code,
      scopes: SCOPES,
      redirectUri: env.MS_REDIRECT_URI,
    });

    // msal-node manages its own token cache; we persist the serialized cache
    // (encrypted) as our "refresh token" equivalent so we can silently
    // reacquire access tokens later without storing them in plain form.
    const tokenCache = msalClient.getTokenCache().serialize();

    await providerConnections.upsertConnection({
      userId,
      provider: 'microsoft',
      refreshToken: tokenCache,
      accountLabel: result.account?.username,
      scope: SCOPES.join(' '),
    });

    await securityLog.record({ userId, userEmail: result.account?.username, eventType: 'provider_connected', detail: { provider: 'microsoft' } });

    res.redirect('/settings?connected=microsoft');
  } catch (err) {
    next(err);
  }
});

async function accessTokenFor(userId) {
  const serializedCache = await providerConnections.getDecryptedRefreshToken(userId, 'microsoft');
  if (!serializedCache) throw Object.assign(new Error('OneDrive is not connected.'), { status: 400 });
  const msalClient = getMsalClient();

  msalClient.getTokenCache().deserialize(serializedCache);
  const accounts = await msalClient.getTokenCache().getAllAccounts();
  if (!accounts.length) throw Object.assign(new Error('OneDrive session expired. Please reconnect.'), { status: 400 });

  const result = await msalClient.acquireTokenSilent({ account: accounts[0], scopes: SCOPES });
  return result.accessToken;
}

async function graph(userId, path, options = {}) {
  const token = await accessTokenFor(userId);
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  if (!res.ok) throw new Error(`Microsoft Graph error (${res.status}): ${await res.text()}`);
  return res;
}

async function listFiles(userId, { folderId, query } = {}) {
  const path = query
    ? `/me/drive/root/search(q='${encodeURIComponent(query)}')`
    : folderId
      ? `/me/drive/items/${folderId}/children`
      : '/me/drive/root/children';
  const res = await graph(userId, path);
  const data = await res.json();
  return (data.value || []).map((f) => ({
    id: f.id,
    name: f.name,
    isFolder: !!f.folder,
    size: f.size ?? null,
    modifiedAt: f.lastModifiedDateTime,
    thumbnailUrl: f.thumbnails?.[0]?.medium?.url || null,
    provider: 'microsoft',
  }));
}

async function downloadFile(userId, fileId, res) {
  const token = await accessTokenFor(userId);
  const metaRes = await graph(userId, `/me/drive/items/${fileId}`);
  const meta = await metaRes.json();
  const fileRes = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${fileId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  res.setHeader('Content-Disposition', `attachment; filename="${meta.name.replace(/"/g, '')}"`);
  res.setHeader('Content-Type', meta.file?.mimeType || 'application/octet-stream');
  fileRes.body.pipe(res); // streamed straight through — never written to disk
}

async function uploadFile(userId, { name, folderId }, readStream) {
  const token = await accessTokenFor(userId);
  const parent = folderId || 'root';
  // Simple upload (<4MB). For larger files a resumable upload session would
  // be used instead, following the same "never persist to platform disk" rule.
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/drive/items/${parent}:/${encodeURIComponent(name)}:/content`,
    { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: readStream }
  );
  if (!res.ok) throw new Error(`Upload failed (${res.status}): ${await res.text()}`);
  return res.json();
}

async function revoke(userId) {
  // Microsoft Graph has no per-app "revoke my own refresh token" endpoint for
  // confidential clients; the reliable path is deleting our local cache and
  // pointing the user to the account's app-permissions page (returned as
  // manualRevokeUrl below and shown to the user by the settings route).
  await providerConnections.remove(userId, 'microsoft');
}

module.exports = {
  router,
  listFiles,
  downloadFile,
  uploadFile,
  revoke,
  manualRevokeUrl: 'https://account.live.com/consent/Manage',
};
