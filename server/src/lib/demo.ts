import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "./auth";

// Public test account, listed in the README and behind the "Try the demo account" button.
export const DEMO = { email: "demo@tasktime.dev", password: "Demo@12345", name: "Demo User" };

const at = (daysAgo: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
};

/** Deletes the demo user (tasks, logs and sessions cascade) and recreates it with a week of sample data. */
export async function resetDemo(prisma: PrismaClient) {
  const now = new Date();
  const notAfterNow = (d: Date) => (d > now ? now : d);

  await prisma.user.deleteMany({ where: { email: DEMO.email } });
  const user = await prisma.user.create({
    data: { email: DEMO.email, name: DEMO.name, passwordHash: await hashPassword(DEMO.password) },
  });

  const tasks = [
    { title: "Follow Up With UI Designer", description: "Message the designer to confirm when the dashboard wireframes will be ready.", status: "COMPLETED", completedAt: notAfterNow(at(0, 10, 30)) },
    { title: "Fix Login Redirect Bug", description: "Users land on a blank page after login on Safari; reproduce and fix the redirect.", status: "IN_PROGRESS" },
    { title: "Write API Documentation", description: "Document every task and time-log endpoint with example requests and responses.", status: "IN_PROGRESS" },
    { title: "Prepare Sprint Demo", description: "Put together a 5-minute walkthrough of this sprint's features for Friday.", status: "PENDING" },
    { title: "Review Pull Requests", description: "Go through the open PRs and leave review comments.", status: "COMPLETED", completedAt: at(2, 17) },
  ] as const;

  const created = [];
  for (const t of tasks) created.push(await prisma.task.create({ data: { ...t, userId: user.id } }));
  const [designer, bug, docs, , prs] = created;

  const logs: [string, Date, Date][] = [
    [prs.id, at(6, 9), at(6, 11, 15)],
    [docs.id, at(5, 14), at(5, 16, 40)],
    [bug.id, at(4, 10), at(4, 12, 30)],
    [docs.id, at(3, 9, 30), at(3, 10, 45)],
    [prs.id, at(2, 15), at(2, 17)],
    [bug.id, at(1, 11), at(1, 13, 20)],
    [docs.id, at(1, 15), at(1, 16, 10)],
    [designer.id, at(0, 9, 45), at(0, 10, 30)],
  ];
  await prisma.timeLog.createMany({
    data: logs
      .filter(([, start]) => start < now)
      .map(([taskId, startedAt, endedAt]) => ({ userId: user.id, taskId, startedAt, endedAt: notAfterNow(endedAt) })),
  });
  return user;
}

let pending: Promise<unknown> | null = null;

/**
 * Nightly reset without a scheduler: the first demo login after midnight (server time) rebuilds
 * the account, so reviewers always start from clean sample data even if the server was asleep.
 */
export async function resetDemoIfStale(prisma: PrismaClient) {
  const user = await prisma.user.findUnique({ where: { email: DEMO.email }, select: { createdAt: true } });
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (user && user.createdAt >= midnight) return;
  // ponytail: in-process lock; fine for one API instance, use a DB advisory lock if you scale out.
  pending ??= resetDemo(prisma).finally(() => (pending = null));
  await pending;
}
