import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../db";
import { clippedSeconds, overlaps } from "../../lib/time";

const DAY_MS = 24 * 60 * 60 * 1000;

// The browser sends its own local midnight..midnight, so "today" follows the user's time zone.
const summaryQuery = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((q) => q.to > q.from, { message: "`to` must be after `from`", path: ["to"] })
  .refine((q) => q.to.getTime() - q.from.getTime() <= 31 * DAY_MS, { message: "Range can be at most 31 days", path: ["to"] });

const taskFields = { id: true, title: true, status: true } as const;

export async function getSummary(req: Request, res: Response) {
  const { from, to } = summaryQuery.parse(req.query);
  const userId = req.userId;
  const now = new Date();

  const [logs, completed, open] = await Promise.all([
    prisma.timeLog.findMany({ where: { userId, ...overlaps(from, to) }, include: { task: { select: taskFields } } }),
    prisma.task.findMany({
      where: { userId, status: "COMPLETED", completedAt: { gte: from, lt: to } },
      select: { ...taskFields, completedAt: true },
      orderBy: { completedAt: "desc" },
    }),
    prisma.task.findMany({
      where: { userId, status: { in: ["PENDING", "IN_PROGRESS"] } },
      select: taskFields,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  const perTask = new Map<string, { task: (typeof logs)[number]["task"]; seconds: number; sessions: number }>();
  for (const log of logs) {
    const entry = perTask.get(log.taskId) ?? { task: log.task, seconds: 0, sessions: 0 };
    entry.seconds += clippedSeconds(log.startedAt, log.endedAt, from, to, now);
    entry.sessions += 1;
    perTask.set(log.taskId, entry);
  }
  const workedOn = [...perTask.values()].sort((a, b) => b.seconds - a.seconds);

  res.json({
    from,
    to,
    totalSeconds: workedOn.reduce((sum, t) => sum + t.seconds, 0),
    workedOn,
    completed,
    inProgress: open.filter((t) => t.status === "IN_PROGRESS"),
    pending: open.filter((t) => t.status === "PENDING"),
  });
}
