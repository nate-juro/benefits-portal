'use strict';

const { Router } = require('express');
const schemas = require('../lib/schemas');
const { body, idParam, queryOf } = require('../middleware/validate');
const { limits, requireRole } = require('../middleware/security');
const applications = require('../services/applications');
const audit = require('../services/audit');
const ai = require('../services/ai');

const router = Router();
router.use(requireRole('caseworker'));
router.param('id', idParam);
router.param('summaryId', idParam);

router.get('/', async (req, res) =>
  res.json(await applications.listCases(req.ctx, queryOf(schemas.caseQuery, req))));

router.get('/stats', async (req, res) => res.json(await applications.caseStats(req.ctx)));

router.get('/:id', async (req, res) => res.json(await applications.getCase(req.ctx, req.params.id)));

router.post('/:id/claim', async (req, res) => res.json(await applications.claim(req.ctx, req.params.id)));

router.post('/:id/release', async (req, res) => res.json(await applications.release(req.ctx, req.params.id)));

router.post('/:id/status', body(schemas.changeStatus), async (req, res) =>
  res.json(await applications.changeStatus(req.ctx, req.params.id, req.body)));

router.post('/:id/notes', body(schemas.addNote), async (req, res) =>
  res.status(201).json(await applications.addNote(req.ctx, req.params.id, req.body)));

router.post('/:id/reveal-ssn', body(schemas.revealSsn), async (req, res) =>
  res.json(await applications.revealSsn(req.ctx, req.params.id, req.body)));

router.get('/:id/audit', async (req, res) =>
  res.json(await audit.list({ ...queryOf(schemas.auditQuery, req), entityId: req.params.id })));

router.get('/:id/summaries', async (req, res) => res.json({ items: await ai.list(req.params.id) }));

router.post('/:id/summaries', limits.ai, async (req, res) =>
  res.status(201).json({ items: await ai.generate(req.ctx, req.params.id) }));

router.post('/:id/summaries/:summaryId/review', body(schemas.reviewSummary), async (req, res) =>
  res.json({ items: await ai.review(req.ctx, req.params.id, req.params.summaryId, req.body) }));

module.exports = router;
