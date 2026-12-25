const google = require('../routes/providers/google');
const microsoft = require('../routes/providers/microsoft');
const dropbox = require('../routes/providers/dropbox');
const pcloud = require('../routes/providers/pcloud');

const REGISTRY = { google, microsoft, dropbox, pcloud };

function getProviderClient(provider) {
  return REGISTRY[provider] || null;
}

const SUPPORTED_PROVIDERS = Object.keys(REGISTRY);

module.exports = { getProviderClient, SUPPORTED_PROVIDERS, REGISTRY };
