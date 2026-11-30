import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../db";
import { HttpError } from "../../middleware";
import { suggestTask } from "../../lib/ai";

const status = z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]);
const title = z.string().trim().min(1, "Title is required").max(200);
const description = z.string().trim().max(2000);

const createSchema = z.object({ title, description: description.default(""), status: status.default("PENDING") });
const updateSchema = z
  .object({ title: title.optional(), description: description.optional(), status: status.optional() })
  .refine((d) => Object.keys(d).length > 0, "Nothing to update");
const listQuery = z.object({ status: status.optional() });
const suggestSchema = z.object({ input: z.string().trim().min(1, "Describe the task").max(500) });

export async function findOwnTask(userId: string, id: string) {
  // Filtering by userId means another user's task looks exactly like a missing one (404, not 403).
  const task = await prisma.task.findFirst({ where: { id, userId } });
  if (!task) throw new HttpError(404, "Task not found");
  return task;
}

// Seconds from finished logs per task; the client adds the live elapsed time of a running timer.
async function totalsFor(userId: string, taskId?: string) {
  const rows = await prisma.timeLog.findMany({
    where: { userId, endedAt: { not: null }, ...(taskId && { taskId }) },
    select: { taskId: true, startedAt: true, endedAt: true },
  });
  // ponytail: sums in JS; move to a SQL SUM if a user ever has tens of thousands of logs.
  const totals = new Map<string, number>();
  for (const r of rows) {
    totals.set(r.taskId, (totals.get(r.taskId) ?? 0) + (r.endedAt!.getTime() - r.startedAt.getTime()) / 1000);
  }
  return totals;
}

export async function listTasks(req: Request, res: Response) {
  const { status } = listQuery.parse(req.query);
  const [tasks, totals] = await Promise.all([
    prisma.task.findMany({ where: { userId: req.userId, status }, orderBy: { createdAt: "desc" } }),
    totalsFor(req.userId),
  ]);
  res.json({ tasks: tasks.map((t) => ({ ...t, totalSeconds: Math.round(totals.get(t.id) ?? 0) })) });
}

export async function getTask(req: Request<{ id: string }>, res: Response) {
  const task = await findOwnTask(req.userId, req.params.id);
  const totals = await totalsFor(req.userId, task.id);
  res.json({ task: { ...task, totalSeconds: Math.round(totals.get(task.id) ?? 0) } });
}

export async function createTask(req: Request, res: Response) {
  const data = createSchema.parse(req.body);
  const task = await prisma.task.create({
    data: { ...data, userId: req.userId, completedAt: data.status === "COMPLETED" ? new Date() : null },
  });
  res.status(201).json({ task: { ...task, totalSeconds: 0 } });
}

export async function updateTask(req: Request<{ id: string }>, res: Response) {
  const data = updateSchema.parse(req.body);
  const existing = await findOwnTask(req.userId, req.params.id);
  const completing = data.status === "COMPLETED" && existing.status !== "COMPLETED";
  const reopening = data.status && data.status !== "COMPLETED" && existing.status === "COMPLETED";

  const task = await prisma.$transaction(async (tx) => {
    // Completing a task stops its timer so no log keeps running against a finished task.
    if (completing) {
      await tx.timeLog.updateMany({ where: { taskId: existing.id, endedAt: null }, data: { endedAt: new Date() } });
    }
    return tx.task.update({
      where: { id: existing.id },
      data: { ...data, ...(completing && { completedAt: new Date() }), ...(reopening && { completedAt: null }) },
    });
  });
  const totals = await totalsFor(req.userId, task.id);
  res.json({ task: { ...task, totalSeconds: Math.round(totals.get(task.id) ?? 0) } });
}

export async function deleteTask(req: Request<{ id: string }>, res: Response) {
  const task = await findOwnTask(req.userId, req.params.id);
  await prisma.task.delete({ where: { id: task.id } });
  res.status(204).end();
}

export async function suggest(req: Request, res: Response) {
  const { input } = suggestSchema.parse(req.body);
  res.json({ suggestion: await suggestTask(input) });
}
