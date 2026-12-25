// Creates the local data file (data/vaultway.json) if it doesn't exist yet.
// Run with: npm run migrate
require('dotenv').config();
const store = require('./store');

try {
  store.initSchema();
  console.log('✔ Database file ready.');
} catch (err) {
  console.error('✘ Setup failed:', err.message);
  process.exitCode = 1;
}
