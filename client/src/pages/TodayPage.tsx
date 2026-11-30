import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CircleCheck, CircleDot, Circle, Clock, type LucideIcon } from "lucide-react";
import { api, type Summary, type TimeLog, type User } from "../api";
import { clippedSeconds, duration, startOfDay, useActiveTimer } from "../lib";
import { PageHeader, Skeleton, STATUS_META } from "../ui";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function TodayPage() {
  const today = startOfDay();
  const tomorrow = startOfDay(today, 1);
  const { data: running } = useActiveTimer();
  const user = useQueryClient().getQueryData<User>(["me"]);

  const summary = useQuery({
    queryKey: ["summary", today.toISOString()],
    queryFn: () => api<Summary>(`/summary?from=${today.toISOString()}&to=${tomorrow.toISOString()}`),
    refetchInterval: running ? 30_000 : false, // keep totals fresh while a timer runs
  });

  const header = (
    <PageHeader
      title={`${greeting()}${user ? `, ${user.name.split(" ")[0]}` : ""}`}
      subtitle={today.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
    />
  );
  if (summary.isPending) return <>{header}<Skeleton rows={4} /></>;
  if (summary.isError) return <>{header}<p className="text-sm text-rose-600">{summary.error.message}</p></>;
  const s = summary.data;
  const sessions = s.workedOn.reduce((n, w) => n + w.sessions, 0);

  return (
    <>
      {header}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg shadow-indigo-600/20 sm:col-span-2 sm:row-span-2">
          <p className="text-sm font-medium text-indigo-100">Time tracked today</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">{duration(s.totalSeconds)}</p>
          <p className="mt-1 text-sm text-indigo-100">
            {sessions ? `${sessions} ${sessions === 1 ? "session" : "sessions"} across ${s.workedOn.length} ${s.workedOn.length === 1 ? "task" : "tasks"}` : "Nothing tracked yet"}
          </p>
          {running && (
            <p className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-white" />
              <span className="truncate">Tracking {running.task.title}</span>
            </p>
          )}
          <Clock className="absolute -right-6 -bottom-6 size-36 text-white/10" aria-hidden />
        </div>
        <Stat icon={CircleCheck} tone="text-emerald-600 bg-emerald-50" label="Completed today" value={s.completed.length} />
        <Stat icon={CircleDot} tone="text-amber-600 bg-amber-50" label="In progress" value={s.inProgress.length} />
        <Stat icon={Circle} tone="text-slate-500 bg-slate-100" label="Pending" value={s.pending.length} />
        <Stat icon={Clock} tone="text-indigo-600 bg-indigo-50" label="Tasks worked on" value={s.workedOn.length} />
      </div>

      <section className="card mt-4 p-5">
        <h2 className="mb-4 font-semibold text-slate-900">Where your time went</h2>
        {s.workedOn.length === 0 ? (
          <p className="text-sm text-slate-500">Start a timer on a task and it will show up here.</p>
        ) : (
          <ul className="space-y-4">
            {s.workedOn.map(({ task, seconds, sessions }) => (
              <li key={task.id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium text-slate-800">{task.title}</span>
                    {running?.taskId === task.id && <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600">running</span>}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
                    {duration(seconds)} · {sessions}×
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.max(2, (seconds / Math.max(s.totalSeconds, 1)) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <TaskList title="Completed today" items={s.completed} empty="Nothing completed yet" />
        <TaskList title="In progress" items={s.inProgress} empty="Nothing in progress" />
        <TaskList title="Pending" items={s.pending} empty="No pending tasks" />
      </div>

      <WeekChart />
    </>
  );
}

function Stat({ icon: Icon, tone, label, value }: { icon: LucideIcon; tone: string; label: string; value: number }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-5" />
      </div>
      <div>
        <p className="text-2xl font-semibold leading-none tabular-nums text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function TaskList({ title, items, empty }: { title: string; items: Summary["pending"]; empty: string }) {
  return (
    <section className="card p-4">
      <h2 className="mb-3 flex items-center justify-between text-sm font-semibold text-slate-900">
        {title}
        <span className="rounded-md bg-slate-100 px-1.5 text-xs font-medium text-slate-500">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm text-slate-700">
              <span className={`size-1.5 shrink-0 rounded-full ${STATUS_META[t.status].dot}`} />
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
    const seconds = (logs.data ?? []).reduce((sum, l) => sum + clippedSeconds(l, dayStart, startOfDay(from, i + 1), now), 0);
    return {
      day: i === 6 ? "Today" : dayStart.toLocaleDateString([], { weekday: "short" }),
      date: dayStart.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" }),
      hours: +(seconds / 3600).toFixed(2),
      seconds,
    };
  });
  const weekTotal = days.reduce((s, d) => s + d.seconds, 0);
  const activeDays = days.filter((d) => d.seconds > 0).length;

  return (
    <section className="card mt-4 p-5">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">Last 7 days</h2>
          <p className="text-xs text-slate-500">Hours tracked per day</p>
        </div>
        <div className="flex gap-6 text-right">
          <div>
            <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">{duration(weekTotal)}</p>
            <p className="text-xs text-slate-500">This week</p>
          </div>
          <div>
            <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">{duration(activeDays ? weekTotal / activeDays : 0)}</p>
            <p className="text-xs text-slate-500">Avg / active day</p>
          </div>
        </div>
      </div>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: -24 }}>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} unit="h" />
            <Tooltip
              cursor={{ fill: "#f8fafc" }}
              formatter={(_v, _n, item) => [duration(item.payload.seconds), "Tracked"]}
              labelFormatter={(_l, payload) => payload?.[0]?.payload.date ?? ""}
              contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(15,23,42,.08)", fontSize: 12 }}
            />
            <Bar dataKey="hours" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Hours tracked per day, last 7 days</caption>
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
