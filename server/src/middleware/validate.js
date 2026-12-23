'use strict';

const { badRequest, notFound } = require('../lib/errors');
const { uuid } = require('../lib/schemas');

function parse(schema, value, message) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
  throw badRequest(message, fields);
}

/** Replaces req.body with the validated value, so handlers never see unexpected fields. */
const body = (schema) => (req, res, next) => {
  req.body = parse(schema, req.body, 'Check the highlighted answers and try again.');
  next();
};

const queryOf = (schema, req) => parse(schema, req.query, 'The filters are not valid.');

/** For router.param(): a malformed ID is treated the same as one that does not exist. */
const idParam = (req, res, next, value) => next(uuid.safeParse(value).success ? undefined : notFound());

module.exports = { body, queryOf, idParam };
