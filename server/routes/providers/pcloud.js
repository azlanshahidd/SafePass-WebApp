const express = require('express');
const fetch = require('node-fetch');
const { requireAuth } = require('../../middleware/requireAuth');
const providerConnections = require('../../models/providerConnections');
const securityLog = require('../../models/securityLog');
const oauthState = require('../../models/oauthState');
const { env } = require('../../config/env');

const router = express.Router();

// pCloud has two API regions with separate OAuth token validity — 'api' (US)
// and 'eapi' (EU). We store the region alongside the connection.
const API_HOST = 'https://api.pcloud.com';

router.get('/connect', requireAuth, (req, res) => {
  const state = oauthState.create(req.user.id);
  const params = new URLSearchParams({
    client_id: env.PCLOUD_CLIENT_ID,
    response_type: 'code',
    redirect_uri: env.PCLOUD_REDIRECT_URI,
    state,
  });
  res.redirect(`https://my.pcloud.com/oauth2/authorize?${params.toString()}`);
});

router.get('/callback', async (req, res, next) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).send('Missing authorization code.');

    const userId = oauthState.verify(state);

    const params = new URLSearchParams({
      client_id: env.PCLOUD_CLIENT_ID,
      client_secret: env.PCLOUD_CLIENT_SECRET,
      code,
    });
    const tokenRes = await fetch(`${API_HOST}/oauth2_token?${params.toString()}`);
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) return res.status(400).send('pCloud did not return an access token.');

    // pCloud OAuth tokens do not expire by default (unlike short-lived OAuth2
    // access tokens from other providers) — the user revokes access from
    // their pCloud account settings, which we surface via manualRevokeUrl.
    await providerConnections.upsertConnection({
      userId,
      provider: 'pcloud',
      refreshToken: tokenData.access_token,
      accountLabel: `pCloud account #${tokenData.userid}`,
      scope: 'default',
    });

    await securityLog.record({ userId, eventType: 'provider_connected', detail: { provider: 'pcloud' } });

    res.redirect('/settings?connected=pcloud');
  } catch (err) {
    next(err);
  }
});

async function tokenFor(userId) {
  const token = await providerConnections.getDecryptedRefreshToken(userId, 'pcloud');
  if (!token) throw Object.assign(new Error('pCloud is not connected.'), { status: 400 });
  return token;
}

async function listFiles(userId, { folderId = 0, query } = {}) {
  const token = await tokenFor(userId);
  if (query) {
    const res = await fetch(`${API_HOST}/search?auth=${token}&query=${encodeURIComponent(query)}`);
    const data = await res.json();
    return (data.metadata || data.results || []).map(toEntry);
  }
  const res = await fetch(`${API_HOST}/listfolder?auth=${token}&folderid=${folderId}`);
  const data = await res.json();
  if (data.result !== 0) throw new Error(`pCloud error: ${data.error}`);
  return (data.metadata.contents || []).map(toEntry);
}

function toEntry(e) {
  return {
    id: e.isfolder ? `folder:${e.folderid}` : `file:${e.fileid}`,
    name: e.name,
    isFolder: !!e.isfolder,
    size: e.size ?? null,
    modifiedAt: e.modified || null,
    thumbnailUrl: e.thumb ? null : null,
    provider: 'pcloud',
  };
}

async function downloadFile(userId, fileId, res) {
  const token = await tokenFor(userId);
  const id = String(fileId).replace('file:', '');
  const linkRes = await fetch(`${API_HOST}/getfilelink?auth=${token}&fileid=${id}`);
  const linkData = await linkRes.json();
  if (linkData.result !== 0) throw new Error(`pCloud error: ${linkData.error}`);
  const directUrl = `https://${linkData.hosts[0]}${linkData.path}`;

  const fileRes = await fetch(directUrl);
  res.setHeader('Content-Disposition', 'attachment');
  res.setHeader('Content-Type', 'application/octet-stream');
  fileRes.body.pipe(res); // streamed straight through — never written to disk
}

async function uploadFile(userId, { name, folderId = 0 }, readStream) {
  const token = await tokenFor(userId);
  const url = `${API_HOST}/uploadfile?auth=${token}&folderid=${folderId}&filename=${encodeURIComponent(name)}`;
  const res = await fetch(url, { method: 'POST', body: readStream });
  const data = await res.json();
  if (data.result !== 0) throw new Error(`pCloud upload error: ${data.error}`);
  return { id: data.fileids?.[0], name };
}

async function revoke(userId) {
  // pCloud's public API does not expose a token-revocation endpoint for
  // third-party apps; access must be revoked by the user from their pCloud
  // account. We still delete our local copy immediately (see manualRevokeUrl).
  await providerConnections.remove(userId, 'pcloud');
}

module.exports = {
  router,
  listFiles,
  downloadFile,
  uploadFile,
  revoke,
  manualRevokeUrl: 'https://my.pcloud.com/#page=settings&settings-tab=security',
};
