'use strict';

/** An error that is safe to show to the caller. Anything else becomes a generic 500. */
class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  /** Marks this as an access-control refusal for a specific record, so it reaches the audit trail. */
  denied(entityId) {
    this.isDenial = true;
    this.entityId = entityId;
    return this;
  }
}

module.exports = {
  AppError,
  badRequest: (message, fields) => new AppError(400, 'invalid_request', message, fields),
  unauthorized: (message = 'Sign in to continue.') => new AppError(401, 'unauthorized', message),
  forbidden: (message = 'You do not have access to do that.') => new AppError(403, 'forbidden', message),
  notFound: (message = 'We could not find that record.') => new AppError(404, 'not_found', message),
  conflict: (message) => new AppError(409, 'conflict', message),
};
