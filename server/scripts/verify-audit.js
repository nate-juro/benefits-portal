'use strict';

const { pool } = require('../src/db');
const audit = require('../src/services/audit');

audit.verify()
  .then((result) => {
    console.log(result.valid
      ? `Audit trail is intact. Checked ${result.checked} entries.`
      : `Audit trail was changed. The first bad entry is id ${result.brokenAtId}.`);
    process.exitCode = result.valid ? 0 : 1;
  })
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => pool.end());
