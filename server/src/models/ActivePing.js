import { col } from '../config/database.js';
import { forbidden, notFound } from '../utils/helpers.js';

const pings = () => col('active_pings');

export const ActivePing = {
  async create(rider, data) {
    const now = new Date();
    const doc = {
      rider_id: rider._id,
      rider_name: rider.full_name,
      kind: data.kind,
      pickup_area: data.pickup_area,
      direction: data.direction,
      message: data.message,
      created_at: now,
      expires_at: new Date(now.getTime() + data.ttl_minutes * 60_000),
    };
    const { insertedId } = await pings().insertOne(doc);
    return { ...doc, _id: insertedId };
  },

  // TTL monitor runs every ~60s, so also filter by expires_at for accuracy.
  list(filters) {
    const q = { expires_at: { $gt: new Date() } };
    if (filters.pickup_area) q.pickup_area = filters.pickup_area;
    if (filters.direction) q.direction = filters.direction;
    return pings().find(q).sort({ created_at: -1 }).limit(100).toArray();
  },

  async remove(id, riderId) {
    const ping = await pings().findOne({ _id: id });
    if (!ping) throw notFound('Ping not found');
    if (!ping.rider_id.equals(riderId)) throw forbidden('Only the owner can remove this ping');
    await pings().deleteOne({ _id: id });
  },
};
