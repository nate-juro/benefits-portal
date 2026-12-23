'use strict';

const { migrate } = require('../src/lib/migrate');

migrate({ log: console.log })
  .then(() => console.log('Database is up to date.'))
  .catch((err) => {
    console.error(`Migration failed: ${err.message || err.code}`);
    if (err.code === 'ECONNREFUSED') console.error('Is PostgreSQL running? Check POSTGRES_HOST and POSTGRES_PORT in .env.');
    if (err.code === '28P01') console.error('Set POSTGRES_ADMIN_PASSWORD in .env to your own PostgreSQL password.');
    process.exitCode = 1;
  });
