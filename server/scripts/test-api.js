// End-to-end API test + concurrency race test. Runs against an in-process server
// (in-memory MongoDB) unless API_URL is provided.
import assert from 'node:assert/strict';

process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'test-secret-0123456789abcdef0123456789';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
if (!process.env.API_URL && !process.env.MONGODB_URI) process.env.USE_MEMORY_DB = 'true';

let base = process.env.API_URL;
let shutdown = async () => {};
if (!base) {
  const { connectDatabase, closeDatabase } = await import('../src/config/database.js');
  const { createApp } = await import('../src/app.js');
  await connectDatabase();
  const server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api`;
  shutdown = async () => {
    server.close();
    await closeDatabase();
  };
}

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}

async function api(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
}

const registry = new Map();
const findPassenger = async (id) => registry.get(id);
const run = Date.now().toString(36);
let n = 0;
async function newUser(label, gender = 'male', extra = {}) {
  n++;
  const body = {
    university_email: `${label}.${run}.${n}@uitu.edu.pk`,
    password: 'Password123!',
    full_name: `${label} User`,
    student_id: `T${run}-${n}`,
    gender,
    phone: `+9230012${String(10000 + n).slice(-5)}`,
    home_area: 'Gulshan-e-Iqbal',
    ...extra,
  };
  const r = await api('POST', '/auth/register', { body });
  assert.equal(r.status, 201, JSON.stringify(r));
  const user = { ...r.data.rider, token: r.data.token, email: body.university_email, phone: body.phone };
  registry.set(user._id, user);
  return user;
}

const car = (seats = 3) => ({ type: 'car', model: 'Suzuki Alto', plate_masked: 'K**-482', seats_capacity: seats, has_ac: true, luggage_space: 'small' });
const tomorrow = (h = 3) => {
  const d = new Date(Date.now() + 86400000);
  d.setUTCHours(h, 0, 0, 0);
  return d.toISOString();
};
const rideBody = (o = {}) => ({
  direction: 'to_campus', pickup_area: 'Gulshan-e-Iqbal', dropoff_point: 'University Main Gate',
  stops: ['Nipa Chowrangi', 'Disco Bakery'], departure_time: tomorrow(), seats_total: 3, fare_per_seat_pkr: 200,
  women_only: false, notes: 'Leaving sharply', ...o,
});

console.log(`Carrpool API tests against ${base}\n`);

const driver = await newUser('driver');
const female = await newUser('femdriver', 'female');
const stranger = await newUser('stranger');

await test('health ping', async () => {
  const r = await api('GET', '/health');
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'ok');
});

await test('auth: invalid domain -> 400, duplicate -> 409, bad login -> 401, no token -> 401', async () => {
  const bad = await api('POST', '/auth/register', { body: { university_email: 'x@gmail.com', password: 'Password123!', full_name: 'Bad Guy', student_id: 'BAD-1', gender: 'male', home_area: 'Johar' } });
  assert.equal(bad.status, 400);
  assert.equal(bad.error.code, 'VALIDATION_ERROR');
  const dup = await api('POST', '/auth/register', { body: { university_email: driver.email.toUpperCase(), password: 'Password123!', full_name: 'Dup Dup', student_id: 'DUP-1', gender: 'male', home_area: 'Johar' } });
  assert.equal(dup.status, 409);
  const login = await api('POST', '/auth/login', { body: { university_email: driver.email, password: 'wrong-password' } });
  assert.equal(login.status, 401);
  assert.equal((await api('GET', '/riders/me')).status, 401);
  const ok = await api('POST', '/auth/login', { body: { university_email: driver.email, password: 'Password123!' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.token);
  assert.equal(ok.data.rider.password_hash, undefined);
});

await test('profile: set polymorphic vehicle (car / bike) and validation', async () => {
  const r = await api('PATCH', '/riders/me', { token: driver.token, body: { vehicle: car(3), preferred_times: ['08:00'] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.vehicle.type, 'car');
  await api('PATCH', '/riders/me', { token: female.token, body: { vehicle: { type: 'bike', model: 'Honda CD 70', spare_helmet: true } } });
  const me = await api('GET', '/riders/me', { token: female.token });
  assert.equal(me.data.vehicle.type, 'bike');
  assert.equal(me.data.vehicle.has_ac, undefined);
  const bad = await api('PATCH', '/riders/me', { token: driver.token, body: { vehicle: { type: 'bike', model: 'x', has_ac: true } } });
  assert.equal(bad.status, 400);
});

let ride;
await test('rides: create / validation / capacity check', async () => {
  const r = await api('POST', '/rides', { token: driver.token, body: rideBody() });
  assert.equal(r.status, 201, JSON.stringify(r));
  ride = r.data;
  assert.equal(ride.status, 'open');
  assert.equal(ride.seats_available, 3);
  assert.equal(ride.vehicle_snapshot.type, 'car');
  const over = await api('POST', '/rides', { token: driver.token, body: rideBody({ seats_total: 5 }) });
  assert.equal(over.status, 400);
  const past = await api('POST', '/rides', { token: driver.token, body: rideBody({ departure_time: '2020-01-01T00:00:00Z' }) });
  assert.equal(past.status, 400);
  const noVeh = await api('POST', '/rides', { token: stranger.token, body: rideBody() });
  assert.equal(noVeh.status, 400);
});

await test('rides: invalid ObjectId -> 400, unknown -> 404', async () => {
  assert.equal((await api('GET', '/rides/not-an-id', { token: driver.token })).status, 400);
  assert.equal((await api('GET', '/rides/aaaaaaaaaaaaaaaaaaaaaaaa', { token: driver.token })).status, 404);
});

await test('search: filters, stop prefix, $text, max_fare', async () => {
  const f = await api('GET', '/rides?pickup_area=Gulshan-e-Iqbal&direction=to_campus&stop=Nipa&vehicle_type=car', { token: stranger.token });
  assert.equal(f.status, 200);
  assert.ok(f.data.some((x) => x._id === ride._id));
  assert.equal(f.data[0].requests, undefined, 'requests must not leak in feed');
  const none = await api('GET', '/rides?max_fare=50', { token: stranger.token });
  assert.ok(!none.data.some((x) => x._id === ride._id));
  const t = await api('GET', '/rides?q=Disco', { token: stranger.token });
  assert.ok(t.data.some((x) => x._id === ride._id));
});

await test('keyset pagination walks all pages without duplicates', async () => {
  for (let i = 0; i < 4; i++) await api('POST', '/rides', { token: driver.token, body: rideBody({ departure_time: tomorrow(4 + i), pickup_area: 'Pagination Area' }) });
  const seen = new Set();
  let cursor = '';
  let pages = 0;
  for (;;) {
    const r = await api('GET', `/rides?pickup_area=Pagination%20Area&limit=2${cursor}`, { token: stranger.token });
    assert.equal(r.status, 200);
    r.data.forEach((x) => { assert.ok(!seen.has(x._id)); seen.add(x._id); });
    pages++;
    if (!r.pagination.hasNext) break;
    cursor = `&cursor=${encodeURIComponent(r.pagination.nextCursor)}`;
  }
  assert.equal(seen.size, 4);
  assert.equal(pages, 2);
});

await test('requests: duplicate 409, own ride 403, contact masking', async () => {
  const p1 = await newUser('pass');
  const r1 = await api('POST', `/rides/${ride._id}/requests`, { token: p1.token, body: { pickup_stop: 'Disco Bakery', message: 'hi' } });
  assert.equal(r1.status, 201);
  assert.equal((await api('POST', `/rides/${ride._id}/requests`, { token: p1.token, body: { pickup_stop: 'Disco Bakery' } })).status, 409);
  assert.equal((await api('POST', `/rides/${ride._id}/requests`, { token: driver.token, body: { pickup_stop: 'Disco Bakery' } })).status, 403);
  // pending passenger: no driver phone
  let v = await api('GET', `/rides/${ride._id}`, { token: p1.token });
  assert.equal(v.data.driver_phone, undefined);
  // stranger sees no requests
  v = await api('GET', `/rides/${ride._id}`, { token: stranger.token });
  assert.deepEqual(v.data.requests, []);
  // approve
  const ap = await api('PATCH', `/rides/${ride._id}/requests/${r1.data.request_id}`, { token: driver.token, body: { action: 'approved' } });
  assert.equal(ap.status, 200);
  assert.equal(ap.data.seats_available, 2);
  v = await api('GET', `/rides/${ride._id}`, { token: p1.token });
  assert.equal(v.data.driver_phone, driver.phone);
  // non-driver cannot approve
  assert.equal((await api('PATCH', `/rides/${ride._id}/requests/${r1.data.request_id}`, { token: stranger.token, body: { action: 'approved' } })).status, 403);
  // withdraw approved releases the seat
  const w = await api('PATCH', `/rides/${ride._id}/requests/${r1.data.request_id}`, { token: p1.token, body: { action: 'withdrawn' } });
  assert.equal(w.status, 200);
  assert.equal(w.data.seats_available, 3);
});

await test('women_only enforced server-side', async () => {
  const r = await api('POST', '/rides', { token: female.token, body: rideBody({ seats_total: 1, women_only: true }) });
  assert.equal(r.status, 201, JSON.stringify(r));
  const req = await api('POST', `/rides/${r.data._id}/requests`, { token: stranger.token, body: { pickup_stop: 'Disco Bakery' } });
  assert.equal(req.status, 403);
  const maleDriverWomenOnly = await api('POST', '/rides', { token: driver.token, body: rideBody({ women_only: true }) });
  assert.equal(maleDriverWomenOnly.status, 403);
  const feed = await api('GET', `/rides?pickup_area=Gulshan-e-Iqbal&limit=50`, { token: stranger.token });
  assert.ok(!feed.data.some((x) => x.women_only), 'male riders must not see women-only rides');
});

await test('CONCURRENCY: 10 parallel approvals on 1 seat -> exactly one 200, nine 409', async () => {
  const raceRide = (await api('POST', '/rides', { token: driver.token, body: rideBody({ seats_total: 1, departure_time: tomorrow(10), notes: 'race' }) })).data;
  const reqIds = [];
  for (let i = 0; i < 10; i++) {
    const p = await newUser(`race${i}`);
    const r = await api('POST', `/rides/${raceRide._id}/requests`, { token: p.token, body: { pickup_stop: 'Disco Bakery' } });
    assert.equal(r.status, 201);
    reqIds.push(r.data.request_id);
  }
  const results = await Promise.all(reqIds.map((id) => api('PATCH', `/rides/${raceRide._id}/requests/${id}`, { token: driver.token, body: { action: 'approved' } })));
  const codes = results.map((r) => r.status);
  assert.equal(codes.filter((c) => c === 200).length, 1, `codes=${codes}`);
  assert.equal(codes.filter((c) => c === 409).length, 9, `codes=${codes}`);
  assert.ok(results.filter((r) => r.status === 409).every((r) => r.error.code === 'NO_SEATS_LEFT'));
  const after = await api('GET', `/rides/${raceRide._id}`, { token: driver.token });
  assert.equal(after.data.seats_available, 0);
  assert.equal(after.data.status, 'full');
  assert.equal(after.data.requests.filter((r) => r.status === 'approved').length, 1);
  // full rides are hidden from the default feed
  const feed = await api('GET', '/rides?limit=50', { token: stranger.token });
  assert.ok(!feed.data.some((x) => x._id === raceRide._id));
  // full ride -> further requests rejected
  const late = await newUser('late');
  assert.equal((await api('POST', `/rides/${raceRide._id}/requests`, { token: late.token, body: { pickup_stop: 'Disco Bakery' } })).status, 409);
  global.raceRide = raceRide;
  global.raceApproved = after.data.requests.find((r) => r.status === 'approved');
});

await test('complete ride -> trip_history, stats, rating once, analytics', async () => {
  const raceRide = global.raceRide;
  assert.equal((await api('POST', `/rides/${raceRide._id}/complete`, { token: stranger.token })).status, 403);
  const c = await api('POST', `/rides/${raceRide._id}/complete`, { token: driver.token });
  assert.equal(c.status, 200, JSON.stringify(c));
  assert.equal(c.data.participants.length, 1);
  assert.equal((await api('POST', `/rides/${raceRide._id}/complete`, { token: driver.token })).status, 409);
  const hist = await api('GET', '/riders/me/history', { token: driver.token });
  assert.ok(hist.data.some((t) => t.ride_id === raceRide._id));
  // rate: need the approved passenger's token
  const passengerLogin = await findPassenger(global.raceApproved.passenger_id);
  const rate = await api('POST', `/rides/${raceRide._id}/rate`, { token: passengerLogin.token, body: { rating: 4 } });
  assert.equal(rate.status, 200, JSON.stringify(rate));
  assert.equal((await api('POST', `/rides/${raceRide._id}/rate`, { token: passengerLogin.token, body: { rating: 5 } })).status, 409);
  assert.equal((await api('POST', `/rides/${raceRide._id}/rate`, { token: stranger.token, body: { rating: 5 } })).status, 403);
  const me = await api('GET', '/riders/me', { token: driver.token });
  assert.equal(me.data.stats.avg_rating, 4);
  assert.equal(me.data.stats.trips_driven, 1);
  const dash = await api('GET', '/analytics/dashboard', { token: driver.token });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.summary.total_trips >= 1);
  assert.ok(dash.data.summary.total_saved_pkr > 0);
  assert.ok((await api('GET', '/analytics/stops', { token: driver.token })).data.length > 0);
  const lb = await api('GET', '/analytics/leaderboard', { token: driver.token });
  assert.ok(lb.data[0].badge);
  const pub = await api('GET', '/analytics/public');
  assert.ok(pub.data.trips_completed >= 1);
});

await test('edit ride: add/remove stops, soft cancel, draft hard-delete rules', async () => {
  const r = (await api('POST', '/rides', { token: driver.token, body: rideBody({ departure_time: tomorrow(14) }) })).data;
  const added = await api('PATCH', `/rides/${r._id}`, { token: driver.token, body: { add_stops: ['Aladin Park', 'Nipa Chowrangi'], fare_per_seat_pkr: 250 } });
  assert.equal(added.status, 200);
  assert.deepEqual(added.data.stops, ['Nipa Chowrangi', 'Disco Bakery', 'Aladin Park']);
  assert.equal(added.data.fare_per_seat_pkr, 250);
  const removed = await api('PATCH', `/rides/${r._id}`, { token: driver.token, body: { remove_stops: ['Disco Bakery'] } });
  assert.deepEqual(removed.data.stops, ['Nipa Chowrangi', 'Aladin Park']);
  assert.equal((await api('PATCH', `/rides/${r._id}`, { token: stranger.token, body: { notes: 'x' } })).status, 403);
  assert.equal((await api('DELETE', `/rides/${r._id}?hard=true`, { token: driver.token })).status, 409);
  assert.equal((await api('DELETE', `/rides/${r._id}`, { token: driver.token })).status, 200);
  assert.equal((await api('GET', `/rides/${r._id}`, { token: driver.token })).status, 404);
  const draft = (await api('POST', '/rides', { token: driver.token, body: rideBody({ publish: false }) })).data;
  assert.equal(draft.status, 'draft');
  assert.equal((await api('GET', `/rides/${draft._id}`, { token: stranger.token })).status, 404);
  assert.equal((await api('DELETE', `/rides/${draft._id}?hard=true`, { token: driver.token })).status, 200);
});

await test('pings: create, list, owner-only delete, TTL index', async () => {
  const p = await api('POST', '/pings', { token: driver.token, body: { pickup_area: 'Johar', direction: 'from_campus', message: 'Leaving in 15 mins - 2 seats', ttl_minutes: 15 } });
  assert.equal(p.status, 201);
  assert.ok(new Date(p.data.expires_at) > new Date());
  assert.equal((await api('POST', '/pings', { token: driver.token, body: { pickup_area: 'Johar', direction: 'from_campus', message: 'too long ttl', ttl_minutes: 600 } })).status, 400);
  const list = await api('GET', '/pings?pickup_area=Johar', { token: stranger.token });
  assert.ok(list.data.some((x) => x._id === p.data._id));
  assert.equal((await api('DELETE', `/pings/${p.data._id}`, { token: stranger.token })).status, 403);
  assert.equal((await api('DELETE', `/pings/${p.data._id}`, { token: driver.token })).status, 200);
  if (!process.env.API_URL) {
    const { getDb } = await import('../src/config/database.js');
    const idx = await getDb().collection('active_pings').indexes();
    assert.ok(idx.some((i) => i.key.expires_at === 1 && i.expireAfterSeconds === 0), 'TTL index missing');
  }
});

await test('bulk create + expire-stale batch job', async () => {
  const bulk = await api('POST', '/rides/bulk', { token: driver.token, body: { rides: [rideBody({ departure_time: tomorrow(15) }), rideBody({ departure_time: tomorrow(16) })] } });
  assert.equal(bulk.status, 201);
  assert.equal(bulk.data.inserted, 2);
  const ex = await api('POST', '/rides/expire-stale', { token: driver.token });
  assert.equal(ex.status, 200);
  assert.equal(typeof ex.data.expired, 'number');
});

await test('my rides lists driven and requested', async () => {
  const m = await api('GET', '/rides/mine', { token: driver.token });
  assert.ok(m.data.driven.length > 3);
});

await shutdown();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('Failed:', failures.join('; '));
  process.exit(1);
}
process.exit(0);
