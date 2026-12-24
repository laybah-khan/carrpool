import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { pathToFileURL } from 'node:url';
import { ensureIndexes } from '../src/config/indexes.js';
import { estimateSoloFare } from '../src/utils/helpers.js';

export const DEMO_PASSWORD = 'Password123!';

const AREAS = {
  'Gulshan-e-Iqbal': ['Nipa Chowrangi', 'Disco Bakery', 'Aladin Park', 'University Road'],
  Johar: ['Johar Chowrangi', 'Johar Mor', 'Safoora Chowrangi', 'University Road'],
  'North Nazimabad': ['Five Star Chowrangi', 'Hyderi Market', 'Nagan Chowrangi', 'Sakhi Hasan'],
  Clifton: ['Do Talwar', 'Teen Talwar', 'Boat Basin', 'Shaheed-e-Millat Road'],
  DHA: ['Khayaban-e-Shamsheer', 'Sunset Boulevard', 'Zamzama', 'Korangi Road'],
  Saddar: ['Empress Market', 'Regal Chowk', 'Tibet Centre', 'Numaish'],
  Malir: ['Malir Halt', 'Model Colony', 'Quaidabad', 'Shah Faisal'],
  Korangi: ['Korangi Crossing', 'Landhi', 'Indus Mehran', 'Dawood Chowrangi'],
};
const AREA_NAMES = Object.keys(AREAS);
const NAMES = [
  ['Ali Raza', 'male'], ['Sara Ahmed', 'female'], ['Hamza Khan', 'male'], ['Ayesha Siddiqui', 'female'],
  ['Bilal Hussain', 'male'], ['Fatima Noor', 'female'], ['Usman Tariq', 'male'], ['Zainab Malik', 'female'],
  ['Hassan Ali', 'male'], ['Maryam Shah', 'female'], ['Omar Farooq', 'male'], ['Hira Aslam', 'female'],
  ['Danish Qureshi', 'male'], ['Noor Fatima', 'female'], ['Talha Mehmood', 'male'], ['Iqra Javed', 'female'],
  ['Saad Anwar', 'male'], ['Mahnoor Iqbal', 'female'], ['Faizan Rehman', 'male'], ['Anaya Sheikh', 'female'],
  ['Kamran Baig', 'male'], ['Rabia Yousuf', 'female'], ['Zeeshan Haider', 'male'], ['Laiba Khan', 'female'],
  ['Admin User', 'male'],
];
const CARS = [['Suzuki Alto', 3], ['Toyota Corolla', 4], ['Honda City', 4], ['Suzuki Cultus', 3], ['Suzuki Mehran', 3]];
const BIKES = ['Honda CD 70', 'Yamaha YBR 125', 'Honda CG 125'];

// Small deterministic PRNG so seeds are reproducible.
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export async function seed(db, { reset = true, now = new Date() } = {}) {
  const rand = rng(304);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const names = ['riders', 'ride_posts', 'trip_history', 'active_pings', 'daily_route_stats'];
  if (reset) for (const n of names) await db.collection(n).deleteMany({});
  await ensureIndexes(db);

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const riders = NAMES.map(([full_name, gender], i) => {
    const area = AREA_NAMES[i % AREA_NAMES.length];
    const isDriver = i < 14;
    let vehicle = null;
    if (isDriver) {
      if (i % 4 === 3) vehicle = { type: 'bike', model: pick(BIKES), plate_masked: `K**-${100 + i}`, seats_capacity: 1, spare_helmet: i % 2 === 0 };
      else {
        const [model, seats_capacity] = pick(CARS);
        vehicle = { type: 'car', model, plate_masked: `K**-${480 + i}`, seats_capacity, has_ac: i % 3 !== 0, luggage_space: 'small' };
      }
    }
    return {
      _id: new ObjectId(),
      university_email: `${full_name.toLowerCase().replace(/[^a-z]+/g, '.')}@uitu.edu.pk`,
      password_hash: hash,
      full_name,
      student_id: `24FA-${String(i + 1).padStart(3, '0')}-CS`,
      gender,
      phone: `+92300${String(1000000 + i * 7919).slice(0, 7)}`,
      home_area: area,
      preferred_times: ['08:00', '17:00'],
      role: full_name === 'Admin User' ? 'admin' : 'student',
      vehicle,
      stats: { trips_driven: 0, trips_ridden: 0, avg_rating: 0, rating_count: 0 },
      is_active: true,
      created_at: new Date(now.getTime() - 30 * 86400000),
      updated_at: now,
    };
  });
  const drivers = riders.filter((r) => r.vehicle);
  const passengers = riders.filter((r) => r.role !== 'admin');
  const snap = (v) => (v.type === 'bike' ? { type: 'bike', model: v.model, spare_helmet: v.spare_helmet } : { type: v.type, model: v.model, has_ac: v.has_ac });

  const baseRide = (driver, departure) => {
    const area = driver.home_area;
    const dir = rand() < 0.6 ? 'to_campus' : 'from_campus';
    const seats = Math.min(driver.vehicle.seats_capacity, 1 + Math.floor(rand() * 3));
    const womenOnly = driver.gender === 'female' && rand() < 0.5;
    return {
      _id: new ObjectId(),
      driver_id: driver._id,
      driver_name: driver.full_name,
      direction: dir,
      pickup_area: area,
      dropoff_point: dir === 'to_campus' ? 'University Main Gate' : area,
      stops: AREAS[area].slice(0, 2 + Math.floor(rand() * 3)),
      departure_time: departure,
      vehicle_snapshot: snap(driver.vehicle),
      seats_total: seats,
      seats_available: seats,
      fare_per_seat_pkr: pick([100, 150, 200, 250, 300, 450, 700]),
      women_only: womenOnly,
      notes: pick(['Leaving sharply, split fuel evenly.', 'AC on, no smoking.', 'Flexible by 5 minutes.', 'Music off please.']),
      status: 'open',
      requests: [],
      is_active: true,
      deleted_at: null,
      created_at: new Date(departure.getTime() - 2 * 86400000),
      updated_at: now,
    };
  };

  // --- 60 upcoming rides ---
  const upcoming = [];
  for (let i = 0; i < 60; i++) {
    const d = pick(drivers);
    const dep = new Date(now.getTime() + (1 + (i % 6)) * 86400000);
    dep.setUTCHours(i % 2 ? 12 : 3, pick([0, 15, 30, 45]), 0, 0);
    const ride = baseRide(d, dep);
    // sprinkle requests
    const pool = passengers.filter((p) => !p._id.equals(d._id) && (!ride.women_only || p.gender === 'female'));
    const nReq = Math.floor(rand() * 3);
    for (let k = 0; k < nReq && k < pool.length; k++) {
      const p = pool[(i + k * 5) % pool.length];
      if (ride.requests.some((r) => r.passenger_id.equals(p._id))) continue;
      const approve = k === 0 && rand() < 0.5 && ride.seats_available > 0;
      ride.requests.push({
        request_id: new ObjectId(),
        passenger_id: p._id,
        passenger_name: p.full_name,
        pickup_stop: pick(ride.stops),
        message: 'Waiting near the main stop.',
        status: approve ? 'approved' : 'pending',
        requested_at: new Date(now.getTime() - 3600000),
        responded_at: approve ? new Date(now.getTime() - 1800000) : null,
      });
      if (approve) ride.seats_available -= 1;
    }
    if (ride.seats_available === 0) ride.status = 'full';
    upcoming.push(ride);
  }

  // --- 40 completed rides + trip_history ---
  const completedRides = [];
  const trips = [];
  const daily = new Map();
  for (let i = 0; i < 40; i++) {
    const d = pick(drivers);
    const dep = new Date(now.getTime() - (1 + (i % 28)) * 86400000);
    dep.setUTCHours(3, 0, 0, 0);
    const ride = baseRide(d, dep);
    const pool = passengers.filter((p) => !p._id.equals(d._id) && (!ride.women_only || p.gender === 'female'));
    const n = Math.min(ride.seats_total, 1 + Math.floor(rand() * 3), pool.length);
    const chosen = [];
    for (let k = 0; k < n; k++) {
      const p = pool[(i * 3 + k * 7) % pool.length];
      if (chosen.includes(p)) continue;
      chosen.push(p);
      ride.requests.push({
        request_id: new ObjectId(), passenger_id: p._id, passenger_name: p.full_name, pickup_stop: pick(ride.stops),
        message: '', status: 'approved', requested_at: new Date(dep.getTime() - 86400000), responded_at: new Date(dep.getTime() - 80000000),
      });
    }
    ride.seats_available = ride.seats_total - chosen.length;
    ride.status = 'completed';
    ride.completed_at = new Date(dep.getTime() + 2700000);
    const solo = estimateSoloFare(ride.fare_per_seat_pkr);
    trips.push({
      _id: new ObjectId(),
      ride_id: ride._id,
      driver_id: d._id,
      pickup_area: ride.pickup_area,
      direction: ride.direction,
      completed_at: ride.completed_at,
      fare_per_seat_pkr: ride.fare_per_seat_pkr,
      estimated_solo_fare_pkr: solo,
      participants: chosen.map((p) => ({ passenger_id: p._id, fare_paid_pkr: ride.fare_per_seat_pkr, driver_rating: 3 + Math.floor(rand() * 3) })),
    });
    const key = `${dep.toISOString().slice(0, 10)}|${ride.pickup_area}`;
    const row = daily.get(key) ?? { _id: key, date: key.split('|')[0], pickup_area: ride.pickup_area, trips_completed: 0, seats_shared: 0, total_saved_pkr: 0, updated_at: now };
    row.trips_completed += 1;
    row.seats_shared += chosen.length;
    row.total_saved_pkr += (solo - ride.fare_per_seat_pkr) * chosen.length;
    daily.set(key, row);
    d.stats.trips_driven += 1;
    for (const p of chosen) p.stats.trips_ridden += 1;
    completedRides.push(ride);
  }
  // driver ratings
  for (const d of drivers) {
    const rs = trips.filter((t) => t.driver_id.equals(d._id)).flatMap((t) => t.participants.map((p) => p.driver_rating));
    if (rs.length) d.stats.rating_count = rs.length, (d.stats.avg_rating = Math.round((rs.reduce((a, b) => a + b, 0) / rs.length) * 100) / 100);
  }

  const pings = [0, 1, 2, 3, 4].map((i) => {
    const d = drivers[i];
    return {
      rider_id: d._id, rider_name: d.full_name, kind: 'offering', pickup_area: d.home_area,
      direction: i % 2 ? 'from_campus' : 'to_campus', message: `Leaving in ${15 + i * 5} mins - ${i + 1} seat(s)`,
      created_at: now, expires_at: new Date(now.getTime() + (20 + i * 10) * 60000),
    };
  });

  await db.collection('riders').insertMany(riders);
  await db.collection('ride_posts').insertMany([...upcoming, ...completedRides]);
  await db.collection('trip_history').insertMany(trips);
  await db.collection('daily_route_stats').insertMany([...daily.values()]);
  await db.collection('active_pings').insertMany(pings);
  const summary = { riders: riders.length, upcoming_rides: upcoming.length, completed_rides: completedRides.length, trips: trips.length, pings: pings.length };
  console.log('[seed]', summary, `login: ${riders[0].university_email} / ${DEMO_PASSWORD}`);
  return summary;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { connectDatabase, closeDatabase } = await import('../src/config/database.js');
  const db = await connectDatabase();
  await seed(db);
  await closeDatabase();
}
