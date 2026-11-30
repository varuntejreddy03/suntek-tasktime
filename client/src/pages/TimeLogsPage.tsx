import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, type Task, type TimeLog } from "../api";
import { clock, duration, elapsedSeconds, fmtDate, fmtTime, toLocalInput, useNow, useRefresh } from "../lib";

export default function TimeLogsPage() {
  const [taskId, setTaskId] = useState("");
  const [adding, setAdding] = useState(false);
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api<{ tasks: Task[] }>("/tasks").then((r) => r.tasks) });
  const logs = useQuery({
    queryKey: ["timeLogs", taskId],
    queryFn: () => api<{ timeLogs: TimeLog[] }>(`/time-logs${taskId ? `?taskId=${taskId}` : ""}`).then((r) => r.timeLogs),
  });
  const hasRunning = logs.data?.some((l) => !l.endedAt) ?? false;
  const now = useNow(hasRunning);
  const total = (logs.data ?? []).reduce((s, l) => s + seconds(l, now), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="filter-task">Task</label>
          <select id="filter-task" className="input" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">All tasks</option>
            {tasks.data?.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
        </div>
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-500">Total </span>
          <strong className="tabular-nums">{duration(total)}</strong>
          <span className="text-slate-500"> · {logs.data?.length ?? 0} sessions</span>
        </div>
        <button className="btn-secondary" onClick={() => setAdding(!adding)} disabled={!tasks.data?.length}>
          + Add entry
        </button>
      </div>

      {adding && tasks.data && <AddEntry tasks={tasks.data} defaultTaskId={taskId} onDone={() => setAdding(false)} />}

      {logs.isPending ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : logs.isError ? (
        <p className="text-sm text-red-600">{logs.error.message}</p>
      ) : logs.data.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">No time tracked yet. Press ▶ Start on a task.</div>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {logs.data.map((l) => (
            <LogRow key={l.id} log={l} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}

const seconds = (l: TimeLog, now: number) =>
  l.endedAt ? (new Date(l.endedAt).getTime() - new Date(l.startedAt).getTime()) / 1000 : elapsedSeconds(l.startedAt, now);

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
    onSuccess: () => setEditing(false),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: () => api(`/time-logs/${log.id}`, "DELETE"), onSettled: refresh });

  return (
    <li className="p-3 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{log.task.title}</p>
          <p className="text-xs text-slate-500">
            {fmtDate(log.startedAt)} · {fmtTime(log.startedAt)} – {log.endedAt ? fmtTime(log.endedAt) : <span className="font-medium text-indigo-600">running</span>}
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums">{log.endedAt ? duration(seconds(log, now)) : clock(seconds(log, now))}</span>
        <div className="flex gap-1">
          <button className="btn-ghost py-1" onClick={() => setEditing(!editing)}>Edit</button>
          <button className="btn-danger py-1" onClick={() => confirm("Delete this time entry?") && remove.mutate()} disabled={remove.isPending}>
            Delete
          </button>
        </div>
      </div>
      {editing && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div>
            <label className="label">Start</label>
            <input type="datetime-local" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          {log.endedAt && (
            <div>
              <label className="label">End</label>
              <input type="datetime-local" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          )}
          <button className="btn-primary" onClick={() => update.mutate()} disabled={update.isPending}>Save</button>
        </div>
      )}
      {(update.error ?? remove.error) && <p className="mt-2 text-sm text-red-600">{(update.error ?? remove.error)!.message}</p>}
    </li>
  );
}

function AddEntry({ tasks, defaultTaskId, onDone }: { tasks: Task[]; defaultTaskId: string; onDone: () => void }) {
  const refresh = useRefresh();
  const hourAgo = new Date(Date.now() - 3600_000);
  const [form, setForm] = useState({ taskId: defaultTaskId || tasks[0].id, start: toLocalInput(hourAgo), end: toLocalInput(new Date()) });
  const create = useMutation({
    mutationFn: () =>
      api("/time-logs", "POST", {
        taskId: form.taskId,
        startedAt: new Date(form.start).toISOString(),
        endedAt: new Date(form.end).toISOString(),
      }),
    onSuccess: () => {
      refresh();
      onDone();
    },
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <form onSubmit={onSubmit} className="card flex flex-wrap items-end gap-3 p-4">
      <div className="min-w-48 flex-1">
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
      {create.error && <p className="w-full text-sm text-red-600">{create.error.message}</p>}
    </form>
  );
}
