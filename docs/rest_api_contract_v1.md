# Carrpool — REST API Contract (v1)

* **Base URL:** `http://localhost:4000/api` (dev) · `https://<prod-host>/api` (prod)
* **Auth:** `Authorization: Bearer <jwt>` on all routes except `/health`, `/auth/register`, `/auth/login`.
* **Content-Type:** `application/json`

---

## 1. Standard Response & Error Codes

| HTTP Status | `error.code` | When Returned |
| :--- | :--- | :--- |
| `200` / `201` | — | Success / Resource created (`{ success: true, data, pagination? }`) |
| `400` | `VALIDATION_ERROR` | Zod schema failure, invalid `ObjectId`, disallowed email domain |
| `401` | `UNAUTHORIZED` | Missing, malformed, or expired JWT |
| `403` | `FORBIDDEN` | Caller is not the ride driver, passenger mismatch, or fails `women_only` rule |
| `404` | `NOT_FOUND` | Rider, ride, request, or ping does not exist / soft-deleted |
| `409` | `CONFLICT` | Duplicate email/student ID, duplicate pending request, or `NO_SEATS_LEFT` race condition |
| `429` | `RATE_LIMITED` | Too many auth attempts |
| `503` | `DB_UNAVAILABLE` | MongoDB Atlas connection / selection failure |

## 2. Endpoint Matrix

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Cluster `{ ping: 1 }` readiness check |
| `POST` | `/auth/register` | Public | Create student account (unique email & student ID) |
| `POST` | `/auth/login` | Public | Authenticate and return `{ token, rider }` |
| `GET` | `/riders/me` | Required | Current authenticated profile (without `password_hash`) |
| `PATCH` | `/riders/me` | Required | Update `home_area`, `preferred_times`, `phone`, or `vehicle` (`$set`/`$unset`) |
| `GET` | `/riders/me/history` | Required | Rides driven & joined (`trip_history`) |
| `GET` | `/rides` | Required | Open ride feed (filters + `$text` + keyset `cursor`) |
| `POST` | `/rides` | Required | Publish new ride post (driver) |
| `POST` | `/rides/bulk` | Admin/Dev | Seed multiple rides (`insertMany`) |
| `GET` | `/rides/mine` | Required | Caller's posted rides & incoming requests |
| `GET` | `/rides/:id` | Required | Single ride details (contact masked unless approved) |
| `PATCH` | `/rides/:id` | Driver | Edit notes/fare/departure; `$addToSet`/`$pull` stops |
| `DELETE` | `/rides/:id` | Driver | Soft-cancel (`?hard=true` only for `draft` rides) |
| `POST` | `/rides/:id/requests` | Required | Passenger submits seat request (`$push`) |
| `PATCH` | `/rides/:id/requests/:requestId` | Driver / Owner | Driver sets `approved`/`rejected` (atomic); passenger sets `withdrawn` |
| `POST` | `/rides/:id/complete` | Driver | Marks ride `completed`, writes `trip_history`, upserts `daily_route_stats` |
| `POST` | `/rides/:id/rate` | Passenger | Rate driver (1–5) once on completed trip |
| `POST` | `/rides/expire-stale` | Admin/Job | `bulkWrite()` batch marking overdue open rides `expired` |
| `GET` | `/pings` | Required | List unexpired pings (optional `pickup_area`, `direction`) |
| `POST` | `/pings` | Required | Post temporary ping (`ttl_minutes`: `15`–`60`) |
| `DELETE` | `/pings/:id` | Owner | Remove ping early |
| `GET` | `/analytics/dashboard` | Required | `$facet` summary + fare `$bucket` + daily trend |
| `GET` | `/analytics/stops` | Required | Top 10 busiest pickup stops (`$unwind`) |
| `GET` | `/analytics/leaderboard` | Required | Top commuters by savings (`$lookup` + `$switch`) |

## 3. Detailed Payloads

### `GET /api/rides?pickup_area=Gulshan-e-Iqbal&direction=to_campus&stop=Nipa&women_only=false&limit=10&cursor=<base64>`
**Cursor format:** base64-encoded JSON `{ "d": "2026-12-25T03:00:00.000Z", "id": "676aa120c2e4b10012a00201" }`.

```json
{
  "success": true,
  "data": [
    {
      "_id": "676aa120c2e4b10012a00201",
      "driver_id": "676a9f10c2e4b10012a00101",
      "driver_name": "Ali Raza",
      "direction": "to_campus",
      "pickup_area": "Gulshan-e-Iqbal",
      "dropoff_point": "University Main Gate",
      "stops": ["Nipa Chowrangi", "Disco Bakery", "University Road"],
      "departure_time": "2026-12-25T03:00:00.000Z",
      "vehicle_snapshot": { "type": "car", "model": "Suzuki Alto", "has_ac": true },
      "seats_total": 3,
      "seats_available": 2,
      "fare_per_seat_pkr": 200,
      "women_only": false,
      "status": "open"
    }
  ],
  "pagination": {
    "nextCursor": "eyJkIjoiMjAyNi0xMi0yNVQwMzowMDowMC4wMDBaIiwiaWQiOiI2NzZhYTEyMGMyZTRiMTAwMTJhMDAyMDEifQ==",
    "limit": 10,
    "hasNext": true
  }
}
```

### `PATCH /api/rides/:id/requests/:requestId` (Atomic Seat Approval)
**Request:**
```json
{ "action": "approved" }
```

**MongoDB atomic pipeline update:**
```javascript
const updated = await rides.findOneAndUpdate(
  {
    _id: new ObjectId(rideId),
    driver_id: new ObjectId(callerId),
    status: "open",
    seats_available: { $gt: 0 },
    requests: { $elemMatch: { request_id: new ObjectId(requestId), status: "pending" } }
  },
  [
    {
      $set: {
        seats_available: { $subtract: ["$seats_available", 1] },
        updated_at: new Date(),
        requests: {
          $map: {
            input: "$requests",
            as: "r",
            in: {
              $cond: [
                { $eq: ["$$r.request_id", new ObjectId(requestId)] },
                { $mergeObjects: ["$$r", { status: "approved", responded_at: new Date() }] },
                "$$r"
              ]
            }
          }
        }
      }
    },
    {
      $set: {
        status: { $cond: [{ $eq: ["$seats_available", 0] }, "full", "open"] }
      }
    }
  ],
  { returnDocument: "after" }
);
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "ride_id": "676aa120c2e4b10012a00201",
    "status": "open",
    "seats_available": 1,
    "request_id": "676aa230c2e4b10012a00301",
    "request_status": "approved"
  }
}
```

**Conflict Response `409`:**
```json
{
  "success": false,
  "error": {
    "code": "NO_SEATS_LEFT",
    "message": "No seats remain on this ride or the request is no longer pending."
  }
}
```