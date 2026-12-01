# Tasktime

[![CI / CD](https://github.com/varuntejreddy03/suntek-tasktime/actions/workflows/ci.yml/badge.svg)](https://github.com/varuntejreddy03/suntek-tasktime/actions/workflows/ci.yml)

Manage tasks, track time with a live start/stop timer, and see a daily productivity summary. Type tasks the way you think them ("follow up with designer") and let AI turn them into a clear title and description.

- **Live app** — [suntek.varuntej.in](https://suntek.varuntej.in)
- **API health** — [suntek.varuntej.in/api/health](https://suntek.varuntej.in/api/health)
- **Reviewer access** — Select **Try the demo account** to explore sample tasks and time logs, or create an account for a separate workspace. The demo login is `demo@tasktime.dev` / `Demo@12345`. Demo data resets to the same sample week on the first demo login each day.

![Tasktime demo: create a task with AI, start the timer, mark a task done, view the daily summary](docs/demo.gif)

## Features

- **Auth**: sign up, log in and log out. Passwords are hashed with scrypt. Sessions are stored server-side and referenced by an httpOnly cookie, so logging out revokes the session immediately.
- **Data isolation**: every query is scoped to the logged-in user. Another user's task or log returns `404`, so nobody can tell whether it exists.
- **Tasks**: create, view, edit and delete tasks, set the status (Pending, In progress, Completed), filter by status.
- **AI task suggestions**: "Create with AI" rewrites rough input into a clear title and description through OpenRouter’s free-model router (`openrouter/free`). You can edit the suggestion before saving or use "Add as typed." If the AI is unavailable, the app falls back to a tidied version of your text.
- **Real-time time tracking**:
  - Start and stop each task, with a live `hh:mm:ss` timer on Focus, a timer dock on other pages, and elapsed time in the browser tab title.
  - The timer survives page refreshes.
  - Starting a task stops whatever else was running, and a database partial unique index guarantees at most one running timer per user.
  - Starting a pending task moves it to In progress. Completing a task stops its timer.
- **Time logs**: every session is stored. You can view all logs, filter them by task, add manual entries, edit start and end times, and delete entries. Entries can't overlap (409), so no minute is counted twice. Per-task totals are summed in PostgreSQL.
- **Daily summary** (in your local time zone):
  - total time tracked and the tasks worked on, with time and sessions for each
  - tasks completed today
  - tasks still in progress or pending
  - Sessions that cross midnight are split correctly.
- **Bonus**: a bar chart of hours per day for the last 7 days, plus the weekly total.
- **Self-resetting demo**: the first demo login after midnight (server time) rebuilds the demo account from `server/src/lib/demo.ts`, so reviewers never see another reviewer's leftovers. It runs at login rather than on a cron, so it works even if the server was asleep.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| Backend | Node.js, Express 5, TypeScript, Zod validation |
| Database | PostgreSQL with Prisma ORM |
| AI | OpenRouter chat completions with a JSON-schema response format |
| Live deployment | Ubuntu VPS, Docker Compose, Nginx, Traefik |

## Architecture

Nginx serves the React app and forwards `/api` on the same domain, so the session cookie is first-party: no CORS and no cross-site cookie issues. Only the API talks to the database and to OpenRouter.

```mermaid
flowchart TB
    browser["<b>Browser</b><br/>React + Vite<br/>ticks the live timer every second"]
    traefik["<b>Traefik</b> (existing proxy)<br/>HTTPS for suntek.varuntej.in"]
    openrouter["<b>OpenRouter</b><br/>AI task suggestions<br/>15 s timeout, then fallback"]

    subgraph vps["VPS · Docker Compose"]
        nginx["<b>Nginx</b> · web container<br/>serves the React build"]
        api["<b>Express 5 API</b> · api container<br/>auth, Zod validation, timers, summaries"]
        db[("<b>PostgreSQL 16</b> · db container<br/>users, sessions, tasks, time logs")]
    end

    browser -- HTTPS --> traefik
    traefik -- HTTP --> nginx
    nginx -- "/api/*" --> api
    api -- Prisma --> db
    api -- HTTPS --> openrouter

    classDef accent fill:#e1f2e9,stroke:#11634d,stroke-width:2px,color:#162723
    class nginx accent
```

### Request flow: starting a timer

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as Express API
    participant D as PostgreSQL
    B->>A: POST /api/tasks/:id/timer/start (session cookie)
    A->>D: Find session by token hash
    A->>D: Find task WHERE id AND userId
    alt Task not found or not yours
        A-->>B: 404 Task not found
    else Task found
        A->>D: Transaction: close any open log, set task In progress, insert log (startedAt = now)
        Note over D: Partial unique index:<br/>one open log per user
        A-->>B: 201 with the time log
        B->>B: Show now − startedAt, tick every second
    end
```

## API

All routes are under `/api`. Health, signup, login, and logout are public. The remaining routes require a session cookie.

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Service health check |
| POST | `/auth/signup` | `{name, email, password}` → 201, sets cookie. 409 if the email exists |
| POST | `/auth/login` | `{email, password}` → 200. 401 for invalid credentials. Rate-limited |
| POST | `/auth/logout` | 204, deletes the session |
| GET | `/auth/me` | Current user |
| GET | `/tasks?status=` | Your tasks with `totalSeconds` |
| POST | `/tasks` | `{title, description?, status?}` → 201 |
| POST | `/tasks/suggest` | `{input}` → `{suggestion: {title, description, source}}` |
| GET / PATCH / DELETE | `/tasks/:id` | 404 if it isn't yours. Delete → 204 (its logs are removed too) |
| POST | `/tasks/:id/timer/start` | 201 for a new session, 200 if this task is already running, or 409 if it is completed |
| POST | `/timer/stop` | Stops the running timer. 409 if none is running |
| GET | `/timer/active` | The running time log, or `null` |
| GET | `/time-logs?taskId=&from=&to=` | Logs, newest first. Optional dates are ISO 8601 timestamps |
| POST | `/time-logs` | Manual entry `{taskId, startedAt, endedAt}` → 201. 409 if it overlaps another entry |
| PATCH / DELETE | `/time-logs/:id` | Edit or delete a log |
| GET | `/summary?from=&to=` | Daily summary for any window up to 31 days |

Errors are JSON: `{"error": "..."}`. Validation failures return `400` with an `issues` array. Other status codes used: `401` unauthenticated, `404` not found or not yours, `409` conflict, `429` rate limit.

## Project structure

```
client/                 React app
  src/pages/            AuthPage, TasksPage, TimeLogsPage, TodayPage
  src/api.ts            fetch wrapper + types
  src/lib.ts            timer hook, time formatting helpers
server/
  prisma/schema.prisma  User, Session, Task, TimeLog
  prisma/migrations/    includes the one-running-timer partial index
  prisma/seed.ts        demo account
  src/app.ts            Express app, route mounting, static client
  src/middleware.ts     requireAuth, error handler
  src/modules/          auth, tasks, timeLogs, summary (routes + controllers)
  src/lib/              password/session helpers, AI client, time math
  src/api.test.ts       end-to-end tests (6): auth, isolation, timer, overlaps, midnight split, demo reset, AI fallback
```

## Local development

Prerequisites: Node 22.22 or later and a PostgreSQL database (local, Docker or [Neon](https://neon.tech)).

```bash
# 1. Server
cd server
npm ci
cp .env.example .env        # set DATABASE_URL and optionally OPENROUTER_API_KEY
npx prisma migrate dev      # applies database migrations
npm run seed                # optional: demo@tasktime.dev / Demo@12345
npm run dev                 # API on http://localhost:4000

# 2. Client (from the repo root in a second terminal)
cd client
npm ci
npm run dev                 # http://localhost:5173, proxies /api to :4000
```

Postgres via Docker: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tasktracker postgres:17-alpine`

From the repository root, run `npm test --prefix server` for the API integration tests and `npm run build` for a production build. The tests use the database from `server/.env`.

The AI key is optional. Without one, the suggest endpoint returns the fallback.

## Deployment

Every push to `main` deploys automatically through GitHub Actions ([ci.yml](.github/workflows/ci.yml)). Only a tested, healthy build stays live:

```mermaid
flowchart TB
    push([Push to main]) --> build["<b>Build and test</b><br/>temporary Postgres, migrations, API tests"]
    build --> pass{Tests pass?}
    pass -- no --> stop["<b>Stop</b>: nothing deployed<br/>pull requests also stop here"]
    pass -- yes --> ssh["<b>SSH with the locked deploy key</b><br/>can only run tasktime-deploy &lt;sha&gt;"]
    ssh --> rebuild["<b>Download that commit</b><br/>rebuild api + web, database keeps running"]
    rebuild --> healthy{Healthy?}
    healthy -- no --> rollback["<b>Roll back</b><br/>previous code restored, job fails"]
    healthy -- yes --> smoke["<b>Smoke test the live site</b><br/>health, frontend, demo login"]

    classDef accent fill:#e1f2e9,stroke:#11634d,stroke-width:2px,color:#162723
    classDef bad fill:#fdecec,stroke:#b42318,color:#162723
    class smoke accent
    class stop,rollback bad
```

1. **Build and test**: build the frontend and API, apply migrations to a temporary PostgreSQL, and run the integration tests. Pull requests stop here.
2. **Deploy**: SSH to the VPS with a deploy key that is restricted on the server to [`deploy/tasktime-deploy.sh`](deploy/tasktime-deploy.sh). The key cannot open a shell; it can only ask for one commit to be deployed. The script downloads exactly that commit, swaps in `client/` and `server/`, and rebuilds only the `api` and `web` containers while the database keeps running. If the new containers don't pass their health checks, it restores the previous code.
3. **Smoke test**: check `/api/health`, the frontend, and the demo login on the live URL.

The server's own config (Compose, Dockerfile, Nginx, Traefik route) is versioned in [`deploy/vps/`](deploy/vps/README.md) with steps to rebuild the server from scratch.

Deploys run one at a time, and the server's host key is pinned. Secrets (`VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`, `VPS_HOST`) live in GitHub; the database password and OpenRouter key stay on the VPS.

The live app runs on an Ubuntu VPS. Docker Compose runs Nginx, Express, and PostgreSQL. Traefik terminates HTTPS for `suntek.varuntej.in`. Nginx proxies `/api` requests to Express so session cookies stay same-origin. Prisma applies migrations before the API starts, and PostgreSQL stays on the private Compose network.

## AI usage

The development tools, prompts, and in-app AI prompt are documented in [AI_USAGE.md](AI_USAGE.md).
