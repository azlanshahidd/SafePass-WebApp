const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const path = require('path');

const { env } = require('./config/env');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const settingsRoutes = require('./routes/settings');
const filesRoutes = require('./routes/files');
const googleProvider = require('./routes/providers/google');
const microsoftProvider = require('./routes/providers/microsoft');
const dropboxProvider = require('./routes/providers/dropbox');
const pcloudProvider = require('./routes/providers/pcloud');

const app = express();

app.set('trust proxy', 1); // needed for correct req.ip behind a reverse proxy / load balancer

app.use(
  helmet({
    // Allow the homepage's Three.js hero (loaded from a CDN) and inline
    // event-free vanilla JS bundles; tighten further once CDN/script hashes
    // are finalized for your deployment.
    contentSecurityPolicy: false,
  })
);
app.use(express.json());
app.use(cookieParser());

// --- API routes -------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/providers/google', googleProvider.router);
app.use('/api/providers/microsoft', microsoftProvider.router);
app.use('/api/providers/dropbox', dropboxProvider.router);
app.use('/api/providers/pcloud', pcloudProvider.router);

// --- Static frontend (vanilla HTML/CSS/JS) ----------------------------------
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR));

const page = (name) => (req, res) => res.sendFile(path.join(PUBLIC_DIR, name));
app.get('/', page('index.html'));
app.get('/signup', page('signup.html'));
app.get('/signin', page('signin.html'));
app.get('/app', page('app.html'));
app.get('/settings', page('settings.html'));

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`Secure Multi-Cloud File Access Platform listening on ${env.APP_BASE_URL} (port ${env.PORT})`);
});
