import { ObjectId } from 'mongodb';
import { pathToFileURL } from 'node:url';

const AREAS = ['Gulshan-e-Iqbal', 'Johar', 'North Nazimabad', 'Clifton', 'DHA', 'Saddar', 'Malir', 'Korangi'];
const STOPS = [
  'Nipa Chowrangi', 'Disco Bakery', 'Aladin Park', 'University Road', 'Johar Chowrangi', 'Safoora Chowrangi',
  'Five Star Chowrangi', 'Hyderi Market', 'Do Talwar', 'Teen Talwar', 'Zamzama', 'Empress Market', 'Malir Halt', 'Landhi',
];
const STATUSES = ['open', 'open', 'open', 'open', 'full', 'completed', 'cancelled'];
const NOTES = ['Leaving sharply', 'AC on', 'Split fuel evenly', 'Flexible timing', 'No smoking', 'Music off'];

// Lab 11: seed 10,000+ documents using initializeUnorderedBulkOp().
export async function seedBenchmark(db, count = 10_000) {
  const coll = db.collection('ride_posts');
  await coll.deleteMany({ benchmark: true });
  const drivers = Array.from({ length: 200 }, () => new ObjectId());
  const now = Date.now();
  const t0 = performance.now();
  const bulk = coll.initializeUnorderedBulkOp();
  for (let i = 0; i < count; i++) {
    const status = STATUSES[i % STATUSES.length];
    const total = 1 + (i % 4);
    const stops = [...new Set([STOPS[i % STOPS.length], STOPS[(i * 7 + 3) % STOPS.length], STOPS[(i * 3 + 5) % STOPS.length]])];
    bulk.insert({
      driver_id: drivers[i % drivers.length],
      driver_name: `Driver ${i % drivers.length}`,
      direction: i % 2 ? 'to_campus' : 'from_campus',
      pickup_area: AREAS[i % AREAS.length],
      dropoff_point: 'University Main Gate',
      stops,
      departure_time: new Date(now + ((i * 7919) % (60 * 24 * 60)) * 60000),
      vehicle_snapshot: { type: i % 5 === 0 ? 'bike' : 'car', model: 'Benchmark' },
      seats_total: total,
      seats_available: status === 'open' ? total : 0,
      fare_per_seat_pkr: 100 + (i % 12) * 50,
      women_only: i % 9 === 0,
      notes: NOTES[i % NOTES.length],
      status,
      requests: [],
      is_active: status !== 'cancelled',
      deleted_at: null,
      created_at: new Date(now),
      updated_at: new Date(now),
      benchmark: true,
    });
  }
  const res = await bulk.execute();
  const ms = Math.round(performance.now() - t0);
  console.log(`[seed-10k] inserted ${res.insertedCount} ride_posts in ${ms} ms`);
  return res.insertedCount;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { connectDatabase, closeDatabase } = await import('../src/config/database.js');
  const db = await connectDatabase();
  await seedBenchmark(db);
  await closeDatabase();
}
