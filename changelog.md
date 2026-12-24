# Changelog

All notable changes to **Carrpool** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]
### Planned — v1.1.0 (Post-MVP)
- Recurring weekday ride templates (Mon–Fri auto-generation via `bulkWrite()`).
- In-app notification center for request approvals and trip reminders.
- Optional campus pickup map picker (Leaflet + GeoJSON `2dsphere` index on pickup points).

### Planned — v2.0.0
- University SSO / email OTP verification stored with TTL index.
- Real-time chat thread per approved ride via WebSockets.
- Admin moderation console for reported riders.

## [1.0.0] - 2026-12-24
### Added
- `server/`: Express 5 + native MongoDB driver REST API (auth, riders, rides, requests, pings, analytics, health) with atomic aggregation-pipeline seat approval, keyset pagination, contact masking and server-side women-only enforcement.
- `server/scripts/`: `seed-data.js`, `seed-benchmark-10k.js`, `indexes_and_explain.js`, `aggregations.js`, `test-api.js` (15 tests incl. concurrency race).
- `client/`: React 19 + TypeScript + Vite + Tailwind UI with all nine routes from the app-flow spec.
- Public `GET /api/analytics/public` endpoint for the landing counter.

## [1.0.0-spec] - 2026-12-24
### Added
- Product name finalized as **Carrpool** across all documentation, database names (`carrpool_db`), and repository paths.
- Initial Product Requirements Document (`docs/01_PRD.md`) and Software Requirements Document (`docs/02_SRD.md`).
- System Architecture & Monorepo structure (`docs/03_ARCHITECTURE.md`) using React 19, TypeScript 7, Vite 8, Express 5, and native MongoDB Node.js driver 8.
- Hybrid MongoDB schema definitions, TypeScript interfaces, indexing strategy, and aggregation pipelines (`docs/04_DATABASE_DESIGN.md`).
- REST API v1 contract with atomic seat-approval pipeline update and keyset cursor pagination (`docs/05_API_CONTRACT.md`).
- App flow diagram, React route map, and state transition machines (`docs/06_APP_FLOW.md`).
- Architecture Decision Records (ADRs), security checklist, QA test strategy, and developer runbook (`docs/07_ENGINEERING_GUIDE.md`).