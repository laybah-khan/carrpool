# Carrpool — Software Requirements Document (SRD / SRS)

| Field | Value |
| :--- | :--- |
| **Product Name** | Carrpool (Campus Commute & Carpool Matcher) |
| **Document Version** | `1.0.0-spec` |
| **Date** | December 24, 2026 |
| **Course Alignment** | CS304 — Advanced Database Management Systems (Labs 07–12) |

---

## 1. Functional Requirements

| ID | Category | Requirement Specification |
| :--- | :--- | :--- |
| **FR-01** | Auth & Profile | Register (`POST /api/auth/register`), login (`POST /api/auth/login`), fetch current profile (`GET /api/riders/me`), and update vehicle/stops/preferences (`PATCH /api/riders/me`). |
| **FR-02** | Flexible Vehicle Schema | Accept discriminated vehicle sub-documents (`car`, `bike`, `van`) on rider profiles and ride snapshots without forcing unused attributes. |
| **FR-03** | Ride CRUD | Create single (`POST /api/rides`) or bulk seed rides (`POST /api/rides/bulk`, admin/dev only), list open rides (`GET /api/rides`), view single ride (`GET /api/rides/:id`), edit metadata (`PATCH /api/rides/:id`), soft-cancel (`DELETE /api/rides/:id`), and hard-delete drafts (`DELETE /api/rides/:id?hard=true`). |
| **FR-04** | Search & Filtering | Support exact filters (`pickup_area`, `direction`, `vehicle_type`, `women_only`), range filters (`departure_from`, `departure_to`, `max_fare`), array stop matching (`$all` / single element), and MongoDB `$text` search ranked by `textScore`. |
| **FR-05** | Array Manipulation | Allow drivers to add stops (`$addToSet` / `$push` with `$each`), remove stops (`$pull`), passengers to append requests (`$push`), and drivers to mutate a matched sub-document with positional `$` (`requests.$.status`). |
| **FR-06** | Atomic Seat Approval | On approval, execute a single conditional `findOneAndUpdate` matching `_id`, `driver_id`, `status: "open"`, `seats_available: { $gt: 0 }`, and the target pending request; auto-flip `status` to `"full"` when the last seat is taken. |
| **FR-07** | Trip Settlement | Completing a ride (`POST /api/rides/:id/complete`) writes a `trip_history` document (snapshot of final passengers, distance band, per-seat fare, estimated solo-fare savings) and runs `upsert: true` on `daily_route_stats`. |
| **FR-08** | Ephemeral Pings | Create/read/delete quick departure alerts in `active_pings`; MongoDB TTL index expires documents automatically based on `expires_at` (`expireAfterSeconds: 0`). |
| **FR-09** | Analytics & Batch Ops | Expose `$facet` dashboard overview, busiest stops (`$unwind`), fare brackets (`$bucket`), rider savings leaderboard (`$lookup`), and a `bulkWrite()` job expiring past-departure open rides. |
| **FR-10** | Health & Diagnostics | `GET /api/health` runs `{ ping: 1 }` on Atlas; `scripts/indexes_and_explain.js` compares `COLLSCAN` vs. `IXSCAN` via `explain("executionStats")`. |

## 2. Non-Functional Requirements

| ID | Attribute | Target / Requirement |
| :--- | :--- | :--- |
| **NFR-01** | Performance | Indexed ride-feed and single-ride reads target **< 100 ms p95** server time locally / **< 250 ms p95** against Atlas M0; pagination avoids deep `skip()` via keyset cursors. |
| **NFR-02** | Scalability | `trip_history` and `active_pings` live in separate collections so `ride_posts` and `riders` documents never suffer unbounded array growth (staying well under MongoDB's 16 MB BSON limit). |
| **NFR-03** | Security | Passwords hashed with `bcrypt`; JWT signed with strong `JWT_SECRET` (expiring tokens); phone numbers omitted in public projections; Zod request validation; CORS restricted to `CLIENT_ORIGIN`; DB user uses `SCRAM-SHA-256`. |
| **NFR-04** | Reliability | Graceful `SIGINT`/`SIGTERM` shutdown drains HTTP server and closes the singleton `MongoClient`; Atlas server selection timeout (`serverSelectionTimeoutMS: 5000`) fails fast with `503`. |
| **NFR-05** | Usability | Responsive desktop + mobile layout; inline validation errors mapped from API `details[]`; loading skeletons, empty states, and accessible form labels. |
| **NFR-06** | Maintainability | Strict TypeScript (`strict: true`) on frontend; layered MVC backend (`config/`, `models/`, `controllers/`, `routes/`, `middleware/`); shared response envelope across all routes. |

## 3. CS304 Lab Traceability Matrix

| CS304 Lab | Lab Concept | Where Carrpool Implements It |
| :--- | :--- | :--- |
| **Lab 07** | Atlas M0 cluster, `SCRAM-SHA-256` user, Network Access, Compass inspection, flexible BSON docs | Cloud DB setup, `riders`/`ride_posts` polymorphic `vehicle` sub-docs |
| **Lab 08** | `insertOne`/`insertMany`, comparison/logical/`$all`, projection, `sort`/`limit`/`countDocuments`, `$set`/`$inc`/`$push` (`$each`)/`$pull`/`$addToSet`/`$unset`, `upsert`, `deleteOne`/`deleteMany` | Full `Ride` & `Rider` models + stop tags + `daily_route_stats` upsert + bulk cleanup |
| **Lab 09** | Embedded vs. referenced vs. hybrid, positional `$`, `$lookup` + `$unwind` | Embedded `stops` & bounded `requests` inside `ride_posts`; referenced `trip_history` & `active_pings`; positional `$` for request approval |
| **Lab 10** | `$match`, `$project`, `$group`, `$unwind`, `$addFields`, `$lookup`, `$facet`, `$map`/`$filter`, `$switch`/`$cond`, string ops, `$dateToString` | `/api/analytics/*` pipelines (dashboard, busiest stops, savings leaderboard, monthly report) |
| **Lab 11** | 10,000-doc `initializeUnorderedBulkOp()` seed, single/compound/multi-key/weighted text/unique/TTL/partial indexes, covered queries, `$indexStats`, `stats()` ratio `< 0.5`, `explain("executionStats")`, keyset pagination | `scripts/seed-benchmark-10k.js` + `scripts/indexes_and_explain.js` + keyset cursor feed |
| **Lab 12** | Native `mongodb` driver, singleton DB manager, `ping` health check, MVC layout, soft/hard delete, `$bucket`, `bulkWrite()`, `seed-data.js`, `test-api.js`, graceful shutdown | Complete `server/` Express 5 backend |