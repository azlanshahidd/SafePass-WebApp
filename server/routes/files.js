const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middleware/requireAuth');
const providerConnections = require('../models/providerConnections');
const { getProviderClient, SUPPORTED_PROVIDERS } = require('../services/providerRegistry');

const router = express.Router();
router.use(requireAuth);

// Buffer uploads in memory only long enough to hand the stream to the
// provider's API — nothing is written to the platform's own disk, and
// nothing is retained after the request completes.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024 } });

// GET /api/files?provider=google&folderId=...&query=...
// Omitting `provider` fans the request out across every connected provider
// for the unified view described in the spec.
router.get('/', async (req, res, next) => {
  try {
    const { provider, folderId, query } = req.query;

    if (provider) {
      const client = getProviderClient(provider);
      if (!client) return res.status(400).json({ error: 'Unknown storage provider.' });

      // Verify the user has actually connected this provider
      const connections = await providerConnections.listForUser(req.user.id);
      const isConnected = connections.some((c) => c.provider === provider);
      if (!isConnected) {
        return res.json({ files: [], connectedProviders: connections.map((c) => c.provider), notConnected: true });
      }

      const files = await client.listFiles(req.user.id, { folderId, query });
      return res.json({ files, connectedProviders: connections.map((c) => c.provider) });
    }

    const connections = await providerConnections.listForUser(req.user.id);
    const results = await Promise.all(
      connections.map(async (c) => {
        try {
          const client = getProviderClient(c.provider);
          const files = await client.listFiles(req.user.id, { query });
          return files;
        } catch (err) {
          console.error(`List failed for ${c.provider}:`, err.message);
          return [];
        }
      })
    );

    res.json({ files: results.flat(), connectedProviders: connections.map((c) => c.provider) });
  } catch (err) {
    next(err);
  }
});

// GET /api/files/download?provider=google&fileId=...
router.get('/download', async (req, res, next) => {
  try {
    const { provider, fileId } = req.query;
    const client = getProviderClient(provider);
    if (!client) return res.status(400).json({ error: 'Unknown storage provider.' });
    if (!fileId) return res.status(400).json({ error: 'Missing fileId.' });

    await client.downloadFile(req.user.id, fileId, res);
  } catch (err) {
    next(err);
  }
});

// POST /api/files/upload  (multipart/form-data: file, provider, folderId?)
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    const { provider, folderId } = req.body;
    const client = getProviderClient(provider);
    if (!client) return res.status(400).json({ error: 'Unknown storage provider.' });
    if (!req.file) return res.status(400).json({ error: 'No file provided.' });

    const { Readable } = require('stream');
    const stream = Readable.from(req.file.buffer);

    const result = await client.uploadFile(
      req.user.id,
      { name: req.file.originalname, mimeType: req.file.mimetype, folderId },
      // Dropbox's SDK wants a raw buffer rather than a stream; other adapters
      // accept a readable stream — this keeps each adapter's own API idiomatic.
      provider === 'dropbox' ? req.file.buffer : stream
    );

    res.status(201).json({ file: result });
  } catch (err) {
    next(err);
  }
});

router.get('/providers/supported', (req, res) => {
  res.json({ providers: SUPPORTED_PROVIDERS });
});

module.exports = router;
