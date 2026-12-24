import { col } from '../config/database.js';

const trips = () => col('trip_history');

export const TripHistory = {
  // Idempotent via unique ride_id index.
  async insertForRide(doc) {
    try {
      await trips().insertOne(doc);
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
  },

  forRider(riderId) {
    return trips()
      .find({ $or: [{ driver_id: riderId }, { 'participants.passenger_id': riderId }] })
      .sort({ completed_at: -1 })
      .limit(100)
      .toArray();
  },

  findByRide: (rideId) => trips().findOne({ ride_id: rideId }),

  // Sets rating only if this passenger has not rated yet.
  rate: (rideId, passengerId, rating) =>
    trips().updateOne(
      { ride_id: rideId, participants: { $elemMatch: { passenger_id: passengerId, driver_rating: null } } },
      { $set: { 'participants.$.driver_rating': rating } },
    ),
};
