// End-to-end checks against a real Postgres (DATABASE_URL). Run: npm test
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "./app";
import { prisma } from "./db";
import { clippedSeconds } from "./lib/time";
import { DEMO } from "./lib/demo";
import { suggestTask } from "./lib/ai";

let server: Server;
let base = "";
const stamp = Date.now();
const emails = [`a${stamp}@test.dev`, `b${stamp}@test.dev`];

async function signup(email: string) {
  const res = await fetch(`${base}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Tester", email, password: "password123" }),
  });
  assert.equal(res.status, 201);
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return (path: string, init: RequestInit = {}) =>
    fetch(`${base}/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", Cookie: cookie, ...init.headers },
    });
}

before(async () => {
  server = app.listen(0);
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
  server.close();
});

test("clippedSeconds splits a session across the window edge", () => {
  const from = new Date("2026-12-01T00:00:00Z");
  const to = new Date("2026-12-02T00:00:00Z");
  // 23:00 → 01:00 counts one hour on each side of midnight
  assert.equal(clippedSeconds(new Date("2026-11-30T23:00:00Z"), new Date("2026-12-01T01:00:00Z"), from, to), 3600);
  assert.equal(clippedSeconds(new Date("2026-12-01T23:00:00Z"), new Date("2026-12-02T01:00:00Z"), from, to), 3600);
  // running log counts up to now
  assert.equal(clippedSeconds(new Date("2026-12-01T10:00:00Z"), null, from, to, new Date("2026-12-01T10:30:00Z")), 1800);
  // entirely outside
  assert.equal(clippedSeconds(new Date("2026-11-29T10:00:00Z"), new Date("2026-11-29T11:00:00Z"), from, to), 0);
});

test("auth, isolation, timer and summary", async () => {
  const anon = await fetch(`${base}/api/tasks`);
  assert.equal(anon.status, 401);

  const alice = await signup(emails[0]);
  const bob = await signup(emails[1]);

  const bad = await alice("/tasks", { method: "POST", body: JSON.stringify({ title: "" }) });
  assert.equal(bad.status, 400);

  const created = await alice("/tasks", { method: "POST", body: JSON.stringify({ title: "Write report" }) });
  assert.equal(created.status, 201);
  const { task } = await created.json();

  // Bob can't see, edit, delete or time Alice's task
  assert.equal((await bob(`/tasks/${task.id}`)).status, 404);
  assert.equal((await bob(`/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify({ title: "x" }) })).status, 404);
  assert.equal((await bob(`/tasks/${task.id}`, { method: "DELETE" })).status, 404);
  assert.equal((await bob(`/tasks/${task.id}/timer/start`, { method: "POST" })).status, 404);
  assert.deepEqual((await (await bob("/tasks")).json()).tasks, []);

  // Timer: start moves task to IN_PROGRESS, second task's start stops the first
  assert.equal((await alice(`/tasks/${task.id}/timer/start`, { method: "POST" })).status, 201);
  assert.equal((await (await alice(`/tasks/${task.id}`)).json()).task.status, "IN_PROGRESS");
  const other = (await (await alice("/tasks", { method: "POST", body: JSON.stringify({ title: "Other" }) })).json()).task;
  await alice(`/tasks/${other.id}/timer/start`, { method: "POST" });
  const logs = (await (await alice("/time-logs")).json()).timeLogs;
  assert.equal(logs.filter((l: { endedAt: string | null }) => l.endedAt === null).length, 1);
  assert.equal((await alice("/timer/stop", { method: "POST" })).status, 200);
  assert.equal((await alice("/timer/stop", { method: "POST" })).status, 409);

  // Completing sets completedAt; summary for today lists it
  await alice(`/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify({ status: "COMPLETED" }) });
  const from = new Date(Date.now() - 60_000).toISOString();
  const to = new Date(Date.now() + 60_000).toISOString();
  const summary = await (await alice(`/summary?from=${from}&to=${to}`)).json();
  assert.equal(summary.workedOn.length, 2);
  assert.deepEqual(summary.completed.map((t: { id: string }) => t.id), [task.id]);
  assert.equal((await bob(`/summary?from=${from}&to=${to}`).then((r) => r.json())).workedOn.length, 0);

  const log = logs[0];
  assert.equal((await bob(`/time-logs/${log.id}`, { method: "DELETE" })).status, 404);
  assert.equal((await alice(`/time-logs?from=${to}&to=${from}`)).status, 400);
  for (const body of [{ startedAt: null }, { endedAt: new Date(Date.now() + 600_000).toISOString() }]) {
    assert.equal((await alice(`/time-logs/${log.id}`, { method: "PATCH", body: JSON.stringify(body) })).status, 400);
  }

  // Logout kills the session server-side
  assert.equal((await alice("/auth/logout", { method: "POST" })).status, 204);
  assert.equal((await alice("/tasks")).status, 401);
});

test("demo account resets on the first login after midnight, not on every login", async () => {
  const login = () =>
    fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: DEMO.email, password: DEMO.password }),
    });
  const demoTasks = async () => prisma.task.findMany({ where: { user: { email: DEMO.email } }, select: { title: true } });

  assert.equal((await login()).status, 200);
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO.email } });

  // Fresh today: a reviewer's task survives the next login
  await prisma.task.create({ data: { userId: demo.id, title: "hlo" } });
  assert.equal((await login()).status, 200);
  assert.ok((await demoTasks()).some((t) => t.title === "hlo"));

  // Seeded yesterday: next login rebuilds the sample data
  await prisma.user.update({ where: { id: demo.id }, data: { createdAt: new Date(Date.now() - 86_400_000 * 2) } });
  assert.equal((await login()).status, 200);
  const titles = (await demoTasks()).map((t) => t.title);
  assert.ok(!titles.includes("hlo"));
  assert.equal(titles.length, 5);
});

test("every protected route rejects requests without a session", async () => {
  const routes: [string, string][] = [
    ["GET", "/auth/me"], ["GET", "/tasks"], ["POST", "/tasks"], ["POST", "/tasks/suggest"],
    ["GET", "/tasks/x"], ["PATCH", "/tasks/x"], ["DELETE", "/tasks/x"], ["POST", "/tasks/x/timer/start"],
    ["GET", "/timer/active"], ["POST", "/timer/stop"], ["GET", "/time-logs"], ["POST", "/time-logs"],
    ["PATCH", "/time-logs/x"], ["DELETE", "/time-logs/x"], ["GET", "/summary"],
  ];
  for (const [method, path] of routes) {
    const res = await fetch(`${base}/api${path}`, { method, headers: { "Content-Type": "application/json" }, body: method === "GET" ? undefined : "{}" });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
});

test("manual time entries can't overlap, and task totals are summed correctly", async () => {
  const email = `c${stamp}@test.dev`;
  emails.push(email);
  const carol = await signup(email);
  const { task } = await (await carol("/tasks", { method: "POST", body: JSON.stringify({ title: "Overlap check" }) })).json();
  const day = new Date(Date.now() - 86_400_000);
  const at = (h: number, m = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).toISOString();
  const entry = (start: string, end: string) =>
    carol("/time-logs", { method: "POST", body: JSON.stringify({ taskId: task.id, startedAt: start, endedAt: end }) });

  assert.equal((await entry(at(10), at(11))).status, 201);
  assert.equal((await entry(at(10, 30), at(11, 30))).status, 409); // overlaps the first
  assert.equal((await entry(at(9), at(12))).status, 409); // covers the first
  const second = await entry(at(11), at(12)); // touching is fine
  assert.equal(second.status, 201);

  const { timeLog } = await second.json();
  const moveInto = await carol(`/time-logs/${timeLog.id}`, { method: "PATCH", body: JSON.stringify({ startedAt: at(10, 45) }) });
  assert.equal(moveInto.status, 409);

  // Two non-overlapping hours → 7200 s, summed in SQL
  assert.equal((await (await carol(`/tasks/${task.id}`)).json()).task.totalSeconds, 7200);
});

test("AI suggestions fall back to the user's own text when no API key is set", async () => {
  const key = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  try {
    assert.deepEqual(await suggestTask("  follow   up with designer "), {
      title: "Follow up with designer",
      description: "",
      source: "fallback",
    });
  } finally {
    if (key !== undefined) process.env.OPENROUTER_API_KEY = key;
  }
});
