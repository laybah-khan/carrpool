import { ObjectId } from 'mongodb';

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new AppError(400, 'VALIDATION_ERROR', msg, details);
export const unauthorized = (msg = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', msg);
export const forbidden = (msg = 'Not allowed') => new AppError(403, 'FORBIDDEN', msg);
export const notFound = (msg = 'Resource not found') => new AppError(404, 'NOT_FOUND', msg);
export const conflict = (msg, code = 'CONFLICT') => new AppError(409, code, msg);

export const OID_RE = /^[a-f\d]{24}$/i;
export const oid = (v) => {
  if (v instanceof ObjectId) return v;
  if (typeof v !== 'string' || !OID_RE.test(v)) throw badRequest('Invalid ObjectId');
  return new ObjectId(v);
};

export const ok = (res, data, extra = {}, status = 200) => res.status(status).json({ success: true, data, ...extra });

export function encodeCursor(doc) {
  return Buffer.from(JSON.stringify({ d: doc.departure_time.toISOString(), id: String(doc._id) })).toString('base64');
}

export function decodeCursor(cursor) {
  try {
    const { d, id } = JSON.parse(Buffer.from(cursor, 'base64').toString('utf8'));
    const date = new Date(d);
    if (Number.isNaN(date.getTime()) || !OID_RE.test(id)) throw new Error('bad');
    return { date, id: new ObjectId(id) };
  } catch {
    throw badRequest('Invalid cursor');
  }
}

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Estimated cost of a comparable solo ride-hail trip (calibrated to the spec example: 200 -> 750).
export const estimateSoloFare = (farePerSeat) => Math.round((farePerSeat * 3.75) / 10) * 10;

export const dayKey = (d) => d.toISOString().slice(0, 10);
