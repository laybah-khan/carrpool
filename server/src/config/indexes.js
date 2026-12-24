// Single source of truth for all indexes (CS304 Lab 11). Used by the app at startup
// and by scripts/indexes_and_explain.js.
export const INDEX_SPECS = [
  { collection: 'riders', key: { university_email: 1 }, options: { unique: true, name: 'uniq_email' } },
  {
    collection: 'riders',
    key: { student_id: 1 },
    options: { unique: true, name: 'uniq_student_id', partialFilterExpression: { student_id: { $type: 'string' } } },
  },
  { collection: 'ride_posts', key: { status: 1, pickup_area: 1, departure_time: 1 }, options: { name: 'feed_esr' } },
  {
    collection: 'ride_posts',
    key: { departure_time: 1, _id: 1 },
    options: {
      name: 'keyset_open_partial',
      partialFilterExpression: { status: 'open', seats_available: { $gt: 0 } },
    },
  },
  { collection: 'ride_posts', key: { stops: 1 }, options: { name: 'stops_multikey' } },
  {
    collection: 'ride_posts',
    key: { pickup_area: 'text', stops: 'text', notes: 'text' },
    options: { name: 'ride_text', weights: { pickup_area: 10, stops: 6, notes: 2 } },
  },
  { collection: 'ride_posts', key: { driver_id: 1, status: 1, departure_time: -1 }, options: { name: 'driver_rides' } },
  { collection: 'ride_posts', key: { 'requests.passenger_id': 1 }, options: { name: 'passenger_requests' } },
  {
    collection: 'ride_posts',
    key: { pickup_area: 1, departure_time: 1, fare_per_seat_pkr: 1, seats_available: 1 },
    options: { name: 'covered_listing' },
  },
  { collection: 'trip_history', key: { ride_id: 1 }, options: { unique: true, name: 'uniq_ride' } },
  {
    collection: 'trip_history',
    key: { 'participants.passenger_id': 1, completed_at: -1 },
    options: { name: 'participant_history' },
  },
  { collection: 'trip_history', key: { driver_id: 1, completed_at: -1 }, options: { name: 'driver_history' } },
  { collection: 'active_pings', key: { expires_at: 1 }, options: { expireAfterSeconds: 0, name: 'ttl_expires' } },
  {
    collection: 'active_pings',
    key: { pickup_area: 1, direction: 1, created_at: -1 },
    options: { name: 'ping_feed' },
  },
];

export async function ensureIndexes(db) {
  for (const { collection, key, options } of INDEX_SPECS) {
    await db.collection(collection).createIndex(key, options);
  }
}
