import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { healthCheck } from '../config/database.js';
import { Rider } from '../models/Rider.js';
import { RidePost } from '../models/RidePost.js';
import { TripHistory } from '../models/TripHistory.js';
import { ActivePing } from '../models/ActivePing.js';
import { Analytics } from '../models/Analytics.js';
import { badRequest, conflict, oid, ok, unauthorized, AppError } from '../utils/helpers.js';

const strip = (r) => {
  const { password_hash, ...rest } = r;
  return rest;
};
const signToken = (rider) => jwt.sign({ sub: String(rider._id), role: rider.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

// ---------- health / auth / riders ----------
export const health = async (_req, res) => {
  await healthCheck();
  ok(res, { status: 'ok', database: env.DATABASE_NAME, time: new Date() });
};

export const register = async (req, res) => {
  const body = req.valid.body;
  const domain = body.university_email.split('@')[1];
  if (!env.allowedDomains.includes(domain)) {
    throw badRequest('Only university email addresses are allowed', [
      { field: 'university_email', issue: `Domain must be one of: ${env.allowedDomains.join(', ')}` },
    ]);
  }
  const rider = await Rider.create(body);
  ok(res, { token: signToken(rider), rider: strip(rider) }, {}, 201);
};

export const login = async (req, res) => {
  const { university_email, password } = req.valid.body;
  const rider = await Rider.findByEmail(university_email);
  if (!rider || !(await Rider.verifyPassword(rider, password))) throw unauthorized('Invalid email or password');
  ok(res, { token: signToken(rider), rider: strip(rider) });
};

export const me = (req, res) => ok(res, req.user);
export const updateMe = async (req, res) => ok(res, await Rider.updateProfile(req.user._id, req.valid.body));
export const myHistory = async (req, res) => ok(res, await TripHistory.forRider(req.user._id));

// ---------- rides ----------
export const listRides = async (req, res) => {
  const { items, nextCursor, hasNext } = await RidePost.list(req.valid.query, req.user);
  ok(res, items, { pagination: { nextCursor, limit: req.valid.query.limit, hasNext } });
};

export const createRide = async (req, res) => {
  const doc = await RidePost.create(req.user, req.valid.body);
  ok(res, await RidePost.insert(doc), {}, 201);
};

export const bulkRides = async (req, res) => {
  const docs = [];
  for (const r of req.valid.body.rides) docs.push(await RidePost.create(req.user, r));
  const ids = await RidePost.insertMany(docs);
  ok(res, { inserted: ids.length, ids }, {}, 201);
};

export const myRides = async (req, res) => ok(res, await RidePost.mine(req.user._id));
export const getRide = async (req, res) => ok(res, await RidePost.getForCaller(oid(req.valid.params.id), req.user));
export const patchRide = async (req, res) => ok(res, await RidePost.update(oid(req.valid.params.id), req.user._id, req.valid.body));
export const deleteRide = async (req, res) =>
  ok(res, await RidePost.remove(oid(req.valid.params.id), req.user._id, req.valid.query.hard));

export const requestSeat = async (req, res) =>
  ok(res, await RidePost.addRequest(oid(req.valid.params.id), req.user, req.valid.body), {}, 201);

export const respondRequest = async (req, res) => {
  const id = oid(req.valid.params.id);
  const requestId = oid(req.valid.params.requestId);
  const { action } = req.valid.body;
  if (action === 'approved') return ok(res, await RidePost.approve(id, req.user._id, requestId));
  if (action === 'rejected') return ok(res, await RidePost.reject(id, req.user._id, requestId));
  return ok(res, await RidePost.withdraw(id, req.user._id, requestId));
};

export const completeRide = async (req, res) => ok(res, await RidePost.complete(oid(req.valid.params.id), req.user._id));
export const rateRide = async (req, res) =>
  ok(res, await RidePost.rate(oid(req.valid.params.id), req.user._id, req.valid.body.rating));
export const expireStale = async (_req, res) => ok(res, await RidePost.expireStale());

// ---------- pings ----------
export const listPings = async (req, res) => ok(res, await ActivePing.list(req.valid.query));
export const createPing = async (req, res) => ok(res, await ActivePing.create(req.user, req.valid.body), {}, 201);
export const deletePing = async (req, res) => {
  await ActivePing.remove(oid(req.valid.params.id), req.user._id);
  ok(res, { deleted: true });
};

// ---------- analytics ----------
export const dashboard = async (req, res) => ok(res, await Analytics.dashboard(req.valid.query.days));
export const stops = async (_req, res) => ok(res, await Analytics.stops());
export const leaderboard = async (_req, res) => ok(res, await Analytics.leaderboard());
export const publicStats = async (_req, res) => ok(res, await Analytics.publicStats());

export { conflict, AppError };
