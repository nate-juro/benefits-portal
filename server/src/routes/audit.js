'use strict';

const { Router } = require('express');
const schemas = require('../lib/schemas');
const { queryOf } = require('../middleware/validate');
const { requireRole } = require('../middleware/security');
const audit = require('../services/audit');

const router = Router();
router.use(requireRole('caseworker'));

router.get('/', async (req, res) => res.json(await audit.list(queryOf(schemas.auditQuery, req))));

router.get('/verify', async (req, res) => {
  const result = await audit.verify();
  await audit.recordAlone(req.ctx, {
    action: 'audit.verify', outcome: result.valid ? 'success' : 'failure', details: { checked: result.checked } });
  res.json(result);
});

module.exports = router;
