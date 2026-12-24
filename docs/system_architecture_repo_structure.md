# Carrpool — System Architecture & Repository Structure

## 1. Tech Stack

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| **Runtime** | Node.js | `26.13.1` Active LTS |
| **Frontend** | React + TypeScript + Vite | React `19.3.1` · TypeScript `7.1.2` · Vite `8.4.5` |
| **Styling & Client Data** | Tailwind CSS, React Router, TanStack Query, Zod | Shared client/server schema alignment |
| **Backend API** | Express | Express `5.3.0` (auto-propagates rejected async promises to error middleware) |
| **Database Driver** | Official `mongodb` Node.js driver | `8.0.0` (omits deprecated `useNewUrlParser` & `useUnifiedTopology` flags) |
| **Database** | MongoDB Atlas | M0 Sandbox (`carrpool_db`); local Docker MongoDB optional for CI tests |
| **Auth & Validation** | `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors` | Standard Express security middleware + auth rate limiter |

## 2. High-Level Architecture Diagram

```text
+-----------------------------------+        HTTPS / JSON        +----------------------------------------+
|       Browser (Desktop/Mobile)    | <------------------------> |         Express 5 REST API             |
|   React 19 + TypeScript + Vite 8  |     Authorization: JWT     |           (Node.js 26 LTS)             |
|                                   |                            |                                        |
|  - Pages / Route Guards           |                            |  Routes -> Middleware (Auth, Zod, RL)  |
|  - TanStack Query API Client      |                            |     -> Controllers -> Models           |
|  - Shared Zod / TS Contracts      |                            |     -> Singleton Database Client       |
+-----------------------------------+                            +-------------------+--------------------+
                                                                                     |
                                                                      mongodb+srv:// | (TLS, SCRAM-SHA-256)
                                                                                     v
                                                                 +----------------------------------------+
                                                                 |      MongoDB Atlas (M0 Cluster)        |
                                                                 |            db: carrpool_db             |
                                                                 |                                        |
                                                                 |  riders | ride_posts | trip_history    |
                                                                 |  active_pings (TTL)  | daily_stats     |
                                                                 +----------------------------------------+
                                                                                     ^
                                                                                     | Inspection & Benchmarks
                                                                 +-------------------+--------------------+
                                                                 |  MongoDB Compass + Performance Advisor |
                                                                 |  scripts/indexes_and_explain.js        |
                                                                 +----------------------------------------+
```

## 3. Monorepo Folder Structure

```text
carrpool/
├── client/                              # React 19 + TypeScript + Vite 8
│   ├── src/
│   │   ├── api/                         # Typed fetch wrapper + endpoint hooks
│   │   ├── components/                  # RideCard, StopChips, RequestModal, FilterBar, Layout
│   │   ├── context/                     # AuthContext (JWT, rider profile)
│   │   ├── pages/                       # Landing, Auth, RideFeed, PostRide, RideDetail, Pings, Analytics, Profile
│   │   ├── types/                       # TS interfaces mirroring API contracts
│   │   ├── utils/                       # Formatters (PKR fare, departure labels)
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── tsconfig.json
│   └── package.json
├── server/                              # Express 5 + native mongodb driver (Lab 12 MVC)
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js              # Singleton MongoClient + ping healthCheck()
│   │   │   └── env.js                   # Fail-fast env validation with Zod
│   │   ├── middleware/
│   │   │   ├── auth.js                  # JWT verification + role guard
│   │   │   ├── validate.js              # Zod body/query/params validator
│   │   │   └── errorHandler.js          # Centralized Express 5 error mapper
│   │   ├── models/
│   │   │   ├── Rider.js
│   │   │   ├── RidePost.js
│   │   │   ├── TripHistory.js
│   │   │   ├── ActivePing.js
│   │   │   └── Analytics.js
│   │   ├── controllers/                 # Thin HTTP handlers delegating to models
│   │   ├── routes/                      # auth, riders, rides, pings, analytics, health
│   │   └── app.js                       # Express app + graceful SIGINT/SIGTERM shutdown
│   ├── scripts/
│   │   ├── seed-data.js                 # Realistic campus seed (25 riders, 60 rides, 40 trips)
│   │   ├── seed-benchmark-10k.js        # 10,000+ docs via initializeUnorderedBulkOp()
│   │   ├── indexes_and_explain.js       # Creates all indexes + logs COLLSCAN vs IXSCAN tables
│   │   ├── aggregations.js              # Standalone CS304 Lab 10 pipelines with sample output
│   │   └── test-api.js                  # End-to-end CRUD + concurrency overbooking test
│   ├── .env.example
│   └── package.json
├── docs/                                # Software engineering documentation pack
├── CHANGELOG.md
└── README.md
```