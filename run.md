# Running Carrpool

All commands are for **Windows PowerShell** (they also work in bash unless noted). Requires **Node.js 22+** and npm.

## 1. Install dependencies (one time)

```powershell
cd server
npm install
cd ..\client
npm install
cd ..
```

## 2. Configure environment

`server/.env` already exists for local development (in-memory MongoDB, auto-seeded). If it is missing:

```powershell
cd server
Copy-Item .env.example .env
```

Then edit `server/.env`:

| Mode | Settings |
| :-- | :-- |
| **Local, no database install** | `MONGODB_URI=` (empty), `USE_MEMORY_DB=true`, `SEED_ON_START=true`, any `JWT_SECRET` of 16+ chars |
| **MongoDB Atlas / local MongoDB** | `MONGODB_URI=<your connection string>`, `USE_MEMORY_DB=false`, `SEED_ON_START=false`, a strong `JWT_SECRET` |

Optional client config (default already points to the local API):

```powershell
cd client
Copy-Item .env.example .env
```

## 3. Start the app (two terminals)

**Terminal 1 — API** (http://localhost:4000/api):

```powershell
cd server
npm run dev
```

**Terminal 2 — UI** (http://localhost:5173):

```powershell
cd client
npm run dev
```

Open http://localhost:5173. Demo login: `ali.raza@uitu.edu.pk` / `Password123!`
(all seeded users share this password; `admin.user@uitu.edu.pk` is an admin).

Check the API is up:

```powershell
curl http://localhost:4000/api/health
```

> With the in-memory database, data is wiped every time the server stops and re-seeded on next start.
> The first run downloads a MongoDB binary, so it can take a minute.

## 4. Server scripts (run from `server/`)

| Command | What it does |
| :-- | :-- |
| `npm start` | Run the API without file watching |
| `npm run seed` | Reset and seed riders, rides, trips, pings, daily stats |
| `npm run seed:10k` | Insert 10,000 benchmark rides (bulk insert) |
| `npm run indexes` | Create all indexes and print before/after `explain()` tables |
| `npm run aggregations` | Run the aggregation pipelines and print sample output |
| `npm run test:api` | End-to-end API tests including the concurrent seat-approval race (self-contained, uses its own in-memory DB) |

Note: with `USE_MEMORY_DB=true`, each script starts its own temporary database, so `seed` / `seed:10k` results do not persist for other commands. Use a real `MONGODB_URI` if you want them to persist.

## 5. Client scripts (run from `client/`)

| Command | What it does |
| :-- | :-- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run build` | Typecheck and production build into `client/dist` |
| `npm run preview` | Serve the production build locally |

## 6. Production-style run

```powershell
cd client
npm run build
npm run preview        # serves dist/ on http://localhost:4173

cd ..\server
$env:NODE_ENV="production"
npm start
```

For production set `CLIENT_ORIGIN` in `server/.env` to the UI's URL (for preview: `http://localhost:4173`), set `VITE_API_BASE_URL` in `client/.env` before building, and use a real `MONGODB_URI`.

## 7. Full verification (everything)

```powershell
cd server
npm run test:api
npm run indexes
npm run aggregations
cd ..\client
npm run build
```

## Troubleshooting

| Problem | Fix |
| :-- | :-- |
| `Invalid environment configuration` on start | `server/.env` missing or `JWT_SECRET` shorter than 16 chars |
| `MONGODB_URI is not set` | Set a URI, or set `USE_MEMORY_DB=true` |
| Port 4000 / 5173 in use | Change `PORT` in `server/.env` (and `VITE_API_BASE_URL` in `client/.env`), or stop the other process |
| UI shows "Cannot reach the Carrpool server" | Start the API first; check `CLIENT_ORIGIN` matches the UI URL |
| `npm install` network errors | Re-run it; the registry connection can drop |
