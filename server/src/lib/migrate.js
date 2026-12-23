'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');
const config = require('../config');

const MIGRATIONS = path.resolve(__dirname, '../../migrations');

async function adminClient(database) {
  const client = new Client({
    host: config.db.host, port: config.db.port, database,
    user: config.db.adminUser, password: config.db.adminPassword,
  });
  await client.connect();
  return client;
}

/** Creates the database and the limited app role if needed, then applies new migrations in order. */
async function migrate({ database = config.db.name, log = () => {} } = {}) {
  const server = await adminClient('postgres');
  try {
    const found = await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (!found.rowCount) {
      await server.query(`CREATE DATABASE ${server.escapeIdentifier(database)}`);
      log(`created database ${database}`);
    }
    const role = server.escapeIdentifier(config.db.appUser);
    const password = server.escapeLiteral(config.db.appPassword);
    const exists = await server.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [config.db.appUser]);
    // ALTER keeps the role's password in step with .env if it was regenerated.
    await server.query(`${exists.rowCount ? 'ALTER' : 'CREATE'} ROLE ${role}
      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${password}`);
  } finally {
    await server.end();
  }

  const db = await adminClient(database);
  try {
    await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const applied = new Set((await db.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = (await fs.readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files.filter((f) => !applied.has(f))) {
      const sql = (await fs.readFile(path.join(MIGRATIONS, file), 'utf8'))
        .replaceAll('{{APP_ROLE}}', db.escapeIdentifier(config.db.appUser));
      await db.query('BEGIN');
      try {
        await db.query(sql);
        await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await db.query('COMMIT');
      } catch (err) {
        await db.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
      log(`applied ${file}`);
    }
  } finally {
    await db.end();
  }
}

async function dropDatabase(database) {
  const server = await adminClient('postgres');
  try {
    await server.query(`DROP DATABASE IF EXISTS ${server.escapeIdentifier(database)} WITH (FORCE)`);
  } finally {
    await server.end();
  }
}

module.exports = { migrate, dropDatabase, adminClient };
