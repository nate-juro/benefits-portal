'use strict';

const { Router } = require('express');
const schemas = require('../lib/schemas');
const { body, idParam } = require('../middleware/validate');
const { requireRole } = require('../middleware/security');
const applications = require('../services/applications');

const router = Router();
router.use(requireRole('applicant'));
router.param('id', idParam);

router.get('/', async (req, res) => res.json({ items: await applications.listOwn(req.ctx) }));

router.post('/', body(schemas.createApplication), async (req, res) => {
  const created = await applications.create(req.ctx, req.body);
  res.status(201).location(`/api/applications/${created.id}`).json(created);
});

router.get('/:id', async (req, res) => res.json(await applications.getOwn(req.ctx, req.params.id)));

router.put('/:id', body(schemas.saveApplication), async (req, res) =>
  res.json(await applications.save(req.ctx, req.params.id, req.body)));

router.post('/:id/submit', async (req, res) => res.json(await applications.submit(req.ctx, req.params.id)));

router.post('/:id/withdraw', async (req, res) => res.json(await applications.withdraw(req.ctx, req.params.id)));

module.exports = router;
