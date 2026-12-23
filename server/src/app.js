'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { query } = require('./db');
const { AppError, notFound } = require('./lib/errors');
const security = require('./middleware/security');

const CLIENT_BUILD = path.resolve(__dirname, '../../client/dist');

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"],
        formAction: ["'self'"], frameAncestors: ["'none'"],
      },
    },
    // The app runs on http://localhost, where HSTS does not apply. Turn it on behind HTTPS.
    strictTransportSecurity: false,
    referrerPolicy: { policy: 'no-referrer' },
  }));

  const api = express.Router();
  api.use(security.requestContext, security.requestLog, security.limits.api, security.checkOrigin);
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/health', async (req, res) => {
    await query('SELECT 1');
    res.json({ status: 'ok' });
  });
  api.use(express.json({ limit: '100kb' }), cookieParser(), security.loadSession, security.checkCsrf);
  api.use('/auth', require('./routes/auth'));
  api.use('/applications', require('./routes/applications'));
  api.use('/cases', require('./routes/cases'));
  api.use('/audit', require('./routes/audit'));
  api.use(() => { throw notFound('There is nothing at this address.'); });
  app.use('/api', api);

  // After `npm run build`, Express also serves the React app from the same origin.
  if (fs.existsSync(CLIENT_BUILD)) {
    app.use(express.static(CLIENT_BUILD));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(CLIENT_BUILD, 'index.html')));
  }

  app.use(security.auditDenials);

  // Express identifies error handlers by their four arguments.
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
    }
    if (err.status >= 400 && err.status < 500) { // malformed JSON, body too large
      return res.status(err.status).json({ error: { code: 'invalid_request', message: 'We could not read that request.' } });
    }
    console.error(JSON.stringify({ level: 'error', msg: err.message, requestId: req.ctx?.requestId, stack: err.stack }));
    return res.status(500).json({ error: {
      code: 'server_error', message: 'Something went wrong on our side. Try again.', requestId: req.ctx?.requestId } });
  });

  return app;
}

module.exports = { createApp };
