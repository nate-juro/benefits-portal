'use strict';

const path = require('node:path');

// Tests supply their own settings and must not read a developer's private .env keys.
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
}

const env = process.env;

function required(name) {
  const value = env[name];
  if (!value) throw new Error(`Missing ${name}. Run "npm run setup" to create a .env file.`);
  return value;
}

function key(name) {
  const value = required(name);
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error(`${name} must be 64 hex characters (32 bytes).`);
  return Buffer.from(value, 'hex');
}

const port = Number(env.PORT || 3000);

const config = {
  env: env.NODE_ENV || 'development',
  port,
  // Loopback only, so nothing else on the network can reach the app.
  host: env.HOST || '127.0.0.1',
  allowedOrigins: (env.APP_ORIGINS ||
    [port, 5173].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]).join(','))
    .split(',')
    .map((origin) => origin.trim()),
  cookieSecure: env.COOKIE_SECURE === 'true',
  rateLimits: env.RATE_LIMITS !== 'off',
  scryptCost: Number(env.SCRYPT_COST || 2 ** 17),

  session: {
    idleMinutes: Number(env.SESSION_IDLE_MINUTES || 15),
    maxHours: Number(env.SESSION_MAX_HOURS || 8),
  },
  lockout: { attempts: 5, minutes: 15 },

  db: {
    host: env.POSTGRES_HOST || 'localhost',
    port: Number(env.POSTGRES_PORT || 5432),
    name: env.POSTGRES_DB || 'benefits',
    get appUser() { return env.APP_DB_USER || 'benefits_app'; },
    get appPassword() { return required('APP_DB_PASSWORD'); },
    // Only the migrate/seed/reset scripts read these. The web process never needs them.
    get adminUser() { return env.POSTGRES_ADMIN_USER || 'postgres'; },
    get adminPassword() { return required('POSTGRES_ADMIN_PASSWORD'); },
  },

  get fieldEncryptionKey() { return key('FIELD_ENCRYPTION_KEY'); },
  get auditHmacKey() { return key('AUDIT_HMAC_KEY'); },
  get demoPassword() { return required('DEMO_PASSWORD'); },

  ai: {
    provider: env.AI_PROVIDER || 'mock',
    model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
    get apiKey() { return env.ANTHROPIC_API_KEY || ''; },
  },
};

if (!['mock', 'claude'].includes(config.ai.provider)) {
  throw new Error('AI_PROVIDER must be "mock" or "claude".');
}

module.exports = config;
