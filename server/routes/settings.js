const express = require('express');
const { requireAuth } = require('../middleware/requireAuth');
const trustedDevices = require('../models/trustedDevices');
const providerConnections = require('../models/providerConnections');
const securityLog = require('../models/securityLog');
const { getProviderClient } = require('../services/providerRegistry');
const { TRUSTED_DEVICE_COOKIE } = require('../utils/tokens');

const router = express.Router();
router.use(requireAuth);

// --- Trusted devices ---------------------------------------------------

router.get('/trusted-devices', async (req, res, next) => {
  try {
    const devices = await trustedDevices.listForUser(req.user.id);
    res.json({ devices });
  } catch (err) {
    next(err);
  }
});

router.delete('/trusted-devices/:id', async (req, res, next) => {
  try {
    await trustedDevices.revoke(req.params.id, req.user.id);
    res.json({ message: 'Device access revoked.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/trusted-devices', async (req, res, next) => {
  try {
    await trustedDevices.revokeAll(req.user.id);
    res.clearCookie(TRUSTED_DEVICE_COOKIE, { path: '/' });
    res.json({ message: 'All trusted devices revoked.' });
  } catch (err) {
    next(err);
  }
});

// --- Security log --------------------------------------------------------

router.get('/security-log', async (req, res, next) => {
  try {
    const events = await securityLog.listForUser(req.user.id);
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

// --- Provider connections --------------------------------------------------

router.get('/providers', async (req, res, next) => {
  try {
    const connections = await providerConnections.listForUser(req.user.id);
    res.json({ connections });
  } catch (err) {
    next(err);
  }
});

router.delete('/providers/:provider', async (req, res, next) => {
  try {
    const provider = req.params.provider;
    const client = getProviderClient(provider);
    if (!client) return res.status(400).json({ error: 'Unknown storage provider.' });

    // Best-effort revoke on the provider's side, then always remove locally.
    try {
      await client.revoke(req.user.id);
    } catch (err) {
      console.warn(`Provider-side revoke failed for ${provider}:`, err.message);
    }
    await providerConnections.remove(req.user.id, provider);

    await securityLog.record({
      userId: req.user.id,
      userEmail: req.user.email,
      eventType: 'provider_disconnected',
      detail: { provider },
      ipAddress: req.ip,
    });

    res.json({ message: `${provider} disconnected.`, revokeUrl: client.manualRevokeUrl });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
