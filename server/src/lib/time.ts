// Seconds of a time log that fall inside [from, to). A running log (end = null) counts up to `now`.
export function clippedSeconds(start: Date, end: Date | null, from: Date, to: Date, now = new Date()) {
  const s = Math.max(start.getTime(), from.getTime());
  const e = Math.min((end ?? now).getTime(), to.getTime());
  return Math.max(0, Math.round((e - s) / 1000));
}

// Prisma `where` for logs that overlap [from, to).
export const overlaps = (from?: Date, to?: Date) => ({
  ...(to && { startedAt: { lt: to } }),
  ...(from && { OR: [{ endedAt: null }, { endedAt: { gt: from } }] }),
});
