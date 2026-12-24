import { Router } from 'express';
import * as c from '../controllers/controllers.js';
import * as s from '../schemas.js';
import { authLimiter, requireAdminOrDev, requireAuth, validate } from '../middleware/middleware.js';

const r = Router();

r.get('/health', c.health);

// auth
r.post('/auth/register', authLimiter, validate({ body: s.registerBody }), c.register);
r.post('/auth/login', authLimiter, validate({ body: s.loginBody }), c.login);

// public landing counter (no personal data)
r.get('/analytics/public', c.publicStats);

r.use(requireAuth);

// riders
r.get('/riders/me', c.me);
r.patch('/riders/me', validate({ body: s.profilePatchBody }), c.updateMe);
r.get('/riders/me/history', c.myHistory);

// rides (static paths before :id)
r.get('/rides', validate({ query: s.listRidesQuery }), c.listRides);
r.post('/rides', validate({ body: s.createRideBody }), c.createRide);
r.post('/rides/bulk', requireAdminOrDev, validate({ body: s.bulkRidesBody }), c.bulkRides);
r.post('/rides/expire-stale', requireAdminOrDev, c.expireStale);
r.get('/rides/mine', c.myRides);
r.get('/rides/:id', validate({ params: s.idParams }), c.getRide);
r.patch('/rides/:id', validate({ params: s.idParams, body: s.patchRideBody }), c.patchRide);
r.delete('/rides/:id', validate({ params: s.idParams, query: s.deleteRideQuery }), c.deleteRide);
r.post('/rides/:id/requests', validate({ params: s.idParams, body: s.createRequestBody }), c.requestSeat);
r.patch('/rides/:id/requests/:requestId', validate({ params: s.requestParams, body: s.patchRequestBody }), c.respondRequest);
r.post('/rides/:id/complete', validate({ params: s.idParams }), c.completeRide);
r.post('/rides/:id/rate', validate({ params: s.idParams, body: s.rateBody }), c.rateRide);

// pings
r.get('/pings', validate({ query: s.listPingsQuery }), c.listPings);
r.post('/pings', validate({ body: s.createPingBody }), c.createPing);
r.delete('/pings/:id', validate({ params: s.idParams }), c.deletePing);

// analytics
r.get('/analytics/dashboard', validate({ query: s.dashboardQuery }), c.dashboard);
r.get('/analytics/stops', c.stops);
r.get('/analytics/leaderboard', c.leaderboard);

export default r;
