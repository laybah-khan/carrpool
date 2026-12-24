# Carrpool — App Flow & State Machines

## 1. End-to-End User Flow

```text
[Landing] --> [Register / Login] --> (University Email Validated?)
                                           |
                                          Yes
                                           v
                                  [Ride Feed / Dashboard]
                          /                  |                   \
                         v                   v                    v
                 [Post a Ride]       [Browse / Filter]     [Live Pings (TTL)]
                 (Vehicle form,      (Area, stop, $text,   (15-60 min alert,
                  stops, fare,        women_only, cursor)   auto-expires)
                  women_only)                |
                         |                   v
                         |            [Ride Detail]
                         |                   |
                         |            Request Seat ($push)
                         |                   |
                         v                   v
                  [Manage Requests] <--- Approve / Reject ---> (seats_available == 0 -> FULL)
                         |                 (Contact revealed
                         |                  ONLY if approved)
                         v
                  [Complete Ride] ---> Writes trip_history + upserts daily_route_stats
                         |
                         v
                [Rate Driver 1-5] ---> Updates riders.stats.avg_rating + Analytics Feed
```

## 2. Frontend Route Map (`react-router-dom`)

| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Overview & live campus savings counter preview |
| `/auth` | Public | Login / Register toggle (university email hint) |
| `/feed` | Protected | Ride search, filter bar, stop chips, cursor "Load more" |
| `/rides/new` | Protected | Create ride post (dynamic vehicle fields for car/bike/van) |
| `/rides/:id` | Protected | Ride detail, stop timeline, request/approval controls, masked contact reveal |
| `/my-rides` | Protected | Tabs: Driven · Requested · Completed History |
| `/pings` | Protected | Live expiring departure board (`active_pings`) |
| `/analytics` | Protected | KPI cards, fare brackets chart, busiest stops, savings leaderboard |
| `/profile` | Protected | Vehicle editor, home area, preferred times, phone visibility note |

## 3. State Transition Machines

### `ride_posts.status`

| Current State | Trigger | Next State | Guard / Side Effect |
| :--- | :--- | :--- | :--- |
| `draft` | Publish | `open` | `seats_available > 0`, future `departure_time` |
| `draft` | Delete (`?hard=true`) | *(removed)* | Hard `deleteOne` allowed only on drafts |
| `open` | Last seat approved | `full` | Atomic `seats_available: 0` transition |
| `open` / `full` | Driver cancels | `cancelled` | Soft delete (`is_active: false`, `deleted_at`) |
| `open` / `full` | Driver completes | `completed` | Writes `trip_history`; upserts `daily_route_stats` |
| `open` / `full` | `expire-stale` job | `expired` | `departure_time < now - grace_period` via `bulkWrite()` |
| `full` | Approved passenger withdraws | `open` | Atomic `$inc: { seats_available: 1 }` |

### `requests[].status`

```text
  pending --(driver approves, seats > 0)--> approved --(passenger withdraws before trip)--> withdrawn
     |                                         |
     |--(driver rejects)--> rejected           +--(ride completes)--> locked (copied to trip_history)
     |
     +--(passenger withdraws)--> withdrawn
```