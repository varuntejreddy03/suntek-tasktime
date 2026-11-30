import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type Summary, type TimeLog } from "../api";
import { clippedSeconds, duration, startOfDay, useActiveTimer } from "../lib";
import { STATUS_STYLE } from "./TasksPage";

export default function TodayPage() {
  const today = startOfDay();
  const tomorrow = startOfDay(today, 1);
  const { data: running } = useActiveTimer();
  const live = running ? 30_000 : false; // keep totals fresh while a timer runs

  const summary = useQuery({
    queryKey: ["summary", today.toISOString()],
    queryFn: () => api<Summary>(`/summary?from=${today.toISOString()}&to=${tomorrow.toISOString()}`),
    refetchInterval: live,
  });

  if (summary.isPending) return <p className="text-sm text-slate-500">Loading…</p>;
  if (summary.isError) return <p className="text-sm text-red-600">{summary.error.message}</p>;
  const s = summary.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Today</h1>
        <p className="text-sm text-slate-500">{today.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Time tracked" value={duration(s.totalSeconds)} />
        <Stat label="Tasks worked on" value={s.workedOn.length} />
        <Stat label="Completed" value={s.completed.length} />
        <Stat label="Still open" value={s.inProgress.length + s.pending.length} />
      </div>

      <section className="card p-4">
        <h2 className="mb-3 font-medium">Worked on</h2>
        {s.workedOn.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing tracked yet today.</p>
        ) : (
          <ul className="space-y-3">
            {s.workedOn.map(({ task, seconds, sessions }) => (
              <li key={task.id}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span className="truncate">
                    {task.title}
                    {running?.taskId === task.id && <span className="ml-2 text-xs font-medium text-indigo-600">● running</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-600">
                    {duration(seconds)} <span className="text-xs text-slate-400">· {sessions} {sessions === 1 ? "session" : "sessions"}</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-indigo-500" style={{ width: `${(seconds / Math.max(s.totalSeconds, 1)) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <TaskList title="Completed today" items={s.completed} empty="None yet" />
        <TaskList title="In progress" items={s.inProgress} empty="Nothing in progress" />
        <TaskList title="Pending" items={s.pending} empty="No pending tasks" />
      </div>

      <WeekChart />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function TaskList({ title, items, empty }: { title: string; items: Summary["pending"]; empty: string }) {
  return (
    <section className="card p-4">
      <h2 className="mb-2 text-sm font-medium">
        {title} <span className="text-slate-400">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm">
              <span className={`size-2 shrink-0 rounded-full ${STATUS_STYLE[t.status].split(" ")[0]} ring-1 ring-slate-300`} />
              <span className="truncate">{t.title}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WeekChart() {
  const from = startOfDay(new Date(), -6);
  const to = startOfDay(new Date(), 1);
  const logs = useQuery({
    queryKey: ["week", from.toISOString()],
    queryFn: () => api<{ timeLogs: TimeLog[] }>(`/time-logs?from=${from.toISOString()}&to=${to.toISOString()}`).then((r) => r.timeLogs),
  });
  const now = Date.now();
  const days = Array.from({ length: 7 }, (_, i) => {
    const dayStart = startOfDay(from, i);
    const dayEnd = startOfDay(from, i + 1);
    const seconds = (logs.data ?? []).reduce((sum, l) => sum + clippedSeconds(l, dayStart, dayEnd, now), 0);
    return { day: dayStart.toLocaleDateString([], { weekday: "short" }), date: dayStart.toLocaleDateString(), hours: +(seconds / 3600).toFixed(2), seconds };
  });
  const weekTotal = days.reduce((s, d) => s + d.seconds, 0);

  return (
    <section className="card p-4">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-medium">Hours tracked, last 7 days</h2>
        <span className="text-sm text-slate-500">
          Week total <strong className="text-slate-900 tabular-nums">{duration(weekTotal)}</strong>
        </span>
      </div>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "#64748b", fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              formatter={(_v, _n, item) => [duration(item.payload.seconds), "Tracked"]}
              labelFormatter={(_l, payload) => payload?.[0]?.payload.date ?? ""}
              contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 12 }}
            />
            <Bar dataKey="hours" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Hours tracked per day</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th>{d.date}</th>
              <td>{duration(d.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
