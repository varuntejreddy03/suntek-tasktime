import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import confetti from "canvas-confetti";
import { Check, ListTodo, Pencil, Plus, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { api, type Status, type Task } from "../api";
import { clock, duration, elapsedSeconds, useActiveTimer, useNow, useRefresh, useTimerActions } from "../lib";
import FocusHero from "../FocusHero";
import { DeleteButton, EmptyState, PageHeader, Skeleton, Spinner, STATUS_META, StatusSelect, taskColor, TimerButton } from "../ui";

const FILTERS: (Status | "ALL")[] = ["ALL", "IN_PROGRESS", "PENDING", "COMPLETED"];
const ORDER: Record<Status, number> = { IN_PROGRESS: 0, PENDING: 1, COMPLETED: 2 };

export default function TasksPage() {
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api<{ tasks: Task[] }>("/tasks").then((r) => r.tasks) });
  const { data: running } = useActiveTimer();
  const [listRef] = useAutoAnimate();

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
        title="Focus"
        subtitle={new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
      />
      <FocusHero tasks={all} />

      <div className="mt-7 mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 sm:mt-8">
        <h2 className="font-display text-2xl font-bold tracking-tight">Your tasks</h2>
        <p className="text-sm text-muted">
          {open} open · {all.length - open} done
        </p>
      </div>
      <QuickAdd />
      <div className="mt-4 mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const count = f === "ALL" ? all.length : all.filter((t) => t.status === f).length;
            const active = filter === f;
            return (
              <button
                key={f}
                aria-pressed={active}
                onClick={() => setFilter(f)}
                className={`btn min-h-8 gap-1 px-2 py-1.5 text-xs sm:px-3 sm:text-sm ${
                  active ? "bg-accent-soft text-accent-hover" : "text-muted hover:bg-white hover:text-ink"
                }`}
              >
                {f === "ALL" ? "All" : STATUS_META[f].label}
                <span className={`rounded-md px-1 text-xs tabular-nums ${active ? "bg-white/80" : "text-muted"}`}>{count}</span>
              </button>
            );
          })}
        </div>
        {all.length > 3 && (
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" />
            <input className="input py-2 pl-9" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tasks" />
          </div>
        )}
      </div>

      {tasks.isPending ? (
        <Skeleton />
      ) : tasks.isError ? (
        <p className="text-sm text-rose-800" role="alert">{tasks.error.message}</p>
      ) : shown.length === 0 ? (
        all.length === 0 ? (
          <EmptyState icon={ListTodo} title="No tasks yet">
            Type something like <em>“follow up with designer”</em> above. AI will turn it into a clear task.
          </EmptyState>
        ) : (
          <EmptyState icon={Search} title="Nothing matches">Try another filter or search.</EmptyState>
        )
      ) : (
        <ul ref={listRef} className="space-y-2">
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
  // "N" jumps to the new-task box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
      setText("");
      setDraft(null);
      refresh();
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) suggest.mutate();
  };
  const addAsTyped = () => create.mutate({ title: text.trim().slice(0, 200), description: "" });

  if (draft) {
    return (
      <form
        className="card overflow-hidden border-accent/40"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title: draft.title, description: draft.description });
        }}
        onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-accent-soft px-4 py-2.5 text-xs font-semibold text-accent-hover">
          {draft.source === "ai" ? "AI suggestion. Edit anything before saving." : "Review your task"}
          <span className="max-w-full truncate font-normal text-muted">from “{text}”</span>
        </div>
        <div className="space-y-3 p-4">
          <input
            className="input font-display text-lg font-medium"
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
            <button type="button" className="btn-secondary" onClick={addAsTyped} disabled={create.isPending}>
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
    <form
      onSubmit={onSubmit}
      className="card group flex flex-col gap-2 p-2 transition focus-within:border-accent/65 focus-within:ring-3 focus-within:ring-accent/10 sm:flex-row sm:items-center"
    >
      <div className="relative min-w-0 flex-1">
        <Plus className="pointer-events-none absolute top-1/2 left-2.5 size-5 -translate-y-1/2 text-accent" />
        <input
          ref={inputRef}
          className="w-full bg-transparent py-3 pr-2 pl-9 text-sm text-ink outline-none placeholder:text-slate-500 sm:pr-9"
          placeholder="Add a task, e.g. follow up with the designer"
          aria-label="New task"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
        />
        <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded-md border border-line bg-canvas px-1.5 text-xs text-muted group-focus-within:hidden sm:block">
          N
        </kbd>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={addAsTyped} disabled={!text.trim() || create.isPending}>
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

function celebrate(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  confetti({
    particleCount: 90,
    spread: 75,
    startVelocity: 32,
    origin: { x: (r.x + r.width / 2) / innerWidth, y: (r.y + r.height / 2) / innerHeight },
    colors: ["#a78bfa", "#e879f9", "#22d3ee", "#34d399"],
    disableForReducedMotion: true,
  });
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
      className={`card relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 overflow-hidden py-3 pr-3 pl-4 transition sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-x-4 sm:pr-4 sm:pl-5 ${
        running ? "border-rose-200 bg-rose-50/40" : "focus-within:border-accent/40 hover:border-accent/30"
      }`}
    >
      <span className="absolute inset-y-4 left-0 w-1 rounded-r-full" style={{ background: taskColor(task.id) }} aria-hidden />
      <TimerButton
        running={!!running}
        disabled={busy || (done && !running)}
        title={done ? "Reopen the task to track time" : undefined}
        onClick={() => (running ? stop.mutate() : start.mutate(task.id))}
      />
      <div className="min-w-0">
        <h3 className={`font-semibold leading-snug [overflow-wrap:anywhere] ${done ? "text-muted line-through" : "text-ink"}`}>{task.title}</h3>
        {task.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted [overflow-wrap:anywhere]">{task.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusSelect value={task.status} onChange={(status) => update.mutate({ status })} disabled={update.isPending} />
          <button
            className={`btn min-h-7 gap-1 rounded-full border px-2.5 py-1 text-xs ${
              done ? "border-line text-muted hover:bg-canvas" : "border-accent/25 text-accent hover:bg-accent-soft"
            }`}
            disabled={update.isPending}
            onClick={(e) => {
              if (!done) celebrate(e.currentTarget);
              update.mutate({ status: done ? "PENDING" : "COMPLETED" });
            }}
          >
            {!done && <Check className="size-3" strokeWidth={3} />}
            {done ? "Reopen" : "Done"}
          </button>
        </div>
      </div>
      <div className="col-start-2 flex flex-wrap items-center justify-between gap-x-3 sm:col-start-auto sm:justify-end">
        <TimeBadge seconds={total} running={!!running} />
        <div className="flex items-center">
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
      className={`font-display rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${
        running ? "bg-rose-100 text-rose-800" : seconds ? "bg-canvas text-ink" : "text-muted"
      }`}
      title="Total time tracked"
    >
      {running ? clock(seconds) : seconds ? duration(seconds) : "No time yet"}
    </span>
  );
}
