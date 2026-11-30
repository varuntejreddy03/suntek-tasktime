# ⏱ Tasktime: Task & Time Tracker

Manage tasks, track time with a live start/stop timer, and see a daily productivity summary. Type tasks the way you think them ("follow up with designer") and let AI turn them into a clear title and description.

**Live demo:** Pending deployment.

**Test login:** `demo@tasktime.dev` / `Demo@12345`, or click **Try the demo account** on the login page. It has a week of sample data; you can also sign up your own account.

## Features

- **Auth**: sign up, log in and log out. Passwords are hashed with scrypt. Sessions are stored server-side and referenced by an httpOnly cookie, so logging out revokes the session immediately.
- **Data isolation**: every query is scoped to the logged-in user. Another user's task or log returns `404`, so nobody can tell whether it exists.
- **Tasks**: create, view, edit and delete tasks, set the status (Pending, In progress, Completed), filter by status.
- **AI task suggestions**: "Create with AI" rewrites rough input into a clear title and description through OpenRouter (`openai/gpt-4o-mini` by default). You can edit the suggestion before saving or use "Add as typed." If the AI is unavailable, the app falls back to a tidied version of your text.
- **Real-time time tracking**:
  - Start and stop each task, with a live `hh:mm:ss` timer on Focus, a timer dock on other pages, and elapsed time in the browser tab title.
  - The timer survives page refreshes.
  - Starting a task stops whatever else was running, and a database partial unique index guarantees at most one running timer per user.
  - Starting a pending task moves it to In progress. Completing a task stops its timer.
- **Time logs**: every session is stored. You can view all logs, filter them by task, add manual entries, edit start and end times, and delete entries. Total time is shown per task.
- **Daily summary** (in your local time zone):
  - total time tracked and the tasks worked on, with time and sessions for each
  - tasks completed today
  - tasks still in progress or pending
  - Sessions that cross midnight are split correctly.
- **Bonus**: a bar chart of hours per day for the last 7 days, plus the weekly total.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| Backend | Node.js, Express 5, TypeScript, Zod validation |
| Database | PostgreSQL with Prisma ORM |
| AI | OpenRouter chat completions with a JSON-schema response format |
| Deployment target | Render (one service for the API and the built frontend), Neon Postgres |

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
| POST | `/time-logs` | Manual entry `{taskId, startedAt, endedAt}` → 201 |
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
  src/api.test.ts       end-to-end tests
```

## Local development

Prerequisites: Node 22.22 or later and a PostgreSQL database (local, Docker or [Neon](https://neon.tech)).

```bash
# 1. Server
cd server
npm install
cp .env.example .env        # then fill in DATABASE_URL and OPENROUTER_API_KEY
npx prisma migrate dev      # creates tables
npm run seed                # optional: demo@tasktime.dev / Demo@12345
npm run dev                 # API on http://localhost:4000

# 2. Client (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173, proxies /api to :4000
```

Postgres via Docker: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tasktracker postgres:17-alpine`

Run the tests (they need a running database): `cd server && npm test`

The AI key is optional. Without one, the suggest endpoint returns the fallback.

## Deployment (Render + Neon)

1. Create a Neon project and copy its connection string.
2. On Render, choose **New → Blueprint** and point it at this repo. `render.yaml` defines the service.
3. Set `DATABASE_URL` in Render. Set `OPENROUTER_API_KEY` if you want to enable live AI suggestions.
4. Render runs `npm run build`, which builds the client and the server. On start, it runs `prisma migrate deploy`, then starts the server.
5. Seed the demo account once by running `cd server && DATABASE_URL=<neon url> npm run seed` from your machine.
6. Verify the deployed auth and timer flows, then replace the live demo status above with the deployed URL.

## AI usage

The development tools, prompts, and in-app AI prompt are documented in [AI_USAGE.md](AI_USAGE.md).
