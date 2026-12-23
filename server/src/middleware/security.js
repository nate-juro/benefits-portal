'use strict';

const crypto = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const { forbidden, unauthorized } = require('../lib/errors');
const { safeEqual } = require('../lib/crypto');
const auth = require('../services/auth');
const audit = require('../services/audit');

const COOKIE = 'bp_session';
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function requestContext(req, res, next) {
  req.ctx = { requestId: crypto.randomUUID(), ip: req.ip, user: null };
  res.set('X-Request-Id', req.ctx.requestId);
  next();
}

/** One JSON line per API request. The path has no query string, and bodies are never logged. */
function requestLog(req, res, next) {
  if (config.env === 'test') return next();
  const start = process.hrtime.bigint();
  const path = req.originalUrl.split('?')[0];
  res.on('finish', () => console.log(JSON.stringify({
    level: 'info', at: new Date().toISOString(), requestId: req.ctx.requestId, method: req.method, path,
    status: res.statusCode, ms: Number((process.hrtime.bigint() - start) / 1_000_000n), userId: req.ctx.user?.id,
  })));
  next();
}

/** Blocks writes sent by another site, including sign-in, where no CSRF token exists yet. */
function checkOrigin(req, res, next) {
  if (SAFE_METHODS.includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin ? !config.allowedOrigins.includes(origin) : req.get('sec-fetch-site') === 'cross-site') {
    throw forbidden('This request came from an unexpected address.');
  }
  next();
}

async function loadSession(req, res, next) {
  const token = req.cookies[COOKIE];
  req.session = typeof token === 'string' && token ? await auth.findSession(token) : null;
  if (req.session) req.ctx.user = req.session.user;
  next();
}

function checkCsrf(req, res, next) {
  if (SAFE_METHODS.includes(req.method) || !req.session) return next();
  if (!safeEqual(req.get('x-csrf-token') ?? '', req.session.csrfToken)) {
    throw forbidden('Your session could not be confirmed. Reload the page and try again.');
  }
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.ctx.user) throw unauthorized();
  if (!roles.includes(req.ctx.user.role)) throw forbidden();
  next();
};

/** Error middleware: every refusal given to a signed-in person is written to the audit trail. */
async function auditDenials(err, req, res, next) {
  if (req.ctx?.user && (err.isDenial || err.status === 403)) {
    await audit.recordAlone(req.ctx, {
      action: 'access.denied', outcome: 'denied',
      entityType: err.entityId ? 'application' : null, entityId: err.entityId ?? null,
      details: { method: req.method, area: req.originalUrl.split(/[/?]/)[2] ?? '' },
    });
  }
  next(err);
}

const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/' });
// A session cookie: closing the browser drops it, and the server enforces the time limits.
const setSessionCookie = (res, token) => res.cookie(COOKIE, token, cookieOptions());
const clearSessionCookie = (res) => res.clearCookie(COOKIE, cookieOptions());

const limiter = (options) => rateLimit({
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => !config.rateLimits,
  message: { error: { code: 'too_many_requests', message: 'Too many tries. Wait a few minutes and try again.' } },
  ...options,
});

const limits = {
  api: limiter({ windowMs: 60_000, limit: 300 }),
  auth: limiter({ windowMs: 15 * 60_000, limit: 20, skipSuccessfulRequests: true }),
  ai: limiter({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.ctx.user.id }),
};

module.exports = {
  requestContext, requestLog, checkOrigin, loadSession, checkCsrf, requireRole, auditDenials,
  setSessionCookie, clearSessionCookie, limits,
};
