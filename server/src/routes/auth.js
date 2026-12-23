'use strict';

const { Router } = require('express');
const config = require('../config');
const schemas = require('../lib/schemas');
const { unauthorized } = require('../lib/errors');
const { body } = require('../middleware/validate');
const { limits, setSessionCookie, clearSessionCookie } = require('../middleware/security');
const auth = require('../services/auth');

const router = Router();

const payload = ({ user, csrfToken }) => ({ user, csrfToken, idleMinutes: config.session.idleMinutes });

router.post('/register', limits.auth, body(schemas.register), async (req, res) => {
  const result = await auth.register(req.ctx, req.body);
  setSessionCookie(res, result.token);
  res.status(201).json(payload(result));
});

router.post('/login', limits.auth, body(schemas.login), async (req, res) => {
  const result = await auth.login(req.ctx, req.body);
  setSessionCookie(res, result.token);
  res.json(payload(result));
});

router.post('/logout', async (req, res) => {
  if (req.session) await auth.logout(req.ctx, req.session.tokenHash);
  clearSessionCookie(res);
  res.status(204).end();
});

// Also used by the "Stay signed in" button, because any request resets the idle timer.
router.get('/me', (req, res) => {
  if (!req.session) throw unauthorized();
  res.json(payload(req.session));
});

module.exports = router;
