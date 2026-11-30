import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Loader2, Play, Square, Timer, Trash2, X, type LucideIcon } from "lucide-react";
import type { Status } from "./api";

export const STATUS_META: Record<Status, { label: string; pill: string; dot: string }> = {
  PENDING: { label: "Pending", pill: "bg-slate-100 text-slate-700", dot: "bg-slate-500" },
  IN_PROGRESS: { label: "In progress", pill: "bg-amber-50 text-amber-900", dot: "bg-amber-600" },
  COMPLETED: { label: "Completed", pill: "bg-accent-soft text-accent-hover", dot: "bg-accent" },
};

// Keep each task's color consistent across the list, timeline, and charts.
const TASK_COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9"];
export const taskColor = (id: string) =>
  TASK_COLORS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % TASK_COLORS.length];

export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`grid place-items-center rounded-lg bg-accent text-white ${large ? "size-10" : "size-9"}`}
      >
        <Timer className={large ? "size-5" : "size-4"} />
      </div>
      <span className={`font-display font-bold tracking-tight text-ink ${large ? "text-2xl" : "text-xl"}`}>Tasktime</span>
    </div>
  );
}

export function StatusSelect({ value, onChange, disabled }: { value: Status; onChange: (s: Status) => void; disabled?: boolean }) {
  const meta = STATUS_META[value];
  return (
    <label className={`relative inline-flex min-h-7 items-center gap-1.5 rounded-full py-1 pr-7 pl-2.5 text-xs font-medium focus-within:ring-2 focus-within:ring-accent ${meta.pill}`}>
      <span className={`size-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 opacity-60" aria-hidden />
      <select
        aria-label="Status"
        className="absolute inset-0 cursor-pointer opacity-0"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as Status)}
      >
        {Object.entries(STATUS_META).map(([v, m]) => (
          <option key={v} value={v}>{m.label}</option>
        ))}
      </select>
    </label>
  );
}

export function TimerButton({ running, onClick, disabled, title }: { running: boolean; onClick: () => void; disabled?: boolean; title?: string }) {
  const label = title ?? (running ? "Stop tracking" : "Start tracking");
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        running
          ? "bg-rose-700 text-white hover:bg-rose-800"
          : "bg-accent-soft text-accent hover:bg-accent hover:text-white"
      }`}
    >
      {running ? <Square className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
    </button>
  );
}

/** Trash icon that asks "Delete?" inline instead of a browser confirm(). */
export function DeleteButton({ onConfirm, label = "Delete" }: { onConfirm: () => void; label?: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="icon-btn hover:bg-rose-50 hover:text-rose-800" onClick={() => setAsking(true)} aria-label={label} title={label}>
        <Trash2 className="size-4" />
      </button>
    );
  return (
    <span className="flex items-center gap-0.5 rounded-lg bg-rose-50 py-0.5 pr-0.5 pl-2.5 text-xs font-medium text-rose-800">
      Delete?
      <button className="icon-btn size-7 min-h-7 text-rose-800 hover:bg-rose-100 hover:text-rose-900" onClick={onConfirm} aria-label="Confirm delete">
        <Check className="size-4" />
      </button>
      <button className="icon-btn size-7 min-h-7 text-rose-800 hover:bg-rose-100 hover:text-rose-900" onClick={() => setAsking(false)} aria-label="Cancel delete">
        <X className="size-4" />
      </button>
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-xl bg-accent-soft text-accent">
        <Icon className="size-6" />
      </div>
      <p className="font-display text-lg font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const Spinner = ({ className = "size-4" }: { className?: string }) => <Loader2 className={`animate-spin ${className}`} />;

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-2xl border border-line bg-white" />
      ))}
    </div>
  );
}
