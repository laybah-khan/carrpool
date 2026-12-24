import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError, forbidden, oid, unauthorized } from '../utils/helpers.js';
import { col } from '../config/database.js';

export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw unauthorized('Invalid or expired token');
  }
  const rider = await col('riders').findOne({ _id: oid(payload.sub), is_active: true }, { projection: { password_hash: 0 } });
  if (!rider) throw unauthorized('Account not found');
  req.user = rider;
  next();
}

// Admin, or anyone outside production (dev/test seeding helpers).
export function requireAdminOrDev(req, _res, next) {
  if (req.user?.role === 'admin' || !env.isProd) return next();
  throw forbidden('Admin only');
}

export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
  }
  next();
};

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later.' } }),
});

export const notFoundHandler = (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Route not found'));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((i) => ({ field: i.path.join('.'), issue: i.message }));
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Malformed JSON body';
  } else if (err?.name === 'MongoServerSelectionError' || err?.name === 'MongoNetworkError') {
    status = 503;
    code = 'DB_UNAVAILABLE';
    message = 'Database unavailable';
  } else if (err?.code === 11000) {
    status = 409;
    code = 'CONFLICT';
    message = 'Duplicate value';
  } else {
    console.error(err);
  }
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}
