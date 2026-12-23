'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const config = require('../config');

const scrypt = promisify(crypto.scrypt);

// ---------- Field encryption (AES-256-GCM) ----------
// Stored as v1:<iv>:<tag>:<ciphertext>. `context` ("<application id>:<field>") is authenticated
// but not stored, so ciphertext copied to another row or column will not decrypt.

function encryptField(plaintext, context) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.fieldEncryptionKey, iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data]
    .map((part) => (Buffer.isBuffer(part) ? part.toString('base64') : part))
    .join(':');
}

function decryptField(stored, context) {
  if (stored === null || stored === undefined) return null;
  const [version, iv, tag, data] = stored.split(':');
  if (version !== 'v1') throw new Error('Unknown encryption version');
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.fieldEncryptionKey,
    Buffer.from(iv, 'base64'), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

function maskSsn(ssn) {
  return ssn ? `***-**-${ssn.slice(-4)}` : null;
}

// ---------- Passwords (scrypt, parameters stored with the hash) ----------

const SCRYPT = { r: 8, p: 1, keyLength: 32 };

async function derive(password, salt, N) {
  // Normalize so the same characters typed on different keyboards match.
  return scrypt(password.normalize('NFKC'), salt, SCRYPT.keyLength, {
    N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 256 * N * SCRYPT.r,
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await derive(password, salt, config.scryptCost);
  return `scrypt$${config.scryptCost}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [, cost, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), Number(cost));
  return crypto.timingSafeEqual(actual, expected);
}

// ---------- Tokens ----------

const randomToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function safeEqual(a, b) {
  return crypto.timingSafeEqual(Buffer.from(sha256(String(a))), Buffer.from(sha256(String(b))));
}

module.exports = {
  encryptField, decryptField, maskSsn, hashPassword, verifyPassword, randomToken, sha256, safeEqual,
};
