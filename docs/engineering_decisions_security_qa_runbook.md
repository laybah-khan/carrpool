# Carrpool — ADRs, Security, QA Plan & Developer Runbook

## 1. Architecture Decision Records (ADRs)

| ADR | Decision | Context & Rationale | Consequence |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Native `mongodb` driver over Mongoose | Matches CS304 Lab 12, gives zero-abstraction control over aggregation pipelines, bulk ops, and `explain("executionStats")`, and avoids ORM overhead. | Manual Zod validation replaces Mongoose schemas; explicit `ObjectId` parsing required. |
| **ADR-002** | Hybrid schema (embed `requests`/`stops`, reference `trip_history`/`active_pings`) | Ride details and pending requests are always read together and bounded; completed trips and pings grow indefinitely or churn rapidly. | Zero 16 MB doc-growth risk while keeping single-ride reads to 1 round trip. |
| **ADR-003** | Single-document aggregation-pipeline update for seat approval | A read-then-write check risks double-booking under concurrent requests. Updating `seats_available`, `requests[]`, and `status` in one atomic `findOneAndUpdate` pipeline prevents race conditions without needing multi-doc transactions. | Slightly more verbose update pipeline; trivial to verify with concurrent integration test. |
| **ADR-004** | Keyset cursor pagination on `/api/rides` | Deep `skip()` scans and discards preceding docs (Lab 11 Exercise 2). Indexing `{ departure_time: 1, _id: 1 }` ensures constant-work pagination. | No arbitrary "Jump to Page 7" in main feed ("Load more" UX instead). |
| **ADR-005** | Omit legacy `useNewUrlParser` / `useUnifiedTopology` + adopt Express 5 | Connection flags from Lab 12 are removed in modern driver lines. Express 5 natively forwards rejected async promises to error middleware. | Clean startup with zero driver warnings. |

## 2. Security, Safety & Privacy Checklist
* **DB Credentials:** Atlas M0 user created with `SCRAM-SHA-256`; scoped to `readWrite` on `carrpool_db` only in production (never committed to Git).
* **Network Access:** `0.0.0.0/0` acceptable strictly during local university demo/testing per Lab 07 guidance; restrict to backend host egress IPs before public deployment.
* **Contact Masking:** `phone` and exact `plate` are omitted in MongoDB projections for `/api/rides` and `/api/riders/:id`; revealed solely inside `GET /api/rides/:id` when `caller` is the driver or an `approved` passenger.
* **Women-Only Enforcement:** Server validates `caller.gender === 'female'` before inserting a request on any `women_only: true` ride (never rely on frontend toggle alone).
* **NoSQL Injection Guard:** Zod strictly validates query strings, enums, and numeric ranges; never pass raw `req.body` or `req.query` directly into MongoDB filter objects.
* **Secrets & Transport:** `.env` git-ignored; `helmet()` enabled; `cors({ origin: env.CLIENT_ORIGIN })`; rate limit `/api/auth/*`.

## 3. Test Strategy & QA Plan

| Level | Tooling | Key Test Cases |
| :--- | :--- | :--- |
| **Unit** | Node test runner / Vitest | Zod schema edge cases (bike vs. car payload), cursor encode/decode, fare-saving math, error mapper |
| **API Integration** | `scripts/test-api.js` | Full lifecycle: health ping → register/login → invalid domain `400` → create/edit/search/`$text` → request → approve → complete → upsert stats → TTL ping creation → soft/hard delete |
| **Concurrency Race Test** | `Promise.all` burst (10 parallel approvals on 1 remaining seat) | Assert **exactly 1** returns `200`, **9** return `409 NO_SEATS_LEFT`, and final `seats_available === 0` with `status === "full"` |
| **Performance Regression** | `scripts/indexes_and_explain.js` | Seed 10,000+ rides (`initializeUnorderedBulkOp()`), capture `executionTimeMillis`, `totalDocsExamined`, and `stage` (`COLLSCAN` → `IXSCAN`) before/after indexes; confirm covered query reports `totalDocsExamined: 0` |
| **Frontend Checks** | `tsc --noEmit` + Vite build + mobile viewport pass | Zero TypeScript errors, loading/error/empty states, responsive 375px layout, masked phone visibility before vs. after approval |

## 4. Developer Runbook & Environment Config

### `server/.env.example`
```env
NODE_ENV=development
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<db-user>:<db-password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DATABASE_NAME=carrpool_db
ALLOWED_EMAIL_DOMAINS=uitu.edu.pk
JWT_SECRET=replace-with-64-char-random-hex
JWT_EXPIRES_IN=7d
```

### `client/.env.example`
```env
VITE_API_BASE_URL=http://localhost:4000/api
```

### `server/package.json` Scripts
```json
{
  "scripts": {
    "dev": "node --watch src/app.js",
    "start": "node src/app.js",
    "seed": "node scripts/seed-data.js",
    "seed:10k": "node scripts/seed-benchmark-10k.js",
    "indexes": "node scripts/indexes_and_explain.js",
    "test:api": "node scripts/test-api.js"
  }
}
```

### Recommended Build Sequence
1. **M1 — Atlas & DB Scripts:** Provision M0 cluster, run `seed-data.js`, `seed-benchmark-10k.js`, and `indexes_and_explain.js` (capture Compass & Performance Advisor screenshots).
2. **M2 — Express API Core:** Auth, `riders`, `rides` CRUD, atomic request approval, `active_pings` TTL, `trip_history` completion, and `/analytics/*`. Verify with `test-api.js`.
3. **M3 — React + TS UI:** Auth screen, Ride Feed + FilterBar + cursor loading, Post Ride form, Ride Detail request/approval UI, Pings board, and Analytics charts.
4. **M4 — Polish & Packaging:** Update `README.md` with API curl examples, benchmark before/after table, and Compass screenshots; bump `CHANGELOG.md` from `1.0.0-spec` to `1.0.0`.