'use strict';

const path = require('node:path');

// Take only the database login from .env. Keys below are fixed, public and for tests only.
const local = {};
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), processEnv: local, quiet: true });
for (const name of ['POSTGRES_HOST', 'POSTGRES_PORT', 'POSTGRES_ADMIN_USER', 'POSTGRES_ADMIN_PASSWORD',
  'APP_DB_USER', 'APP_DB_PASSWORD']) {
  if (process.env[name] === undefined && local[name]) process.env[name] = local[name];
}
process.env.APP_DB_PASSWORD ??= 'unit-tests-do-not-connect';

Object.assign(process.env, {
  NODE_ENV: 'test',
  POSTGRES_DB: 'benefits_test',
  FIELD_ENCRYPTION_KEY: '11'.repeat(32),
  AUDIT_HMAC_KEY: '22'.repeat(32),
  AI_PROVIDER: 'mock',
  RATE_LIMITS: 'off',
  SCRYPT_COST: '1024', // fast on purpose; the real default is far higher
});
