# Carrpool — Campus Commute & Carpool Matcher

Campus-only carpooling: students publish daily rides, passengers filter and request seats, and drivers approve them **atomically** (zero double-booking). Built for CS304 (Labs 07–12): React 19 + TypeScript + Vite · Express 5 · native MongoDB Node.js driver.

Specs live in [`docs/`](docs/). See [`changelog.md`](changelog.md) for release notes.

## Quick start (no Atlas needed)

Requires Node 22+.

```bash
cd server && npm install && npm run dev      # API on :4000 with a seeded in-memory MongoDB
cd client && npm install && npm run dev      # UI on :5173
```

`server/.env` (git-ignored) is pre-set for local use: `USE_MEMORY_DB=true`, `SEED_ON_START=true`.
Demo login: `ali.raza@uitu.edu.pk` / `Password123!` (all seeded users share that password; `admin.user@uitu.edu.pk` is an admin).

### Using MongoDB Atlas
Copy `server/.env.example` to `server/.env`, set `MONGODB_URI`, a 64-char `JWT_SECRET`, `USE_MEMORY_DB=false`, then `npm run seed`.

## Scripts (`server/`)

| Command | Purpose |
| :-- | :-- |
| `npm run dev` / `start` | Run the API (graceful SIGINT/SIGTERM shutdown) |
| `npm run seed` | 25 riders, 60 upcoming rides, 40 completed trips, pings, daily stats |
| `npm run seed:10k` | 10,000 rides via `initializeUnorderedBulkOp()` |
| `npm run indexes` | Create all indexes, print COLLSCAN vs IXSCAN `explain()` tables, `$indexStats` |
| `npm run aggregations` | Lab 10 pipelines with sample output |
| `npm run test:api` | End-to-end suite incl. 10-way concurrent approval race (self-contained, in-memory DB) |

Client: `npm run build` (typecheck + Vite build).

## Verified results

* **API suite:** 15/15 passing, including the race test (10 parallel approvals on 1 seat → exactly one `200`, nine `409 NO_SEATS_LEFT`, final `seats_available = 0`, `status = "full"`).
* **Index benchmark (10,000 `ride_posts`, local MongoDB):**

| Query | Before | After | Docs examined (before → after) |
| :-- | :-- | :-- | :-- |
| Feed: status + area + time range | COLLSCAN | IXSCAN | 10000 → 162 (ratio 1.0) |
| Keyset page (open, seats>0) | COLLSCAN | IXSCAN (partial) | 10000 → 10 |
| Multikey stop lookup | COLLSCAN | IXSCAN | 10000 → 1430 (ratio 1.0) |
| Weighted `$text` search | no text index (error) | TEXT/IXSCAN | — → 2501 |
| Covered listing preview | COLLSCAN | IXSCAN covered | 10000 → **0** |

Re-run `npm run indexes` for current numbers.

## API examples

```bash
TOKEN=$(curl -s localhost:4000/api/auth/login -H 'content-type: application/json' \
  -d '{"university_email":"ali.raza@uitu.edu.pk","password":"Password123!"}' | jq -r .data.token)
curl -s "localhost:4000/api/rides?pickup_area=Gulshan-e-Iqbal&stop=Nipa&limit=5" -H "authorization: Bearer $TOKEN"
curl -s -X PATCH localhost:4000/api/rides/<id>/requests/<requestId> -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"action":"approved"}'
```

## Implementation notes / deviations from the spec

* Added public `GET /api/analytics/public` (aggregate counters only) for the landing-page savings counter.
* `GET /api/rides?q=` returns text-score ranked results without cursor paging (keyset paging is used for all other queries).
* `estimated_solo_fare_pkr` is modelled as `fare × 3.75` (rounded to PKR 10), calibrated to the spec example (200 → 750).
* Women-only rides are hidden from male riders; only female drivers may create them.
* Backend is ES modules; routes/controllers/middleware are consolidated into a few files per layer.
