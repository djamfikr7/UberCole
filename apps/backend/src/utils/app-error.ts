/**
 * UberCole AppError — Centralized Error Taxonomy
 * 
 * Spec §26 / wiki/ErrorHandling.md:
 * - Machine-readable code, HTTP statusCode, optional details, recoverable flag
 * - All service/route errors should extend this base class
 */

export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;
  readonly recoverable: boolean;

  constructor(opts: { code: string; message: string; statusCode: number; details?: Record<string, unknown>; recoverable?: boolean }) {
    super(opts.message);
    this.name = this.constructor.name;
    this.code = opts.code;
    this.statusCode = opts.statusCode;
    this.details = opts.details;
    this.recoverable = opts.recoverable ?? false;
  }

  toJSON() {
    return { error: { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) } };
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: Record<string, unknown>) {
    super({ code: 'VALIDATION_ERROR', message, statusCode: 400, details, recoverable: false });
  }
}

export class AuthError extends AppError {
  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super({ code, message, statusCode: 401, recoverable: false });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super({ code: 'FORBIDDEN', message, statusCode: 403, recoverable: false });
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource', code = 'NOT_FOUND') {
    super({ code, message: `${resource} not found`, statusCode: 404, recoverable: false });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', code = 'CONFLICT') {
    super({ code, message, statusCode: 409, recoverable: false });
  }
}

export class BusinessRuleError extends AppError {
  constructor(message: string, code = 'BUSINESS_RULE_VIOLATION') {
    super({ code, message, statusCode: 422, recoverable: false });
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super({ code: 'RATE_LIMITED', message, statusCode: 429, recoverable: true });
  }
}

export class UpstreamError extends AppError {
  constructor(service: string, statusCode = 502) {
    super({ code: 'UPSTREAM_UNAVAILABLE', message: `${service} is temporarily unavailable`, statusCode, recoverable: true });
  }
}

export class InternalError extends AppError {
  constructor(message = 'An unexpected error occurred') {
    super({ code: 'INTERNAL_ERROR', message, statusCode: 500, recoverable: true });
  }
}
