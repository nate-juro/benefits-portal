'use strict';

const config = require('./config');
const { pool } = require('./db');
const { createApp } = require('./app');

// Read the keys now, so a missing or malformed one stops startup instead of a later request.
void config.fieldEncryptionKey;
void config.auditHmacKey;
if (config.ai.provider === 'claude' && !config.ai.apiKey) {
  throw new Error('AI_PROVIDER is "claude" but ANTHROPIC_API_KEY is empty. Add a key to .env or use AI_PROVIDER=mock.');
}

const server = createApp().listen(config.port, config.host, (err) => {
  if (err) throw err;
  console.log(`API listening on http://localhost:${config.port} (AI provider: ${config.ai.provider})`);
});

function shutdown() {
  server.close(() => pool.end().then(() => process.exit(0)));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
