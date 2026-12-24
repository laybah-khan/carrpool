# Carrpool — MongoDB Schema Design, Indexing & Aggregations

## 1. Entity Relationship & Modeling Rationale

```text
  riders (1) --------< posts >-------- (M) ride_posts [embeds: vehicle_snapshot, stops[], requests[]]
     |                                       |
     | (referenced by participant_ids)       | (1:0..1 on completion)
     v                                       v
  active_pings (TTL, auto-expire)       trip_history (immutable completed ledger)
                                             |
                                             v (upserted rollup)
                                        daily_route_stats (area + YYYY-MM-DD summary)
```

* **Embed inside `ride_posts`:** `stops` (bounded 1–8 pickup stops), `vehicle_snapshot` (preserves the exact car/bike details used on that day), and `requests` (bounded: max ~15–20 requests per campus ride).
* **Reference in separate collections:** `trip_history` (unbounded historical log), `active_pings` (high-churn ephemeral docs purged by TTL), and `daily_route_stats` (small pre-aggregated rollup docs updated with `upsert: true`).

## 2. Collection Schemas

### `riders`
```json
{
  "_id": "ObjectId('676a9f10c2e4b10012a00101')",
  "university_email": "ali.raza@uitu.edu.pk",
  "password_hash": "$2b$10$...",
  "full_name": "Ali Raza",
  "student_id": "24FA-019-CS",
  "gender": "male",
  "phone": "+923001234567",
  "home_area": "Gulshan-e-Iqbal",
  "preferred_times": ["08:00", "17:00"],
  "role": "student",
  "vehicle": {
    "type": "car",
    "model": "Suzuki Alto",
    "plate_masked": "K**-482",
    "seats_capacity": 3,
    "has_ac": true,
    "luggage_space": "small"
  },
  "stats": { "trips_driven": 14, "trips_ridden": 6, "avg_rating": 4.8, "rating_count": 12 },
  "is_active": true,
  "created_at": "ISODate('2026-12-01T08:00:00Z')",
  "updated_at": "ISODate('2026-12-20T09:15:00Z')"
}
```
*(Bike riders store `"vehicle": { "type": "bike", "model": "Honda CD 70", "seats_capacity": 1, "spare_helmet": true }`, and passenger-only accounts store `"vehicle": null`.)*

### `ride_posts`
```json
{
  "_id": "ObjectId('676aa120c2e4b10012a00201')",
  "driver_id": "ObjectId('676a9f10c2e4b10012a00101')",
  "driver_name": "Ali Raza",
  "direction": "to_campus",
  "pickup_area": "Gulshan-e-Iqbal",
  "dropoff_point": "University Main Gate",
  "stops": ["Nipa Chowrangi", "Disco Bakery", "University Road"],
  "departure_time": "ISODate('2026-12-25T03:00:00Z')",
  "vehicle_snapshot": { "type": "car", "model": "Suzuki Alto", "has_ac": true },
  "seats_total": 3,
  "seats_available": 2,
  "fare_per_seat_pkr": 200,
  "women_only": false,
  "notes": "Leaving sharply at 8:00 AM, split fuel evenly.",
  "status": "open",
  "requests": [
    {
      "request_id": "ObjectId('676aa230c2e4b10012a00301')",
      "passenger_id": "ObjectId('676a9f10c2e4b10012a00109')",
      "passenger_name": "Sara Ahmed",
      "pickup_stop": "Disco Bakery",
      "message": "Waiting near the bus stop.",
      "status": "approved",
      "requested_at": "ISODate('2026-12-24T12:10:00Z')",
      "responded_at": "ISODate('2026-12-24T12:14:00Z')"
    }
  ],
  "is_active": true,
  "deleted_at": null,
  "created_at": "ISODate('2026-12-24T10:00:00Z')",
  "updated_at": "ISODate('2026-12-24T12:14:00Z')"
}
```

### `trip_history`
```json
{
  "_id": "ObjectId('676ab001c2e4b10012a00401')",
  "ride_id": "ObjectId('676aa120c2e4b10012a00201')",
  "driver_id": "ObjectId('676a9f10c2e4b10012a00101')",
  "pickup_area": "Gulshan-e-Iqbal",
  "direction": "to_campus",
  "completed_at": "ISODate('2026-12-25T03:45:00Z')",
  "fare_per_seat_pkr": 200,
  "estimated_solo_fare_pkr": 750,
  "participants": [
    { "passenger_id": "ObjectId('676a9f10c2e4b10012a00109')", "fare_paid_pkr": 200, "driver_rating": 5 }
  ]
}
```

### `active_pings` (TTL Collection)
```json
{
  "_id": "ObjectId('676ab500c2e4b10012a00501')",
  "rider_id": "ObjectId('676a9f10c2e4b10012a00101')",
  "rider_name": "Ali Raza",
  "kind": "offering",
  "pickup_area": "Johar",
  "direction": "from_campus",
  "message": "Leaving Block A parking in 15 mins — 2 seats",
  "created_at": "ISODate('2026-12-24T09:00:00Z')",
  "expires_at": "ISODate('2026-12-24T09:30:00Z')"
}
```

### `daily_route_stats` (Upsert Rollup)
```json
{
  "_id": "2026-12-25|Gulshan-e-Iqbal",
  "date": "2026-12-25",
  "pickup_area": "Gulshan-e-Iqbal",
  "trips_completed": 4,
  "seats_shared": 9,
  "total_saved_pkr": 4950,
  "updated_at": "ISODate('2026-12-25T05:00:00Z')"
}
```

## 3. Shared TypeScript Interfaces (`client/src/types/models.ts`)

```ts
export type VehicleType = 'car' | 'bike' | 'van';
export type RideDirection = 'to_campus' | 'from_campus';
export type RideStatus = 'draft' | 'open' | 'full' | 'completed' | 'cancelled' | 'expired';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export type VehicleInfo =
  | { type: 'car'; model: string; plate_masked: string; seats_capacity: number; has_ac: boolean; luggage_space: 'none' | 'small' | 'large' }
  | { type: 'bike'; model: string; plate_masked: string; seats_capacity: 1; spare_helmet: boolean }
  | { type: 'van'; model: string; plate_masked: string; seats_capacity: number; has_ac: boolean };

export interface RideRequest {
  request_id: string;
  passenger_id: string;
  passenger_name: string;
  pickup_stop: string;
  message: string;
  status: RequestStatus;
  requested_at: string;
  responded_at: string | null;
  passenger_phone?: string;
}

export interface RidePost {
  _id: string;
  driver_id: string;
  driver_name: string;
  direction: RideDirection;
  pickup_area: string;
  dropoff_point: string;
  stops: string[];
  departure_time: string;
  vehicle_snapshot: Pick<VehicleInfo, 'type' | 'model'> & { has_ac?: boolean; spare_helmet?: boolean };
  seats_total: number;
  seats_available: number;
  fare_per_seat_pkr: number;
  women_only: boolean;
  notes: string;
  status: RideStatus;
  requests?: RideRequest[];
  driver_phone?: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  pagination?: {
    nextCursor: string | null;
    limit: number;
    hasNext: boolean;
  };
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; issue: string }>;
  };
}
```

## 4. Indexing Strategy (CS304 Lab 11 Alignment)

| Collection | Index Specification | Type / Option | Query Pattern Served |
| :--- | :--- | :--- | :--- |
| `riders` | `{ university_email: 1 }` | Unique | Login lookup; blocks duplicate accounts |
| `riders` | `{ student_id: 1 }` | Unique (partial: string) | Prevents duplicate student ID registration |
| `ride_posts` | `{ status: 1, pickup_area: 1, departure_time: 1 }` | Compound (ESR) | Primary feed query (Equality → Equality → Range/Sort) |
| `ride_posts` | `{ departure_time: 1, _id: 1 }` | Compound (Partial: `status: "open", seats_available: { $gt: 0 }`) | Keyset cursor pagination on open rides only |
| `ride_posts` | `{ stops: 1 }` | Multi-key | Filtering rides passing through a specific stop |
| `ride_posts` | `{ pickup_area: "text", stops: "text", notes: "text" }` | Weighted Text (`pickup_area: 10, stops: 6, notes: 2`) | Full-text search ranked by `$meta: "textScore"` |
| `ride_posts` | `{ driver_id: 1, status: 1, departure_time: -1 }` | Compound | Driver's "My Posted Rides" dashboard |
| `ride_posts` | `{ pickup_area: 1, departure_time: 1, fare_per_seat_pkr: 1, seats_available: 1 }` | Covered Query | Lightweight listing preview (`totalDocsExamined: 0`) |
| `trip_history` | `{ ride_id: 1 }` | Unique | Idempotent completion |
| `trip_history` | `{ "participants.passenger_id": 1, completed_at: -1 }` | Multi-key Compound | Passenger trip history & monthly savings |
| `active_pings` | `{ expires_at: 1 }` | TTL (`expireAfterSeconds: 0`) | Automatic deletion once `expires_at` passes |
| `active_pings` | `{ pickup_area: 1, direction: 1, created_at: -1 }` | Compound | Live area ping feed |

## 5. Key Aggregation Pipelines (CS304 Lab 10 & 12 Alignment)

### 5.1 Commute Dashboard (`$facet` + `$bucket` + `$dateToString`)
```javascript
db.trip_history.aggregate([
  { $match: { completed_at: { $gte: startDate, $lte: endDate } } },
  {
    $facet: {
      summary: [
        {
          $group: {
            _id: null,
            total_trips: { $sum: 1 },
            total_seats_shared: { $sum: { $size: "$participants" } },
            total_saved_pkr: {
              $sum: {
                $multiply: [
                  { $subtract: ["$estimated_solo_fare_pkr", "$fare_per_seat_pkr"] },
                  { $size: "$participants" }
                ]
              }
            }
          }
        }
      ],
      fare_brackets: [
        {
          $bucket: {
            groupBy: "$fare_per_seat_pkr",
            boundaries: [0, 150, 250, 400, 600, 1000],
            default: "1000+",
            output: { count: { $sum: 1 } }
          }
        }
      ],
      daily_trend: [
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$completed_at" } },
            trips: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]
    }
  }
]);
```

### 5.2 Busiest Pickup Stops (`$unwind` + `$group` + `$sort`)
```javascript
db.ride_posts.aggregate([
  { $match: { is_active: true, status: { $in: ["open", "full", "completed"] } } },
  { $unwind: "$stops" },
  {
    $group: {
      _id: { $toLower: "$stops" },
      stop_label: { $first: "$stops" },
      ride_count: { $sum: 1 },
      avg_fare_pkr: { $avg: "$fare_per_seat_pkr" }
    }
  },
  { $project: { _id: 0, stop_label: 1, ride_count: 1, avg_fare_pkr: { $round: ["$avg_fare_pkr", 0] } } },
  { $sort: { ride_count: -1 } },
  { $limit: 10 }
]);
```

### 5.3 Rider Reliability & Savings Leaderboard (`$lookup` + `$switch`)
```javascript
db.trip_history.aggregate([
  { $unwind: "$participants" },
  {
    $group: {
      _id: "$participants.passenger_id",
      trips_joined: { $sum: 1 },
      total_saved_pkr: {
        $sum: { $subtract: ["$estimated_solo_fare_pkr", "$participants.fare_paid_pkr"] }
      }
    }
  },
  { $lookup: { from: "riders", localField: "_id", foreignField: "_id", as: "rider" } },
  { $unwind: "$rider" },
  {
    $project: {
      _id: 0,
      rider_id: "$_id",
      full_name: "$rider.full_name",
      home_area: "$rider.home_area",
      trips_joined: 1,
      total_saved_pkr: 1,
      badge: {
        $switch: {
          branches: [
            { case: { $gte: ["$trips_joined", 15] }, then: "Campus Regular" },
            { case: { $gte: ["$trips_joined", 5] }, then: "Verified Buddy" }
          ],
          default: "New Commuter"
        }
      }
    }
  },
  { $sort: { total_saved_pkr: -1 } },
  { $limit: 10 }
]);
```