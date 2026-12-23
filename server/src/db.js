'use strict';

const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.name,
  user: config.db.appUser,
  password: config.db.appPassword,
  max: 10,
});

pool.on('error', (err) => {
  console.error(JSON.stringify({ level: 'error', msg: 'idle database client error', error: err.message }));
});

/** Run `work(client)` in a transaction. Rolls back if it throws. */
async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, transaction, query: (text, params) => pool.query(text, params) };
