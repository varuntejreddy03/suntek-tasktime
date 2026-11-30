import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Clock, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { api, type Task, type TimeLog } from "../api";
import { clock, duration, elapsedSeconds, fmtTime, startOfDay, toLocalInput, useNow, useRefresh } from "../lib";
import { DeleteButton, EmptyState, PageHeader, Skeleton, taskColor } from "../ui";

const seconds = (l: TimeLog, now: number) =>
  l.endedAt ? (new Date(l.endedAt).getTime() - new Date(l.startedAt).getTime()) / 1000 : elapsedSeconds(l.startedAt, now);

function dayLabel(d: Date) {
  const diff = Math.round((startOfDay().getTime() - startOfDay(d).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
}

export default function TimeLogsPage() {
  const [taskId, setTaskId] = useState("");
  const [adding, setAdding] = useState(false);
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api<{ tasks: Task[] }>("/tasks").then((r) => r.tasks) });
  const logs = useQuery({
    queryKey: ["timeLogs", taskId],
    queryFn: () => api<{ timeLogs: TimeLog[] }>(`/time-logs${taskId ? `?taskId=${taskId}` : ""}`).then((r) => r.timeLogs),
  });
  const now = useNow(logs.data?.some((l) => !l.endedAt) ?? false);
  const list = logs.data ?? [];
  const total = list.reduce((s, l) => s + seconds(l, now), 0);

  // Group by the local day each session started.
  const days = new Map<string, TimeLog[]>();
  for (const l of list) {
    const key = startOfDay(new Date(l.startedAt)).toISOString();
    days.set(key, [...(days.get(key) ?? []), l]);
  }

  return (
    <>
      <PageHeader
        title="Time logs"
        subtitle={list.length ? `${duration(total)} across ${list.length} ${list.length === 1 ? "session" : "sessions"}` : "Every tracked session"}
        actions={
          <button className="btn-primary" onClick={() => setAdding(!adding)} disabled={!tasks.data?.length}>
            {adding ? <X className="size-4" /> : <Plus className="size-4" />} {adding ? "Close" : "Add entry"}
          </button>
        }
      />

      {adding && tasks.data && <AddEntry tasks={tasks.data} defaultTaskId={taskId} onDone={() => setAdding(false)} />}

      <div className="mb-4 flex items-center gap-2">
        <select className="input w-auto max-w-full pr-8" value={taskId} onChange={(e) => setTaskId(e.target.value)} aria-label="Filter by task">
          <option value="">All tasks</option>
          {tasks.data?.map((t) => (
            <option key={t.id} value={t.id}>{t.title}</option>
          ))}
        </select>
        {taskId && (
          <button className="btn-ghost" onClick={() => setTaskId("")}>
            Clear
          </button>
        )}
      </div>

      {logs.isPending ? (
        <Skeleton />
      ) : logs.isError ? (
        <p className="text-sm text-rose-800" role="alert">{logs.error.message}</p>
      ) : list.length === 0 ? (
        <EmptyState icon={Clock} title="No time tracked yet">
          Press ▶ on a task to start the timer, or add an entry by hand.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {[...days.entries()].map(([day, items]) => (
            <section key={day}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 className="font-display text-sm font-semibold text-ink">{dayLabel(new Date(day))}</h2>
                <span className="font-display text-sm font-medium text-muted tabular-nums">
                  {duration(items.reduce((s, l) => s + seconds(l, now), 0))}
                </span>
              </div>
              <ul className="card divide-y divide-line overflow-hidden">
                {items.map((l) => (
                  <LogRow key={l.id} log={l} now={now} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function LogRow({ log, now }: { log: TimeLog; now: number }) {
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(toLocalInput(log.startedAt));
  const [end, setEnd] = useState(log.endedAt ? toLocalInput(log.endedAt) : "");
  const update = useMutation({
    mutationFn: () =>
      api(`/time-logs/${log.id}`, "PATCH", {
        startedAt: new Date(start).toISOString(),
        ...(end && { endedAt: new Date(end).toISOString() }),
      }),
    onSuccess: () => {
      setEditing(false);
      toast.success("Entry updated");
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => api(`/time-logs/${log.id}`, "DELETE"),
    onSuccess: () => toast.success("Entry deleted"),
    onSettled: refresh,
  });
  const running = !log.endedAt;

  return (
    <li className="px-3 py-3 transition hover:bg-canvas/60 sm:px-4">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
        <span className={`h-9 w-1 shrink-0 rounded-full ${running ? "animate-pulse" : ""}`} style={{ background: running ? "#f43f5e" : taskColor(log.taskId) }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{log.task.title}</p>
          <p className="text-xs text-slate-500">
            {fmtTime(log.startedAt)} – {running ? <span className="font-medium text-rose-800">now</span> : fmtTime(log.endedAt!)}
          </p>
        </div>
        <span className={`font-display text-base font-medium tabular-nums ${running ? "text-rose-800" : "text-ink"}`}>
          {running ? clock(seconds(log, now)) : duration(seconds(log, now))}
        </span>
        <div className="ml-auto flex items-center sm:ml-0">
          <button className="icon-btn" onClick={() => setEditing(!editing)} aria-label="Edit entry" title="Edit">
            <Pencil className="size-4" />
          </button>
          <DeleteButton onConfirm={() => remove.mutate()} label="Delete entry" />
        </div>
      </div>
      {editing && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-canvas p-3 sm:ml-4">
          <div className="min-w-44 flex-1">
            <label className="label">Start</label>
            <input type="datetime-local" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          {!running && (
            <div className="min-w-44 flex-1">
              <label className="label">End</label>
              <input type="datetime-local" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          )}
          <button className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          <button className="btn-primary" onClick={() => update.mutate()} disabled={update.isPending}>Save</button>
        </div>
      )}
    </li>
  );
}

function AddEntry({ tasks, defaultTaskId, onDone }: { tasks: Task[]; defaultTaskId: string; onDone: () => void }) {
  const refresh = useRefresh();
  const [form, setForm] = useState({
    taskId: defaultTaskId || tasks[0].id,
    start: toLocalInput(new Date(Date.now() - 3600_000)),
    end: toLocalInput(new Date()),
  });
  const create = useMutation({
    mutationFn: () =>
      api("/time-logs", "POST", { taskId: form.taskId, startedAt: new Date(form.start).toISOString(), endedAt: new Date(form.end).toISOString() }),
    onSuccess: () => {
      toast.success("Entry added");
      refresh();
      onDone();
    },
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <form onSubmit={onSubmit} className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="add-task">Task</label>
        <select id="add-task" className="input" value={form.taskId} onChange={(e) => setForm({ ...form, taskId: e.target.value })}>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>{t.title}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="add-start">Start</label>
        <input id="add-start" type="datetime-local" className="input" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
      </div>
      <div>
        <label className="label" htmlFor="add-end">End</label>
        <input id="add-end" type="datetime-local" className="input" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} required />
      </div>
      <button className="btn-primary" disabled={create.isPending}>Save entry</button>
    </form>
  );
}
