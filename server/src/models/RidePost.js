import { ObjectId } from 'mongodb';
import { col } from '../config/database.js';
import {
  conflict, decodeCursor, dayKey, encodeCursor, escapeRegex, estimateSoloFare, forbidden, notFound, badRequest,
} from '../utils/helpers.js';
import { Rider } from './Rider.js';
import { TripHistory } from './TripHistory.js';

const rides = () => col('ride_posts');
const MAX_REQUESTS = 20;
const MAX_STOPS = 8;

const LIST_PROJECTION = { requests: 0, is_active: 0, deleted_at: 0 };

export function snapshotVehicle(v) {
  const s = { type: v.type, model: v.model };
  if (v.type === 'bike') s.spare_helmet = !!v.spare_helmet;
  else s.has_ac = !!v.has_ac;
  return s;
}

export const RidePost = {
  async create(driver, data) {
    const vehicle = data.vehicle ?? driver.vehicle;
    if (!vehicle) throw badRequest('A vehicle is required to post a ride (add one to your profile or the request).');
    if (data.seats_total > vehicle.seats_capacity) {
      throw badRequest(`seats_total cannot exceed vehicle capacity (${vehicle.seats_capacity})`);
    }
    if (data.women_only && driver.gender !== 'female') throw forbidden('Only female drivers can post women-only rides');
    const now = new Date();
    const doc = {
      driver_id: driver._id,
      driver_name: driver.full_name,
      direction: data.direction,
      pickup_area: data.pickup_area,
      dropoff_point: data.dropoff_point,
      stops: [...new Set(data.stops)],
      departure_time: data.departure_time,
      vehicle_snapshot: snapshotVehicle(vehicle),
      seats_total: data.seats_total,
      seats_available: data.seats_total,
      fare_per_seat_pkr: data.fare_per_seat_pkr,
      women_only: data.women_only,
      notes: data.notes,
      status: data.publish ? 'open' : 'draft',
      requests: [],
      is_active: true,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };
    return doc;
  },

  async insert(doc) {
    const { insertedId } = await rides().insertOne(doc);
    return { ...doc, _id: insertedId };
  },

  async insertMany(docs) {
    const { insertedIds } = await rides().insertMany(docs, { ordered: false });
    return Object.values(insertedIds);
  },

  async list(f, caller) {
    const and = [];
    const q = { is_active: true };
    if (f.include_full) q.status = { $in: ['open', 'full'] };
    else {
      q.status = 'open';
      q.seats_available = { $gt: 0 };
    }
    if (f.pickup_area) q.pickup_area = f.pickup_area;
    if (f.direction) q.direction = f.direction;
    if (f.vehicle_type) q['vehicle_snapshot.type'] = f.vehicle_type;
    if (f.max_fare !== undefined) q.fare_per_seat_pkr = { $lte: f.max_fare };
    if (f.women_only === true) q.women_only = true;
    else if (caller.gender !== 'female') q.women_only = false;
    const dep = { $gte: f.departure_from ?? new Date() };
    if (f.departure_to) dep.$lte = f.departure_to;
    q.departure_time = dep;
    if (f.stop) {
      const terms = f.stop.split(',').map((s) => s.trim()).filter(Boolean);
      q.stops = { $all: terms.map((t) => new RegExp(`^${escapeRegex(t)}`, 'i')) };
    }

    if (f.q) {
      q.$text = { $search: f.q };
      const docs = await rides()
        .find(q, { projection: { ...LIST_PROJECTION, score: { $meta: 'textScore' } } })
        .sort({ score: { $meta: 'textScore' }, departure_time: 1 })
        .limit(f.limit)
        .toArray();
      return { items: docs, nextCursor: null, hasNext: false };
    }

    if (f.cursor) {
      const c = decodeCursor(f.cursor);
      and.push({ $or: [{ departure_time: { $gt: c.date } }, { departure_time: c.date, _id: { $gt: c.id } }] });
    }
    if (and.length) q.$and = and;
    const docs = await rides()
      .find(q, { projection: LIST_PROJECTION })
      .sort({ departure_time: 1, _id: 1 })
      .limit(f.limit + 1)
      .toArray();
    const hasNext = docs.length > f.limit;
    const items = hasNext ? docs.slice(0, f.limit) : docs;
    return { items, hasNext, nextCursor: hasNext ? encodeCursor(items.at(-1)) : null };
  },

  async mine(riderId) {
    const [driven, requestedRaw] = await Promise.all([
      rides().find({ driver_id: riderId, is_active: true }).sort({ departure_time: -1 }).limit(100).toArray(),
      rides().find({ 'requests.passenger_id': riderId }).sort({ departure_time: -1 }).limit(100).toArray(),
    ]);
    const requested = requestedRaw.map((r) => ({
      ...r,
      requests: r.requests.filter((x) => x.passenger_id.equals(riderId)),
    }));
    return { driven, requested };
  },

  async getForCaller(id, user) {
    const ride = await rides().findOne({ _id: id, ...(user.role === 'admin' ? {} : { is_active: true }) });
    if (!ride) throw notFound('Ride not found');
    const isDriver = ride.driver_id.equals(user._id);
    if (ride.status === 'draft' && !isDriver) throw notFound('Ride not found');
    const myRequests = ride.requests.filter((r) => r.passenger_id.equals(user._id));
    const approvedMine = myRequests.some((r) => r.status === 'approved');

    if (isDriver) {
      const ids = ride.requests.filter((r) => r.status === 'approved').map((r) => r.passenger_id);
      const phones = new Map((await Rider.findPhones(ids)).map((p) => [String(p._id), p.phone]));
      ride.requests = ride.requests.map((r) =>
        r.status === 'approved' ? { ...r, passenger_phone: phones.get(String(r.passenger_id)) ?? null } : r);
      const me = await Rider.findPhones([user._id]);
      ride.driver_phone = me[0]?.phone ?? null;
    } else {
      ride.requests = myRequests;
      if (approvedMine) {
        const [d] = await Rider.findPhones([ride.driver_id]);
        ride.driver_phone = d?.phone ?? null;
        ride.driver_plate_masked = d?.vehicle?.plate_masked ?? null;
      }
    }
    return ride;
  },

  async update(id, driverId, patch) {
    const ride = await rides().findOne({ _id: id, is_active: true });
    if (!ride) throw notFound('Ride not found');
    if (!ride.driver_id.equals(driverId)) throw forbidden('Only the driver can edit this ride');
    if (!['draft', 'open', 'full'].includes(ride.status)) throw conflict('Ride can no longer be edited');

    const $set = { updated_at: new Date() };
    const update = { $set };
    for (const k of ['notes', 'fare_per_seat_pkr', 'departure_time']) if (patch[k] !== undefined) $set[k] = patch[k];
    if (patch.publish) {
      if (ride.status !== 'draft') throw conflict('Only drafts can be published');
      $set.status = 'open';
    }
    if (patch.add_stops && patch.remove_stops) throw badRequest('Add and remove stops in separate calls');
    if (patch.add_stops) {
      const merged = new Set([...ride.stops, ...patch.add_stops]);
      if (merged.size > MAX_STOPS) throw badRequest(`A ride can have at most ${MAX_STOPS} stops`);
      update.$addToSet = { stops: { $each: patch.add_stops } };
    }
    if (patch.remove_stops) {
      const remaining = ride.stops.filter((s) => !patch.remove_stops.includes(s));
      if (remaining.length === 0) throw badRequest('A ride must keep at least one stop');
      update.$pull = { stops: { $in: patch.remove_stops } };
    }
    return rides().findOneAndUpdate({ _id: id }, update, { returnDocument: 'after', projection: LIST_PROJECTION });
  },

  async remove(id, driverId, hard) {
    const ride = await rides().findOne({ _id: id });
    if (!ride || !ride.is_active) throw notFound('Ride not found');
    if (!ride.driver_id.equals(driverId)) throw forbidden('Only the driver can delete this ride');
    if (hard) {
      if (ride.status !== 'draft') throw conflict('Only draft rides can be hard-deleted');
      await rides().deleteOne({ _id: id, status: 'draft' });
      return { deleted: true, hard: true };
    }
    const res = await rides().updateOne(
      { _id: id, status: { $in: ['draft', 'open', 'full'] } },
      { $set: { status: 'cancelled', is_active: false, deleted_at: new Date(), updated_at: new Date() } },
    );
    if (!res.modifiedCount) throw conflict('Ride cannot be cancelled in its current state');
    return { deleted: true, hard: false };
  },

  async addRequest(id, user, data) {
    const ride0 = await rides().findOne({ _id: id, is_active: true });
    if (!ride0 || ride0.status === 'draft') throw notFound('Ride not found');
    if (ride0.driver_id.equals(user._id)) throw forbidden('You cannot request a seat on your own ride');
    if (ride0.women_only && user.gender !== 'female') throw forbidden('This ride is for women only');
    const request = {
      request_id: new ObjectId(),
      passenger_id: user._id,
      passenger_name: user.full_name,
      pickup_stop: data.pickup_stop,
      message: data.message,
      status: 'pending',
      requested_at: new Date(),
      responded_at: null,
    };
    const res = await rides().updateOne(
      {
        _id: id,
        is_active: true,
        status: 'open',
        seats_available: { $gt: 0 },
        departure_time: { $gt: new Date() },
        [`requests.${MAX_REQUESTS - 1}`]: { $exists: false },
        requests: { $not: { $elemMatch: { passenger_id: user._id, status: { $in: ['pending', 'approved'] } } } },
      },
      { $push: { requests: request }, $set: { updated_at: new Date() } },
    );
    if (!res.matchedCount) {
      const dup = ride0.requests.some((r) => r.passenger_id.equals(user._id) && ['pending', 'approved'].includes(r.status));
      if (dup) throw conflict('You already have an active request on this ride');
      throw conflict('This ride is full, closed, or not accepting requests', 'NO_SEATS_LEFT');
    }
    return request;
  },

  async approve(id, driverId, requestId) {
    const now = new Date();
    const updated = await rides().findOneAndUpdate(
      {
        _id: id,
        driver_id: driverId,
        status: 'open',
        seats_available: { $gt: 0 },
        requests: { $elemMatch: { request_id: requestId, status: 'pending' } },
      },
      [
        {
          $set: {
            seats_available: { $subtract: ['$seats_available', 1] },
            updated_at: now,
            requests: {
              $map: {
                input: '$requests',
                as: 'r',
                in: {
                  $cond: [
                    { $eq: ['$$r.request_id', requestId] },
                    { $mergeObjects: ['$$r', { status: 'approved', responded_at: now }] },
                    '$$r',
                  ],
                },
              },
            },
          },
        },
        { $set: { status: { $cond: [{ $eq: ['$seats_available', 0] }, 'full', 'open'] } } },
      ],
      { returnDocument: 'after' },
    );
    if (!updated) await this.diagnoseRequestFailure(id, driverId, requestId);
    return { ride_id: updated._id, status: updated.status, seats_available: updated.seats_available, request_id: requestId, request_status: 'approved' };
  },

  async diagnoseRequestFailure(id, driverId, requestId) {
    const ride = await rides().findOne({ _id: id });
    if (!ride) throw notFound('Ride not found');
    if (!ride.driver_id.equals(driverId)) throw forbidden('Only the driver can respond to requests');
    if (!ride.requests.some((r) => r.request_id.equals(requestId))) throw notFound('Request not found');
    throw conflict('No seats remain on this ride or the request is no longer pending.', 'NO_SEATS_LEFT');
  },

  async reject(id, driverId, requestId) {
    const res = await rides().updateOne(
      { _id: id, driver_id: driverId, requests: { $elemMatch: { request_id: requestId, status: 'pending' } } },
      { $set: { 'requests.$.status': 'rejected', 'requests.$.responded_at': new Date(), updated_at: new Date() } },
    );
    if (!res.matchedCount) await this.diagnoseRequestFailure(id, driverId, requestId);
    return { ride_id: id, request_id: requestId, request_status: 'rejected' };
  },

  // Passenger withdraws; if the request was approved the seat is released atomically.
  async withdraw(id, passengerId, requestId) {
    const now = new Date();
    const updated = await rides().findOneAndUpdate(
      {
        _id: id,
        status: { $in: ['open', 'full'] },
        requests: { $elemMatch: { request_id: requestId, passenger_id: passengerId, status: { $in: ['pending', 'approved'] } } },
      },
      [
        {
          $set: {
            seats_available: {
              $add: [
                '$seats_available',
                { $size: { $filter: { input: '$requests', as: 'r', cond: { $and: [{ $eq: ['$$r.request_id', requestId] }, { $eq: ['$$r.status', 'approved'] }] } } } },
              ],
            },
            updated_at: now,
            requests: {
              $map: {
                input: '$requests',
                as: 'r',
                in: { $cond: [{ $eq: ['$$r.request_id', requestId] }, { $mergeObjects: ['$$r', { status: 'withdrawn', responded_at: now }] }, '$$r'] },
              },
            },
          },
        },
        { $set: { status: { $cond: [{ $and: [{ $eq: ['$status', 'full'] }, { $gt: ['$seats_available', 0] }] }, 'open', '$status'] } } },
      ],
      { returnDocument: 'after' },
    );
    if (!updated) {
      const ride = await rides().findOne({ _id: id });
      const r = ride?.requests.find((x) => x.request_id.equals(requestId));
      if (!r) throw notFound('Request not found');
      if (!r.passenger_id.equals(passengerId)) throw forbidden('Only the requesting passenger can withdraw');
      throw conflict('Request can no longer be withdrawn');
    }
    return { ride_id: id, status: updated.status, seats_available: updated.seats_available, request_id: requestId, request_status: 'withdrawn' };
  },

  async complete(id, driverId) {
    const now = new Date();
    const ride = await rides().findOneAndUpdate(
      { _id: id, driver_id: driverId, is_active: true, status: { $in: ['open', 'full'] } },
      { $set: { status: 'completed', completed_at: now, updated_at: now } },
      { returnDocument: 'after' },
    );
    if (!ride) {
      const r = await rides().findOne({ _id: id });
      if (!r || !r.is_active) throw notFound('Ride not found');
      if (!r.driver_id.equals(driverId)) throw forbidden('Only the driver can complete this ride');
      throw conflict('Ride is not in a completable state');
    }
    const approved = ride.requests.filter((r) => r.status === 'approved');
    const solo = estimateSoloFare(ride.fare_per_seat_pkr);
    const trip = {
      ride_id: ride._id,
      driver_id: ride.driver_id,
      pickup_area: ride.pickup_area,
      direction: ride.direction,
      completed_at: now,
      fare_per_seat_pkr: ride.fare_per_seat_pkr,
      estimated_solo_fare_pkr: solo,
      participants: approved.map((r) => ({
        passenger_id: r.passenger_id,
        fare_paid_pkr: ride.fare_per_seat_pkr,
        driver_rating: null,
      })),
    };
    await TripHistory.insertForRide(trip);

    const key = `${dayKey(ride.departure_time)}|${ride.pickup_area}`;
    await col('daily_route_stats').updateOne(
      { _id: key },
      {
        $setOnInsert: { date: dayKey(ride.departure_time), pickup_area: ride.pickup_area },
        $inc: {
          trips_completed: 1,
          seats_shared: approved.length,
          total_saved_pkr: (solo - ride.fare_per_seat_pkr) * approved.length,
        },
        $set: { updated_at: now },
      },
      { upsert: true },
    );
    await col('riders').updateOne({ _id: driverId }, { $inc: { 'stats.trips_driven': 1 } });
    if (approved.length) {
      await col('riders').updateMany({ _id: { $in: approved.map((r) => r.passenger_id) } }, { $inc: { 'stats.trips_ridden': 1 } });
    }
    return trip;
  },

  async rate(id, passengerId, rating) {
    const ride = await rides().findOne({ _id: id });
    if (!ride) throw notFound('Ride not found');
    if (ride.status !== 'completed') throw conflict('Only completed rides can be rated');
    const trip = await TripHistory.findByRide(id);
    const p = trip?.participants.find((x) => x.passenger_id.equals(passengerId));
    if (!p) throw forbidden('Only approved passengers can rate this ride');
    const res = await TripHistory.rate(id, passengerId, rating);
    if (!res.modifiedCount) throw conflict('You have already rated this ride');
    await Rider.addRating(ride.driver_id, rating);
    return { ride_id: id, rating };
  },

  // Batch job: mark overdue open/full rides as expired using bulkWrite().
  async expireStale(graceMinutes = 60) {
    const cutoff = new Date(Date.now() - graceMinutes * 60_000);
    const now = new Date();
    const res = await rides().bulkWrite([
      { updateMany: { filter: { status: 'open', departure_time: { $lt: cutoff } }, update: { $set: { status: 'expired', updated_at: now } } } },
      { updateMany: { filter: { status: 'full', departure_time: { $lt: cutoff } }, update: { $set: { status: 'expired', updated_at: now } } } },
    ]);
    return { expired: res.modifiedCount, cutoff };
  },
};
