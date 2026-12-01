import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../db";
import { HttpError } from "../../middleware";
import { overlaps } from "../../lib/time";
import { findOwnTask } from "../tasks/tasks.controller";

const withTask = { task: { select: { id: true, title: true, status: true } } } as const;
const timestamp = z.iso.datetime({ offset: true }).pipe(z.coerce.date());

const listQuery = z
  .object({ taskId: z.string().optional(), from: timestamp.optional(), to: timestamp.optional() })
  .refine(({ from, to }) => !from || !to || to > from, { message: "End must be after start", path: ["to"] });
const createSchema = z
  .object({ taskId: z.string().min(1), startedAt: timestamp, endedAt: timestamp })
  .refine((d) => d.endedAt > d.startedAt, { message: "End must be after start", path: ["endedAt"] })
  .refine((d) => d.endedAt.getTime() <= Date.now() + 60_000, { message: "End can't be in the future", path: ["endedAt"] });
const updateSchema = z
  .object({ startedAt: timestamp.optional(), endedAt: timestamp.optional() })
  .refine((d) => d.startedAt || d.endedAt, "Nothing to update");

/**
 * 409 if [startedAt, endedAt) overlaps another of the user's logs, so the same minute is never counted twice.
 * A running log (endedAt null) counts as running until now.
 */
async function assertNoOverlap(userId: string, startedAt: Date, endedAt: Date | null, exceptId?: string) {
  // ponytail: app-level check; a Postgres exclusion constraint on tstzrange would also close the race between two writes.
  const clash = await prisma.timeLog.findFirst({
    where: { userId, ...(exceptId && { id: { not: exceptId } }), ...overlaps(startedAt, endedAt ?? undefined) },
    include: withTask,
  });
  if (clash) throw new HttpError(409, `Overlaps another time entry on “${clash.task.title}”`);
}

async function findOwnLog(userId: string, id: string) {
  const log = await prisma.timeLog.findFirst({ where: { id, userId } });
  if (!log) throw new HttpError(404, "Time log not found");
  return log;
}

export async function startTimer(req: Request<{ id: string }>, res: Response) {
  const task = await findOwnTask(req.userId, req.params.id);
  if (task.status === "COMPLETED") throw new HttpError(409, "Task is completed, reopen it to track time");

  const running = await prisma.timeLog.findFirst({ where: { userId: req.userId, endedAt: null }, include: withTask });
  if (running?.taskId === task.id) {
    res.json({ timeLog: running });
    return;
  }

  const now = new Date();
  // Starting a task stops whatever else was running. The partial unique index on
  // (userId) WHERE endedAt IS NULL makes concurrent starts fail with 409 instead of double-tracking.
  const timeLog = await prisma.$transaction(async (tx) => {
    await tx.timeLog.updateMany({ where: { userId: req.userId, endedAt: null }, data: { endedAt: now } });
    if (task.status === "PENDING") await tx.task.update({ where: { id: task.id }, data: { status: "IN_PROGRESS" } });
    return tx.timeLog.create({ data: { userId: req.userId, taskId: task.id, startedAt: now }, include: withTask });
  });
  res.status(201).json({ timeLog });
}

export async function stopTimer(req: Request, res: Response) {
  const running = await prisma.timeLog.findFirst({ where: { userId: req.userId, endedAt: null } });
  if (!running) throw new HttpError(409, "No timer is running");
  const timeLog = await prisma.timeLog.update({ where: { id: running.id }, data: { endedAt: new Date() }, include: withTask });
  res.json({ timeLog });
}

export async function activeTimer(req: Request, res: Response) {
  const timeLog = await prisma.timeLog.findFirst({ where: { userId: req.userId, endedAt: null }, include: withTask });
  res.json({ timeLog });
}

export async function listTimeLogs(req: Request, res: Response) {
  const { taskId, from, to } = listQuery.parse(req.query);
  const timeLogs = await prisma.timeLog.findMany({
    where: { userId: req.userId, taskId, ...overlaps(from, to) },
    include: withTask,
    orderBy: { startedAt: "desc" },
  });
  res.json({ timeLogs });
}

export async function createTimeLog(req: Request, res: Response) {
  const data = createSchema.parse(req.body);
  await findOwnTask(req.userId, data.taskId);
  await assertNoOverlap(req.userId, data.startedAt, data.endedAt);
  const timeLog = await prisma.timeLog.create({ data: { ...data, userId: req.userId }, include: withTask });
  res.status(201).json({ timeLog });
}

export async function updateTimeLog(req: Request<{ id: string }>, res: Response) {
  const data = updateSchema.parse(req.body);
  const log = await findOwnLog(req.userId, req.params.id);
  const startedAt = data.startedAt ?? log.startedAt;
  const endedAt = data.endedAt ?? log.endedAt;
  if (endedAt && endedAt <= startedAt) throw new HttpError(400, "End must be after start");
  if ((endedAt ?? startedAt).getTime() > Date.now() + 60_000) throw new HttpError(400, "Time can't be in the future");
  await assertNoOverlap(req.userId, startedAt, endedAt, log.id);
  const timeLog = await prisma.timeLog.update({ where: { id: log.id }, data: { startedAt, endedAt }, include: withTask });
  res.json({ timeLog });
}

export async function deleteTimeLog(req: Request<{ id: string }>, res: Response) {
  const log = await findOwnLog(req.userId, req.params.id);
  await prisma.timeLog.delete({ where: { id: log.id } });
  res.status(204).end();
}
