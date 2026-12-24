import { z } from 'zod';
import { OID_RE } from './utils/helpers.js';

export const objectId = z.string().regex(OID_RE, 'Invalid ObjectId');
const trimmed = (min, max) => z.string().trim().min(min).max(max);
const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);

export const vehicleSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('car'),
    model: trimmed(1, 60),
    plate_masked: z.string().trim().max(20).default(''),
    seats_capacity: z.number().int().min(1).max(6),
    has_ac: z.boolean().default(false),
    luggage_space: z.enum(['none', 'small', 'large']).default('small'),
  }).strict(),
  z.object({
    type: z.literal('bike'),
    model: trimmed(1, 60),
    plate_masked: z.string().trim().max(20).default(''),
    seats_capacity: z.literal(1).default(1),
    spare_helmet: z.boolean().default(false),
  }).strict(),
  z.object({
    type: z.literal('van'),
    model: trimmed(1, 60),
    plate_masked: z.string().trim().max(20).default(''),
    seats_capacity: z.number().int().min(1).max(14),
    has_ac: z.boolean().default(false),
  }).strict(),
]);

const phone = z.string().trim().regex(/^\+?[0-9]{10,14}$/, 'Invalid phone number');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const registerBody = z.object({
  university_email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(8).max(100),
  full_name: trimmed(2, 80),
  student_id: z.string().trim().min(3).max(30),
  gender: z.enum(['male', 'female']),
  phone: phone.optional(),
  home_area: trimmed(2, 60),
}).strict();

export const loginBody = z.object({
  university_email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(100),
}).strict();

export const profilePatchBody = z.object({
  home_area: trimmed(2, 60).optional(),
  preferred_times: z.array(time).max(6).optional(),
  phone: phone.nullable().optional(),
  vehicle: vehicleSchema.nullable().optional(),
}).strict().refine((o) => Object.keys(o).length > 0, 'No fields to update');

export const idParams = z.object({ id: objectId });
export const requestParams = z.object({ id: objectId, requestId: objectId });

const stopsArr = z.array(trimmed(2, 60)).min(1).max(8);
const future = (d) => d.getTime() > Date.now();

export const createRideBody = z.object({
  direction: z.enum(['to_campus', 'from_campus']),
  pickup_area: trimmed(2, 60),
  dropoff_point: trimmed(2, 80),
  stops: stopsArr,
  departure_time: z.coerce.date().refine(future, 'departure_time must be in the future'),
  vehicle: vehicleSchema.optional(),
  seats_total: z.number().int().min(1).max(14),
  fare_per_seat_pkr: z.number().int().min(0).max(10000),
  women_only: z.boolean().default(false),
  notes: z.string().trim().max(300).default(''),
  publish: z.boolean().default(true),
}).strict();

export const bulkRidesBody = z.object({ rides: z.array(createRideBody).min(1).max(200) }).strict();

export const patchRideBody = z.object({
  notes: z.string().trim().max(300).optional(),
  fare_per_seat_pkr: z.number().int().min(0).max(10000).optional(),
  departure_time: z.coerce.date().refine(future, 'departure_time must be in the future').optional(),
  add_stops: z.array(trimmed(2, 60)).min(1).max(8).optional(),
  remove_stops: z.array(trimmed(2, 60)).min(1).max(8).optional(),
  publish: z.literal(true).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, 'No fields to update');

export const deleteRideQuery = z.object({ hard: bool.default(false) });

export const listRidesQuery = z.object({
  pickup_area: z.string().trim().min(1).max(60).optional(),
  direction: z.enum(['to_campus', 'from_campus']).optional(),
  vehicle_type: z.enum(['car', 'bike', 'van']).optional(),
  stop: z.string().trim().min(1).max(200).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  women_only: bool.optional(),
  max_fare: z.coerce.number().int().min(0).optional(),
  departure_from: z.coerce.date().optional(),
  departure_to: z.coerce.date().optional(),
  include_full: bool.default(false),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  cursor: z.string().max(300).optional(),
});

export const createRequestBody = z.object({
  pickup_stop: trimmed(2, 60),
  message: z.string().trim().max(200).default(''),
}).strict();

export const patchRequestBody = z.object({ action: z.enum(['approved', 'rejected', 'withdrawn']) }).strict();
export const rateBody = z.object({ rating: z.number().int().min(1).max(5) }).strict();

export const createPingBody = z.object({
  kind: z.enum(['offering', 'seeking']).default('offering'),
  pickup_area: trimmed(2, 60),
  direction: z.enum(['to_campus', 'from_campus']),
  message: trimmed(2, 140),
  ttl_minutes: z.number().int().min(15).max(60).default(30),
}).strict();

export const listPingsQuery = z.object({
  pickup_area: z.string().trim().min(1).max(60).optional(),
  direction: z.enum(['to_campus', 'from_campus']).optional(),
});

export const dashboardQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(90) });
