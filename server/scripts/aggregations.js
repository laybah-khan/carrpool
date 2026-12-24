import { pathToFileURL } from 'node:url';
import { Analytics } from '../src/models/Analytics.js';
import { seed } from './seed-data.js';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { connectDatabase, closeDatabase } = await import('../src/config/database.js');
  const db = await connectDatabase();
  if (!(await db.collection('trip_history').countDocuments())) await seed(db);

  console.log('\n--- $facet + $bucket + $dateToString: dashboard (last 90 days) ---');
  const d = await Analytics.dashboard(90);
  console.log(d.summary);
  console.table(d.fare_brackets);
  console.table(d.daily_trend.slice(0, 8));

  console.log('\n--- $unwind + $group: busiest stops ---');
  console.table(await Analytics.stops());

  console.log('\n--- $lookup + $switch: savings leaderboard ---');
  console.table(await Analytics.leaderboard());

  console.log('\n--- $addFields + $map/$filter + string ops: ride occupancy report ---');
  const report = await db.collection('ride_posts').aggregate([
    { $match: { status: { $in: ['open', 'full'] }, is_active: true } },
    {
      $addFields: {
        pending_requests: { $size: { $filter: { input: '$requests', as: 'r', cond: { $eq: ['$$r.status', 'pending'] } } } },
        approved_names: { $map: { input: { $filter: { input: '$requests', as: 'r', cond: { $eq: ['$$r.status', 'approved'] } } }, as: 'r', in: '$$r.passenger_name' } },
        occupancy_pct: { $round: [{ $multiply: [{ $divide: [{ $subtract: ['$seats_total', '$seats_available'] }, '$seats_total'] }, 100] }, 0] },
      },
    },
    {
      $project: {
        _id: 0,
        label: { $concat: [{ $toUpper: { $substrCP: ['$pickup_area', 0, 3] } }, ' - ', '$driver_name'] },
        departure_day: { $dateToString: { format: '%Y-%m-%d', date: '$departure_time' } },
        occupancy_pct: 1,
        pending_requests: 1,
        approved_names: 1,
        load: { $switch: { branches: [{ case: { $gte: ['$occupancy_pct', 100] }, then: 'FULL' }, { case: { $gte: ['$occupancy_pct', 50] }, then: 'BUSY' }], default: 'EMPTY-ISH' } },
      },
    },
    { $sort: { occupancy_pct: -1, pending_requests: -1 } },
    { $limit: 8 },
  ]).toArray();
  console.table(report.map((r) => ({ ...r, approved_names: r.approved_names.join(', ') })));
  await closeDatabase();
}
