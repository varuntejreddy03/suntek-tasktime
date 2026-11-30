import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, STATUS_LABEL, type Status, type Task } from "../api";
import { clock, duration, elapsedSeconds, useActiveTimer, useNow, useRefresh } from "../lib";

const FILTERS: (Status | "ALL")[] = ["ALL", "PENDING", "IN_PROGRESS", "COMPLETED"];

export const STATUS_STYLE: Record<Status, string> = {
  PENDING: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-amber-50 text-amber-800",
  COMPLETED: "bg-emerald-50 text-emerald-800",
};

export default function TasksPage() {
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api<{ tasks: Task[] }>("/tasks").then((r) => r.tasks) });
  const all = tasks.data ?? [];
  const shown = filter === "ALL" ? all : all.filter((t) => t.status === filter);

  return (
    <div className="space-y-6">
      <NewTask />
      <section>
        <div className="mb-3 flex gap-1 overflow-x-auto" role="tablist" aria-label="Filter tasks by status">
          {FILTERS.map((f) => {
            const count = f === "ALL" ? all.length : all.filter((t) => t.status === f).length;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`btn py-1.5 ${filter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}
              >
                {f === "ALL" ? "All" : STATUS_LABEL[f]}
                <span className="text-xs opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
        {tasks.isPending ? (
          <p className="text-sm text-slate-500">Loading tasks…</p>
        ) : tasks.isError ? (
          <p className="text-sm text-red-600">{tasks.error.message}</p>
        ) : shown.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            {all.length === 0 ? "No tasks yet. Add your first one above." : "No tasks with this status."}
          </div>
        ) : (
          <ul className="space-y-2">
            {shown.map((t) => (
              <TaskItem key={t.id} task={t} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function NewTask() {
  const refresh = useRefresh();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [aiNote, setAiNote] = useState("");

  const suggest = useMutation({
    mutationFn: () =>
      api<{ suggestion: { title: string; description: string; source: "ai" | "fallback" } }>("/tasks/suggest", "POST", {
        input: [title, description].filter(Boolean).join("\n"),
      }),
    onSuccess: ({ suggestion }) => {
      setTitle(suggestion.title);
      if (suggestion.description) setDescription(suggestion.description);
      setAiNote(suggestion.source === "ai" ? "✨ Suggested by AI — edit anything before saving." : "AI is unavailable right now, so your text was just tidied up.");
    },
  });
  const create = useMutation({
    mutationFn: () => api("/tasks", "POST", { title, description }),
    onSuccess: () => {
      setTitle("");
      setDescription("");
      setAiNote("");
      refresh();
    },
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  const error = suggest.error ?? create.error;

  return (
    <form onSubmit={onSubmit} className="card space-y-3 p-4">
      <div>
        <label className="label" htmlFor="new-title">New task</label>
        <input
          id="new-title"
          className="input"
          placeholder='Type it how you think it, e.g. "follow up with designer"'
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="new-desc">Description <span className="font-normal text-slate-400">(optional)</span></label>
        <textarea id="new-desc" className="input min-h-16" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
      </div>
      {aiNote && <p className="text-xs text-indigo-700">{aiNote}</p>}
      {error && <p className="text-sm text-red-600" role="alert">{error.message}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={() => suggest.mutate()} disabled={!title.trim() || suggest.isPending}>
          {suggest.isPending ? "Thinking…" : "✨ Improve with AI"}
        </button>
        <button className="btn-primary" disabled={!title.trim() || create.isPending}>
          Add task
        </button>
      </div>
    </form>
  );
}

function TaskItem({ task }: { task: Task }) {
  const refresh = useRefresh();
  const { data: running } = useActiveTimer();
  const isRunning = running?.taskId === task.id;
  const now = useNow(isRunning);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: task.title, description: task.description });

  const update = useMutation({
    mutationFn: (body: Partial<Pick<Task, "title" | "description" | "status">>) => api(`/tasks/${task.id}`, "PATCH", body),
    onSuccess: () => setEditing(false),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: () => api(`/tasks/${task.id}`, "DELETE"), onSettled: refresh });
  const start = useMutation({ mutationFn: () => api(`/tasks/${task.id}/timer/start`, "POST"), onSettled: refresh });
  const stop = useMutation({ mutationFn: () => api("/timer/stop", "POST"), onSettled: refresh });

  const total = task.totalSeconds + (isRunning && running ? elapsedSeconds(running.startedAt, now) : 0);
  const error = update.error ?? remove.error ?? start.error ?? stop.error;

  if (editing) {
    return (
      <li className="card space-y-2 p-4">
        <input className="input" aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={200} />
        <textarea
          className="input min-h-16"
          aria-label="Description"
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          maxLength={2000}
        />
        {update.error && <p className="text-sm text-red-600">{update.error.message}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          <button className="btn-primary" onClick={() => update.mutate(draft)} disabled={!draft.title.trim() || update.isPending}>
            Save
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className={`card p-4 ${isRunning ? "ring-2 ring-indigo-500/40" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h3 className={`font-medium ${task.status === "COMPLETED" ? "text-slate-500 line-through" : ""}`}>{task.title}</h3>
          {task.description && <p className="mt-0.5 text-sm text-slate-600">{task.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Status"
              value={task.status}
              onChange={(e) => update.mutate({ status: e.target.value as Status })}
              className={`rounded-full border-0 py-0.5 pr-7 pl-2.5 font-medium ${STATUS_STYLE[task.status]}`}
            >
              {Object.entries(STATUS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            <span className="text-slate-500" title="Total time tracked">
              ⏱ <span className="tabular-nums">{isRunning ? clock(total) : duration(total)}</span>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isRunning ? (
            <button className="btn bg-red-600 text-white hover:bg-red-700" onClick={() => stop.mutate()} disabled={stop.isPending}>
              ■ Stop
            </button>
          ) : (
            <button
              className="btn-secondary"
              onClick={() => start.mutate()}
              disabled={start.isPending || task.status === "COMPLETED"}
              title={task.status === "COMPLETED" ? "Reopen the task to track time" : "Start tracking"}
            >
              ▶ Start
            </button>
          )}
          <button className="btn-ghost" onClick={() => { setDraft({ title: task.title, description: task.description }); setEditing(true); }}>
            Edit
          </button>
          <button
            className="btn-danger"
            onClick={() => confirm(`Delete "${task.title}" and its time logs?`) && remove.mutate()}
            disabled={remove.isPending}
          >
            Delete
          </button>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error.message}</p>}
    </li>
  );
}
