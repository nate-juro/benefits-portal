'use strict';

require('./env');
const config = require('../src/config');
const { migrate, dropDatabase } = require('../src/lib/migrate');

module.exports = async () => {
  if (!config.db.name.endsWith('_test')) throw new Error('Refusing to reset a database that is not a test database.');
  await dropDatabase(config.db.name);
  await migrate();
};
