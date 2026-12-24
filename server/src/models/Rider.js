import bcrypt from 'bcryptjs';
import { col } from '../config/database.js';
import { conflict } from '../utils/helpers.js';

const riders = () => col('riders');

export const Rider = {
  async create(data) {
    const now = new Date();
    const doc = {
      university_email: data.university_email.toLowerCase(),
      password_hash: await bcrypt.hash(data.password, 10),
      full_name: data.full_name,
      student_id: data.student_id,
      gender: data.gender,
      ...(data.phone ? { phone: data.phone } : {}),
      home_area: data.home_area,
      preferred_times: [],
      role: data.role ?? 'student',
      vehicle: null,
      stats: { trips_driven: 0, trips_ridden: 0, avg_rating: 0, rating_count: 0 },
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    try {
      const { insertedId } = await riders().insertOne(doc);
      return { ...doc, _id: insertedId };
    } catch (e) {
      if (e.code === 11000) {
        const field = e.keyPattern?.student_id ? 'student ID' : 'email';
        throw conflict(`An account with this ${field} already exists`);
      }
      throw e;
    }
  },

  findByEmail: (email) => riders().findOne({ university_email: email.toLowerCase(), is_active: true }),

  findById: (id) => riders().findOne({ _id: id }, { projection: { password_hash: 0 } }),

  verifyPassword: (rider, password) => bcrypt.compare(password, rider.password_hash),

  async updateProfile(id, patch) {
    const $set = { updated_at: new Date() };
    const $unset = {};
    for (const k of ['home_area', 'preferred_times', 'vehicle']) if (patch[k] !== undefined) $set[k] = patch[k];
    if (patch.phone === null) $unset.phone = '';
    else if (patch.phone !== undefined) $set.phone = patch.phone;
    const update = { $set };
    if (Object.keys($unset).length) update.$unset = $unset;
    return riders().findOneAndUpdate({ _id: id }, update, { returnDocument: 'after', projection: { password_hash: 0 } });
  },

  // Recompute running average in a single atomic pipeline update.
  addRating: (id, rating) =>
    riders().updateOne({ _id: id }, [
      {
        $set: {
          'stats.avg_rating': {
            $round: [
              {
                $divide: [
                  { $add: [{ $multiply: ['$stats.avg_rating', '$stats.rating_count'] }, rating] },
                  { $add: ['$stats.rating_count', 1] },
                ],
              },
              2,
            ],
          },
          'stats.rating_count': { $add: ['$stats.rating_count', 1] },
        },
      },
    ]),

  findPhones: (ids) =>
    riders()
      .find({ _id: { $in: ids } }, { projection: { phone: 1, full_name: 1, vehicle: 1 } })
      .toArray(),
};
