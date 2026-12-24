# Carrpool — Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product Name** | Carrpool (Campus Commute & Carpool Matcher) |
| **Document Version** | `1.0.0-spec` |
| **Date** | December 24, 2026 |
| **Author** | Laiba Khan (`24FA-053-CS`) |
| **Course Alignment** | CS304 — Advanced Database Management Systems (Labs 07–12) |
| **Tech Stack** | React 19 + TypeScript 7 + Vite 8 · Express 5 · MongoDB (Node.js Driver 8) |
| **Status** | Approved baseline for MVP implementation |

---

## 1. Problem Statement
University students commuting from the same residential corridors often travel solo via ride-hailing apps or personal vehicles, paying redundant fuel/fare costs and relying on disorganized WhatsApp threads where seat availability, timing, pickup stops, and cost splits quickly go stale.

## 2. Vision & Goals
Build a campus-only commute coordination platform powered by a flexible MongoDB schema where verified university riders can publish daily rides, browse matching routes with full-text and area filters, request/approve seats atomically (zero double-booking), post auto-expiring "leaving soon" pings, and view savings analytics.

* **Primary Goals:**
  1. Cut average daily matching time from manual group-chat scrolling to under 60 seconds using route/time/stop filters and live seat counts.
  2. Prevent seat overbooking under concurrent requests using atomic conditional MongoDB updates.
  3. Demonstrate every core CS304 MongoDB concept end-to-end (Atlas setup, full CRUD + array operators, hybrid schema design, aggregation pipelines, indexing + `explain()` benchmarks, and a native-driver Express REST API).
* **Non-Goals (v1.0 MVP):**
  * In-app payment processing / escrow wallets (cost splitting is logged as cash/transfer record only).
  * Turn-by-turn live GPS navigation or WebSocket live map tracking (pickup areas and ordered stop names handle matching in MVP).
  * Inter-city travel or non-university public sign-ups.
  * Native iOS/Android binaries (mobile-responsive web app only).

## 3. Target Personas

| Persona | Primary Need | Key Actions |
| :--- | :--- | :--- |
| **Daily Driver** (Student with car/bike) | Offset fuel cost by filling empty seats on a predictable route | Post ride with stops/fare/vehicle details, approve/reject requests, mark trip completed |
| **Daily Passenger** (Commuter without vehicle) | Find reliable, affordable, verified rides on time | Filter by pickup area/time/gender preference, request a seat, view live "leaving soon" pings |
| **Safety-Conscious Commuter** | Verify classmate identity before sharing contact info | Toggle `women_only` filter, rely on masked phone numbers until approval, rate riders post-trip |
| **Platform Admin / Evaluator** | Verify platform health, abuse handling, and DB performance | Review reported accounts, inspect `$facet` commute KPIs, run `explain()` index checks |

## 4. MVP Feature Scope & User Stories

| Priority | ID | User Story | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **P0** | US-01 | As a student, I can register/login with my university email so only verified peers access rides. | Rejects non-allowlisted domains with `400`; stores bcrypt-hashed password; returns signed JWT; enforces unique lowercase email. |
| **P0** | US-02 | As a driver, I can create, edit, and cancel a ride post with heterogeneous vehicle info (car/bike/van), stops, departure time, fare share, and seats. | Bike posts allow `spare_helmet` without requiring AC/trunk fields; car posts accept `has_ac` & `luggage_space`; soft-cancels preserve history. |
| **P0** | US-03 | As a passenger, I can search and filter open rides by pickup area, stop keyword, departure window, vehicle type, and `women_only` flag. | Uses compound/multi-key/weighted text indexes; hides full/cancelled rides unless queried explicitly; supports cursor/keyset pagination. |
| **P0** | US-04 | As a passenger, I can request a seat and withdraw a pending request. | Cannot request own ride, duplicate pending request on same ride, or join a full ride (`409 Conflict`). |
| **P0** | US-05 | As a driver, I can approve or reject a seat request without overbooking. | Approval decrements `seats_available` atomically **only if** `seats_available > 0`; concurrent second approval returns `409`; reveals contact info only once approved. |
| **P1** | US-06 | As a driver, I can complete a ride, recording settled split fares and updating rider savings/trip stats. | Transitions ride to `completed`, inserts `trip_history` record, increments aggregate counters via `upsert: true`. |
| **P1** | US-07 | As a driver/passenger, I can post a temporary "leaving in 15–30 mins" ping that auto-expires. | Stored in `active_pings` with MongoDB TTL index (`expireAfterSeconds`); removed automatically without a cron job. |
| **P1** | US-08 | As any signed-in user, I can view commute analytics (busiest pickup stops, fare buckets, monthly savings, top ride windows). | Served by `/api/analytics/*` backed by MongoDB `$facet`, `$unwind`, `$bucket`, `$lookup`, and `$dateToString` pipelines. |
| **P2** | US-09 | As a passenger, I can rate a completed ride (1–5) once per trip. | Upserts rating on `trip_history` participant slot; recalculates driver `avg_rating`. |

## 5. Success Metrics (MVP Targets)
* **Matching efficiency:** Median time from feed load to submitted seat request ≤ 60 seconds in user testing.
* **Booking correctness:** 0 overbooked seats across a 20-request concurrent approval stress test.
* **Query efficiency:** Target `totalDocsExamined` ratio ≤ 2:1 on indexed feed queries over a 10,000-document benchmark dataset, eliminating `COLLSCAN` on hot endpoints.
* **API reliability:** 100% pass rate on the automated `test-api.js` smoke/regression suite covering CRUD, auth, concurrency, TTL, and analytics.