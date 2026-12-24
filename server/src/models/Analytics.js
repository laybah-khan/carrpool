import { col } from '../config/database.js';

const trips = () => col('trip_history');

export const Analytics = {
  async dashboard(days) {
    const end = new Date();
    const start = new Date(end.getTime() - days * 86_400_000);
    const [res] = await trips()
      .aggregate([
        { $match: { completed_at: { $gte: start, $lte: end } } },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  total_trips: { $sum: 1 },
                  total_seats_shared: { $sum: { $size: '$participants' } },
                  total_saved_pkr: {
                    $sum: {
                      $multiply: [{ $subtract: ['$estimated_solo_fare_pkr', '$fare_per_seat_pkr'] }, { $size: '$participants' }],
                    },
                  },
                },
              },
              { $project: { _id: 0 } },
            ],
            fare_brackets: [
              {
                $bucket: {
                  groupBy: '$fare_per_seat_pkr',
                  boundaries: [0, 150, 250, 400, 600, 1000],
                  default: '1000+',
                  output: { count: { $sum: 1 } },
                },
              },
            ],
            daily_trend: [
              { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completed_at' } }, trips: { $sum: 1 } } },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ])
      .toArray();
    return {
      range: { from: start, to: end, days },
      summary: res.summary[0] ?? { total_trips: 0, total_seats_shared: 0, total_saved_pkr: 0 },
      fare_brackets: res.fare_brackets.map((b) => ({ bucket: String(b._id), count: b.count })),
      daily_trend: res.daily_trend.map((d) => ({ date: d._id, trips: d.trips })),
    };
  },

  stops: () =>
    col('ride_posts')
      .aggregate([
        { $match: { is_active: true, status: { $in: ['open', 'full', 'completed'] } } },
        { $unwind: '$stops' },
        {
          $group: {
            _id: { $toLower: '$stops' },
            stop_label: { $first: '$stops' },
            ride_count: { $sum: 1 },
            avg_fare_pkr: { $avg: '$fare_per_seat_pkr' },
          },
        },
        { $project: { _id: 0, stop_label: 1, ride_count: 1, avg_fare_pkr: { $round: ['$avg_fare_pkr', 0] } } },
        { $sort: { ride_count: -1, stop_label: 1 } },
        { $limit: 10 },
      ])
      .toArray(),

  leaderboard: () =>
    trips()
      .aggregate([
        { $unwind: '$participants' },
        {
          $group: {
            _id: '$participants.passenger_id',
            trips_joined: { $sum: 1 },
            total_saved_pkr: { $sum: { $subtract: ['$estimated_solo_fare_pkr', '$participants.fare_paid_pkr'] } },
          },
        },
        { $lookup: { from: 'riders', localField: '_id', foreignField: '_id', as: 'rider' } },
        { $unwind: '$rider' },
        {
          $project: {
            _id: 0,
            rider_id: '$_id',
            full_name: '$rider.full_name',
            home_area: '$rider.home_area',
            trips_joined: 1,
            total_saved_pkr: 1,
            badge: {
              $switch: {
                branches: [
                  { case: { $gte: ['$trips_joined', 15] }, then: 'Campus Regular' },
                  { case: { $gte: ['$trips_joined', 5] }, then: 'Verified Buddy' },
                ],
                default: 'New Commuter',
              },
            },
          },
        },
        { $sort: { total_saved_pkr: -1, full_name: 1 } },
        { $limit: 10 },
      ])
      .toArray(),

  async publicStats() {
    const [row] = await col('daily_route_stats')
      .aggregate([
        {
          $group: {
            _id: null,
            trips_completed: { $sum: '$trips_completed' },
            seats_shared: { $sum: '$seats_shared' },
            total_saved_pkr: { $sum: '$total_saved_pkr' },
          },
        },
        { $project: { _id: 0 } },
      ])
      .toArray();
    const open_rides = await col('ride_posts').countDocuments({ status: 'open', is_active: true, seats_available: { $gt: 0 } });
    return { trips_completed: 0, seats_shared: 0, total_saved_pkr: 0, ...row, open_rides };
  },
};
