import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ListTodo, Pencil, Plus, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { api, type Status, type Task } from "../api";
import { clock, duration, elapsedSeconds, useActiveTimer, useNow, useRefresh, useTimerActions } from "../lib";
import { DeleteButton, EmptyState, PageHeader, Skeleton, Spinner, STATUS_META, StatusSelect, TimerButton } from "../ui";

const FILTERS: (Status | "ALL")[] = ["ALL", "IN_PROGRESS", "PENDING", "COMPLETED"];
const ORDER: Record<Status, number> = { IN_PROGRESS: 0, PENDING: 1, COMPLETED: 2 };

export default function TasksPage() {
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api<{ tasks: Task[] }>("/tasks").then((r) => r.tasks) });
  const { data: running } = useActiveTimer();

  const all = tasks.data ?? [];
  const q = query.trim().toLowerCase();
  const shown = all
    .filter((t) => (filter === "ALL" || t.status === filter) && (!q || `${t.title} ${t.description}`.toLowerCase().includes(q)))
    // Running task first, then in progress → pending → completed.
    .sort((a, b) => Number(b.id === running?.taskId) - Number(a.id === running?.taskId) || ORDER[a.status] - ORDER[b.status]);
  const open = all.filter((t) => t.status !== "COMPLETED").length;

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={all.length ? `${open} open · ${all.length - open} completed` : "Plan your work and track the time it takes"}
      />
      <QuickAdd />

      <div className="mt-8 mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-xl [scrollbar-width:none] bg-slate-100 p-1" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const count = f === "ALL" ? all.length : all.filter((t) => t.status === f).length;
            const active = filter === f;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
                  active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {f === "ALL" ? "All" : STATUS_META[f].label}
                <span className={`rounded-md px-1.5 text-xs ${active ? "bg-slate-100 text-slate-600" : "text-slate-400"}`}>{count}</span>
              </button>
            );
          })}
        </div>
        {all.length > 3 && (
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input className="input py-2 pl-9" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tasks" />
          </div>
        )}
      </div>

      {tasks.isPending ? (
        <Skeleton />
      ) : tasks.isError ? (
        <p className="text-sm text-rose-600">{tasks.error.message}</p>
      ) : shown.length === 0 ? (
        all.length === 0 ? (
          <EmptyState icon={ListTodo} title="No tasks yet">
            Type something like <em>“follow up with designer”</em> above. AI will turn it into a clear task.
          </EmptyState>
        ) : (
          <EmptyState icon={Search} title="Nothing matches">Try another filter or search.</EmptyState>
        )
      ) : (
        <ul className="space-y-2.5">
          {shown.map((t) => (
            <TaskRow key={t.id} task={t} running={running?.taskId === t.id ? running.startedAt : null} />
          ))}
        </ul>
      )}
    </>
  );
}

type Suggestion = { title: string; description: string; source: "ai" | "fallback" };

function QuickAdd() {
  const refresh = useRefresh();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Suggestion | null>(null);

  const reset = () => {
    setText("");
    setDraft(null);
    inputRef.current?.focus();
  };
  const suggest = useMutation({
    mutationFn: () => api<{ suggestion: Suggestion }>("/tasks/suggest", "POST", { input: text }).then((r) => r.suggestion),
    onSuccess: (s) => {
      setDraft(s);
      if (s.source === "fallback") toast.info("AI is unavailable right now, so your text was kept as is.");
    },
  });
  const create = useMutation({
    mutationFn: (body: { title: string; description: string }) => api("/tasks", "POST", body),
    onSuccess: () => {
      toast.success("Task added");
      reset();
      refresh();
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) suggest.mutate();
  };
  const addAsTyped = () => text.trim() && create.mutate({ title: text.trim(), description: "" });

  if (draft) {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDraft(null);
    };
    return (
      <form
        className="card overflow-hidden border-indigo-200 ring-4 ring-indigo-500/5"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title: draft.title, description: draft.description });
        }}
        onKeyDown={onKey}
      >
        <div className="flex items-center gap-2 border-b border-indigo-100 bg-indigo-50/60 px-4 py-2.5 text-xs font-medium text-indigo-700">
          <Sparkles className="size-3.5" />
          {draft.source === "ai" ? "AI suggestion. Edit anything before saving." : "Review your task"}
          <span className="ml-auto truncate font-normal text-indigo-500">from “{text}”</span>
        </div>
        <div className="space-y-3 p-4">
          <input
            className="input text-base font-medium"
            aria-label="Title"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            maxLength={200}
            required
            autoFocus
          />
          <textarea
            className="input min-h-20 resize-y"
            aria-label="Description"
            placeholder="Add a description (optional)"
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            maxLength={2000}
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="btn-ghost mr-auto" onClick={() => setDraft(null)}>
              <X className="size-4" /> Back
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => create.mutate({ title: text.trim(), description: "" })}
              disabled={create.isPending}
            >
              Use my text instead
            </button>
            <button className="btn-primary" disabled={!draft.title.trim() || create.isPending}>
              {create.isPending ? <Spinner /> : <Plus className="size-4" />} Save task
            </button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card flex flex-col gap-2 p-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Sparkles className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-indigo-400" />
        <input
          ref={inputRef}
          className="w-full rounded-xl bg-transparent py-3 pr-3 pl-10 text-[15px] outline-none placeholder:text-slate-400"
          placeholder="What do you need to do? e.g. “follow up with designer”"
          aria-label="New task"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
        />
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1 sm:flex-none" onClick={addAsTyped} disabled={!text.trim() || create.isPending}>
          Add as typed
        </button>
        <button className="btn-primary flex-1 sm:flex-none" disabled={!text.trim() || suggest.isPending}>
          {suggest.isPending ? <Spinner /> : <Sparkles className="size-4" />}
          {suggest.isPending ? "Thinking…" : "Create with AI"}
        </button>
      </div>
    </form>
  );
}

function TaskRow({ task, running }: { task: Task; running: string | null }) {
  const refresh = useRefresh();
  const now = useNow(!!running);
  const { start, stop, busy } = useTimerActions();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: task.title, description: task.description });

  const update = useMutation({
    mutationFn: (body: Partial<Pick<Task, "title" | "description" | "status">>) => api(`/tasks/${task.id}`, "PATCH", body),
    onSuccess: (_d, body) => {
      setEditing(false);
      if (body.status === "COMPLETED") toast.success(`Completed “${task.title}”`);
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => api(`/tasks/${task.id}`, "DELETE"),
    onSuccess: () => toast.success("Task deleted"),
    onSettled: refresh,
  });

  const done = task.status === "COMPLETED";
  const total = task.totalSeconds + (running ? elapsedSeconds(running, now) : 0);

  if (editing) {
    return (
      <li className="card space-y-3 p-4">
        <input
          className="input font-medium"
          aria-label="Title"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          maxLength={200}
          autoFocus
        />
        <textarea
          className="input min-h-20 resize-y"
          aria-label="Description"
          placeholder="Description"
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          maxLength={2000}
        />
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          <button className="btn-primary" onClick={() => update.mutate(draft)} disabled={!draft.title.trim() || update.isPending}>
            Save changes
          </button>
        </div>
      </li>
    );
  }

  return (
    <li
      className={`group card flex gap-3.5 p-4 transition sm:items-center ${
        running ? "border-rose-200 ring-4 ring-rose-500/5" : "hover:border-slate-300"
      } ${done ? "bg-slate-50/50" : ""}`}
    >
      <TimerButton
        running={!!running}
        disabled={busy || (done && !running)}
        title={done ? "Reopen the task to track time" : undefined}
        onClick={() => (running ? stop.mutate() : start.mutate(task.id))}
      />
      <div className="min-w-0 flex-1">
        <h3 className={`font-medium leading-snug ${done ? "text-slate-400 line-through decoration-slate-300" : "text-slate-900"}`}>{task.title}</h3>
        {task.description && <p className={`mt-0.5 line-clamp-2 text-sm ${done ? "text-slate-400" : "text-slate-500"}`}>{task.description}</p>}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <StatusSelect value={task.status} onChange={(status) => update.mutate({ status })} disabled={update.isPending} />
          <span className="sm:hidden">
            <TimeBadge seconds={total} running={!!running} />
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end justify-between gap-2 self-stretch">
        <span className="hidden sm:block">
          <TimeBadge seconds={total} running={!!running} />
        </span>
        <div className="flex items-center opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button
            className="icon-btn"
            aria-label="Edit task"
            title="Edit"
            onClick={() => {
              setDraft({ title: task.title, description: task.description });
              setEditing(true);
            }}
          >
            <Pencil className="size-4" />
          </button>
          <DeleteButton onConfirm={() => remove.mutate()} label="Delete task" />
        </div>
      </div>
    </li>
  );
}

function TimeBadge({ seconds, running }: { seconds: number; running: boolean }) {
  return (
    <span
      className={`rounded-lg px-2 py-1 font-mono text-xs font-medium tabular-nums ${
        running ? "bg-rose-50 text-rose-700" : seconds ? "bg-slate-100 text-slate-600" : "text-slate-400"
      }`}
      title="Total time tracked"
    >
      {running ? clock(seconds) : seconds ? duration(seconds) : "No time yet"}
    </span>
  );
}
