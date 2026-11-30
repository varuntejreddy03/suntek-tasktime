import { useState } from "react";
import { Play, Square, Target } from "lucide-react";
import type { Task, TimeLog } from "./api";
import { clippedSeconds, clock, duration, elapsedSeconds, fmtTime, startOfDay, useActiveTimer, useNow, useTimerActions, useTodayLogs } from "./lib";
import { taskColor } from "./ui";

const GOALS = [2, 4, 6, 8];
const R = 108;
const C = 2 * Math.PI * R;

export default function FocusHero({ tasks }: { tasks: Task[] }) {
  const { data: running } = useActiveTimer();
  const { data: logs = [] } = useTodayLogs();
  const { start, stop, busy } = useTimerActions();
  const now = useNow(true);
  // A per-browser preference, so it lives in localStorage rather than the database.
  const [goal, setGoal] = useState(() => Number(localStorage.getItem("goalHours")) || 4);

  const from = startOfDay();
  const to = startOfDay(from, 1);
  const todaySeconds = logs.reduce((s, l) => s + clippedSeconds(l, from, to, now), 0);
  const progress = Math.min(1, todaySeconds / (goal * 3600));
  const current = tasks.find((t) => t.id === running?.taskId);
  const next = tasks.find((t) => t.status === "IN_PROGRESS") ?? tasks.find((t) => t.status === "PENDING");

  const cycleGoal = () => {
    const g = GOALS[(GOALS.indexOf(goal) + 1) % GOALS.length];
    localStorage.setItem("goalHours", String(g));
    setGoal(g);
  };

  return (
    <section className="card overflow-hidden" aria-label="Focus timer">
      <div className="flex flex-col items-start gap-4 bg-linear-to-br from-[#e8f5ee] to-[#f6fbf8] p-5 min-[375px]:flex-row min-[375px]:items-center min-[375px]:justify-between sm:gap-8 sm:px-8 sm:py-6">
        <div className="min-w-0 flex-1">
          {running ? (
            <>
              <p className="inline-flex items-center gap-2 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800">
                <span className="size-1.5 rounded-full bg-rose-600" /> Tracking now
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{running.task.title}</h2>
              {current?.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{current.description}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button className="btn bg-rose-700 text-white hover:bg-rose-800" onClick={() => stop.mutate()} disabled={busy}>
                  <Square className="size-4 fill-current" /> Stop timer
                </button>
                <span className="text-sm text-muted">
                  Today <b className="font-display text-ink">{duration(todaySeconds)}</b>
                </span>
              </div>
            </>
          ) : (
            <>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-4xl">{next ? "Ready to focus?" : "What's next?"}</h2>
              <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">
                {next ? (
                  <>
                    Up next: <span className="font-semibold text-ink">{next.title}</span>
                  </>
                ) : (
                  "Add a task, then start its timer."
                )}
              </p>
              {next && (
                <div className="mt-4">
                  <button className="btn-primary" onClick={() => start.mutate(next.id)} disabled={busy}>
                    <Play className="size-4 fill-current" /> Start focusing
                  </button>
                </div>
              )}
            </>
          )}
          <button className="btn-ghost mt-2 -ml-2 min-h-8 px-2 py-1 text-xs" onClick={cycleGoal} title="Change daily goal">
            <Target className="size-3.5" /> Daily goal · {goal}h
          </button>
        </div>

        <div className="relative size-28 shrink-0 self-center sm:mr-5 sm:size-44">
          <svg viewBox="0 0 240 240" className="size-full -rotate-90" aria-hidden>
            <circle cx="120" cy="120" r={R} className="fill-white stroke-[#cfe4d8]" strokeWidth="10" />
            <circle
              cx="120"
              cy="120"
              r={R}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - progress)}
              className="stroke-accent transition-[stroke-dashoffset] duration-700"
              opacity={progress ? 1 : 0}
            />
          </svg>
          <div className="absolute inset-0 grid place-content-center gap-0.5 text-center">
            <p className="text-[10px] font-medium text-muted sm:text-xs">{running ? "This session" : "Focused today"}</p>
            <p className="font-display text-xl leading-tight font-bold tabular-nums sm:text-3xl">
              {running ? clock(elapsedSeconds(running.startedAt, now)) : duration(todaySeconds)}
            </p>
            <p className="text-[10px] text-muted sm:text-xs">{Math.round(progress * 100)}% of {goal}h</p>
          </div>
        </div>
      </div>

      <div className="border-t border-line px-5 pt-3 pb-2 sm:px-8">
        <DayTimeline logs={logs} now={now} />
      </div>
    </section>
  );
}

/** Today's sessions laid out on a clock: when you worked, and on what. */
function DayTimeline({ logs, now }: { logs: TimeLog[]; now: number }) {
  const day = startOfDay().getTime();
  const hourOf = (t: number) => Math.min(24, Math.max(0, (t - day) / 3_600_000));
  const spans = logs.map((l) => ({ l, a: hourOf(+new Date(l.startedAt)), b: hourOf(l.endedAt ? +new Date(l.endedAt) : now) }));
  // Show a working day by default, widened to fit anything earlier or later.
  const lo = Math.floor(Math.min(8, ...spans.map((s) => s.a)));
  const hi = Math.ceil(Math.max(20, hourOf(now), ...spans.map((s) => s.b)));
  const pct = (h: number) => ((h - lo) / (hi - lo)) * 100;
  const ticks = Array.from({ length: Math.floor((hi - lo) / 3) + 1 }, (_, i) => lo + i * 3);
  const names = new Map(logs.map((l) => [l.taskId, l.task.title]));

  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-muted">Today's timeline</p>
      <div className="relative h-5 overflow-hidden rounded-md bg-canvas">
        {spans.map(({ l, a, b }) => (
          <div
            key={l.id}
            className="absolute inset-y-0.5 rounded-sm ring-1 ring-white transition-[width]"
            style={{ left: `${pct(a)}%`, width: `max(5px, ${pct(b) - pct(a)}%)`, background: taskColor(l.taskId) }}
            title={`${l.task.title}: ${fmtTime(l.startedAt)} – ${l.endedAt ? fmtTime(l.endedAt) : "now"}`}
          />
        ))}
        <div className="absolute inset-y-0 w-px bg-accent" style={{ left: `clamp(0px, ${pct(hourOf(now))}%, calc(100% - 1px))` }} aria-hidden />
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-slate-500" aria-hidden>
        {ticks.map((h) => (
          <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${pct(h)}%` }}>
            {h % 12 || 12}
            {h % 24 < 12 ? "a" : "p"}
          </span>
        ))}
      </div>
      {names.size > 0 && (
        <ul className="mt-1 mb-1 flex flex-wrap gap-x-4 gap-y-1">
          {[...names].map(([id, title]) => (
            <li key={id} className="flex min-w-0 items-center gap-1.5 text-xs text-muted [overflow-wrap:anywhere]">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: taskColor(id) }} /> {title}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
