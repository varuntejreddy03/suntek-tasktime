import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Circle, CircleCheck, CircleDot, Flame, Layers, type LucideIcon } from "lucide-react";
import { api, type Summary, type TimeLog, type User } from "../api";
import { clippedSeconds, duration, startOfDay, useActiveTimer } from "../lib";
import { PageHeader, Skeleton, STATUS_META, taskColor } from "../ui";

const TOOLTIP = {
  contentStyle: { background: "#fff", border: "1px solid var(--color-line)", borderRadius: 12, fontSize: 12 },
  itemStyle: { color: "var(--color-ink)" },
  labelStyle: { color: "var(--color-muted)" },
};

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
    refetchInterval: running ? 15_000 : false, // keep totals fresh while a timer runs
  });

  const header = (
    <PageHeader
      title={
        <>
          {greeting()}
          {user && <>, <span className="text-accent">{user.name.split(" ")[0]}</span></>}
        </>
      }
      subtitle={today.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
    />
  );
  if (summary.isPending) return <>{header}<Skeleton rows={4} /></>;
  if (summary.isError) return <>{header}<p className="text-sm text-rose-800" role="alert">{summary.error.message}</p></>;
  const s = summary.data;

  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={Layers} tone="text-accent" label="Tasks worked on" value={s.workedOn.length} />
        <Stat icon={CircleCheck} tone="text-emerald-700" label="Completed today" value={s.completed.length} />
        <Stat icon={CircleDot} tone="text-amber-700" label="In progress" value={s.inProgress.length} />
        <Stat icon={Circle} tone="text-muted" label="Pending" value={s.pending.length} />
      </div>

      <TimeSplit summary={s} runningTaskId={running?.taskId} />
      <WeekChart />

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <TaskList title="Completed today" items={s.completed} empty="Nothing completed yet" />
        <TaskList title="In progress" items={s.inProgress} empty="Nothing in progress" />
        <TaskList title="Pending" items={s.pending} empty="No pending tasks" />
      </div>
    </>
  );
}

function Stat({ icon: Icon, tone, label, value }: { icon: LucideIcon; tone: string; label: string; value: number }) {
  return (
    <div className="card p-4">
      <Icon className={`size-5 ${tone}`} />
      <p className="mt-3 font-display text-4xl leading-none font-semibold text-ink tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs text-muted">{label}</p>
    </div>
  );
}

function TimeSplit({ summary: s, runningTaskId }: { summary: Summary; runningTaskId?: string }) {
  const data = s.workedOn.filter((w) => w.seconds > 0);

  return (
    <section className="card mt-4 p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-ink">Where your time went</h2>
      <div className="mt-3 flex flex-col items-center gap-6 sm:flex-row sm:gap-10">
        <div className="relative size-52 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.length ? data.map((w) => ({ name: w.task.title, id: w.task.id, value: w.seconds })) : [{ name: "Nothing yet", id: "", value: 1 }]}
                dataKey="value"
                innerRadius={74}
                outerRadius={98}
                paddingAngle={data.length > 1 ? 3 : 0}
                cornerRadius={6}
                stroke="none"
              >
                {data.length ? data.map((w) => <Cell key={w.task.id} fill={taskColor(w.task.id)} />) : <Cell fill="var(--color-line)" />}
              </Pie>
              {data.length > 0 && <Tooltip {...TOOLTIP} formatter={(v) => duration(Number(v))} />}
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <p className="font-display text-3xl font-semibold text-ink tabular-nums">{duration(s.totalSeconds)}</p>
            <p className="text-xs text-muted">tracked today</p>
          </div>
        </div>
        {s.workedOn.length === 0 ? (
          <p className="text-sm text-muted">Start a timer on a task and it will show up here.</p>
        ) : (
          <ul className="w-full min-w-0 flex-1 space-y-3">
            {s.workedOn.map(({ task, seconds, sessions }) => (
              <li key={task.id} className="flex items-center gap-3 text-sm">
                <span className="size-3 shrink-0 rounded" style={{ background: taskColor(task.id) }} />
                <span className="min-w-0 flex-1 truncate text-ink">
                  {task.title}
                  {runningTaskId === task.id && <span className="ml-2 text-xs font-medium text-rose-800">● running</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{sessions} {sessions === 1 ? "session" : "sessions"}</span>
                <span className="w-16 shrink-0 text-right font-display font-medium text-ink tabular-nums">{duration(seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function TaskList({ title, items, empty }: { title: string; items: Summary["pending"]; empty: string }) {
  return (
    <section className="card p-4">
      <h2 className="mb-3 flex items-center justify-between text-sm font-semibold text-ink">
        {title}
        <span className="rounded-md bg-canvas px-1.5 text-xs font-medium text-muted">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm text-ink">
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
  // Consecutive days with tracked time, counting back from today (today may still be empty).
  let streak = 0;
  for (let i = 6; i >= 0; i--) {
    if (days[i].seconds > 0) streak++;
    else if (i !== 6) break;
  }

  return (
    <section className="card mt-4 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Last 7 days</h2>
          <p className="text-xs text-muted">Hours tracked per day</p>
        </div>
        <div className="flex gap-6 text-right">
          <WeekStat label="This week" value={duration(weekTotal)} />
          <WeekStat label="Avg / active day" value={duration(activeDays ? weekTotal / activeDays : 0)} />
          <WeekStat
            label="Streak"
            value={
              <span className="inline-flex items-center gap-1">
                <Flame className="size-4 text-orange-700" />
                {streak === 7 ? "7+" : streak}d
              </span>
            }
          />
        </div>
      </div>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: -24 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} unit="h" />
            <Tooltip
              {...TOOLTIP}
              cursor={{ fill: "var(--color-canvas)" }}
              formatter={(_v, _n, item) => [duration(item.payload.seconds), "Tracked"]}
              labelFormatter={(_l, payload) => payload?.[0]?.payload.date ?? ""}
            />
            <Bar dataKey="hours" fill="var(--color-accent)" radius={[6, 6, 0, 0]} maxBarSize={36} />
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

function WeekStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="font-display text-lg font-semibold text-ink tabular-nums">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
