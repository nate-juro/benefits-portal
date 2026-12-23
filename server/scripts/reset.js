'use strict';

const config = require('../src/config');
const { migrate, dropDatabase } = require('../src/lib/migrate');

if (!process.argv.includes('--yes')) {
  console.error(`This permanently deletes the "${config.db.name}" database and starts over with demo data.`);
  console.error('To continue, run: npm run db:reset -- --yes');
  process.exit(1);
}

(async () => {
  await dropDatabase(config.db.name);
  await migrate({ log: console.log });
  await require('./seed').seed();
  await require('../src/db').pool.end();
})().catch((err) => { console.error(err.message); process.exitCode = 1; });
