'use strict';

/** Creates a private .env file with fresh random keys. Never overwrites an existing one. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, '.env');

if (fs.existsSync(target)) {
  console.log('.env already exists, so nothing was changed.');
  process.exit(0);
}

const hex = () => crypto.randomBytes(32).toString('hex');
const password = () => crypto.randomBytes(18).toString('base64url');
const generated = {
  POSTGRES_ADMIN_PASSWORD: password(),
  APP_DB_PASSWORD: password(),
  FIELD_ENCRYPTION_KEY: hex(),
  AUDIT_HMAC_KEY: hex(),
  DEMO_PASSWORD: password(),
};

let text = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
for (const [name, value] of Object.entries(generated)) {
  text = text.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=${value}`);
}
fs.writeFileSync(target, text, { mode: 0o600 });

console.log('Created .env with new random keys. Git ignores this file. Do not share it.');
console.log('Your sign-in password for every demo account is DEMO_PASSWORD in that file.');
console.log('Not using Docker? Set POSTGRES_ADMIN_PASSWORD in .env to your own PostgreSQL password.');
