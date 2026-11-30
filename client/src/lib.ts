import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type TimeLog } from "./api";

/** Current time, re-rendering every second while `active`. */
export function useNow(active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function useActiveTimer() {
  return useQuery({
    queryKey: ["timer"],
    queryFn: () => api<{ timeLog: TimeLog | null }>("/timer/active").then((r) => r.timeLog),
  });
}

/** After any write, refetch everything except the current user. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
}

/** Today's time logs, shared by the focus hero and its timeline. */
export function useTodayLogs() {
  const from = startOfDay();
  const to = startOfDay(from, 1);
  return useQuery({
    queryKey: ["todayLogs", from.toISOString()],
    queryFn: () => api<{ timeLogs: TimeLog[] }>(`/time-logs?from=${from.toISOString()}&to=${to.toISOString()}`).then((r) => r.timeLogs),
  });
}

/** Start/stop with the timer UI updated immediately from the response. */
export function useTimerActions() {
  const qc = useQueryClient();
  const refresh = useRefresh();
  const start = useMutation({
    mutationFn: (taskId: string) => api<{ timeLog: TimeLog }>(`/tasks/${taskId}/timer/start`, "POST"),
    onSuccess: ({ timeLog }) => qc.setQueryData(["timer"], timeLog),
    onSettled: refresh,
  });
  const stop = useMutation({
    mutationFn: () => api<{ timeLog: TimeLog }>("/timer/stop", "POST"),
    onSuccess: () => qc.setQueryData(["timer"], null),
    onSettled: refresh,
  });
  return { start, stop, busy: start.isPending || stop.isPending };
}

export const elapsedSeconds = (startedAt: string, now: number) =>
  Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));

export function clock(totalSeconds: number) {
  const s = Math.floor(totalSeconds);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function duration(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  if (m < 1) return totalSeconds > 0 ? "<1m" : "0m";
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

/** Local midnight of `date` plus `days`. */
export function startOfDay(date = new Date(), days = 0) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/** Seconds of [start, end) that fall in [from, to); running logs count up to `now`. Mirrors the server. */
export function clippedSeconds(log: TimeLog, from: Date, to: Date, now: number) {
  const s = Math.max(new Date(log.startedAt).getTime(), from.getTime());
  const e = Math.min(log.endedAt ? new Date(log.endedAt).getTime() : now, to.getTime());
  return Math.max(0, (e - s) / 1000);
}

/** Date -> value for <input type="datetime-local"> in local time. */
export function toLocalInput(iso: string | Date) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const fmtDate = (iso: string | Date) =>
  new Date(iso).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
