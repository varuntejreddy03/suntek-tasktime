import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Circle, CircleCheck, CircleDot, Loader2, Play, Square, Trash2, X, type LucideIcon } from "lucide-react";
import type { Status } from "./api";

export const STATUS_META: Record<Status, { label: string; icon: LucideIcon; pill: string; dot: string }> = {
  PENDING: { label: "Pending", icon: Circle, pill: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
  IN_PROGRESS: { label: "In progress", icon: CircleDot, pill: "bg-amber-100/70 text-amber-800", dot: "bg-amber-500" },
  COMPLETED: { label: "Completed", icon: CircleCheck, pill: "bg-emerald-100/70 text-emerald-800", dot: "bg-emerald-500" },
};

export function StatusSelect({ value, onChange, disabled }: { value: Status; onChange: (s: Status) => void; disabled?: boolean }) {
  const meta = STATUS_META[value];
  const Icon = meta.icon;
  return (
    <label className={`relative inline-flex items-center gap-1.5 rounded-full py-1 pr-7 pl-2.5 text-xs font-medium ${meta.pill}`}>
      <Icon className="size-3.5" aria-hidden />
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
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title ?? (running ? "Stop tracking" : "Start tracking")}
      aria-label={title ?? (running ? "Stop tracking" : "Start tracking")}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
        running ? "bg-rose-500 text-white shadow-md shadow-rose-500/30 hover:bg-rose-600" : "bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white"
      }`}
    >
      {running && <span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-30" />}
      {running ? <Square className="relative size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
    </button>
  );
}

/** Trash icon that asks "Delete?" inline instead of a browser confirm(). */
export function DeleteButton({ onConfirm, label = "Delete" }: { onConfirm: () => void; label?: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="icon-btn hover:bg-rose-50 hover:text-rose-600" onClick={() => setAsking(true)} aria-label={label} title={label}>
        <Trash2 className="size-4" />
      </button>
    );
  return (
    <span className="flex items-center gap-0.5 rounded-xl bg-rose-50 py-0.5 pr-0.5 pl-2.5 text-xs font-medium text-rose-700">
      Delete?
      <button className="icon-btn size-7 text-rose-700 hover:bg-rose-100" onClick={onConfirm} aria-label="Confirm delete">
        <Check className="size-4" />
      </button>
      <button className="icon-btn size-7 text-rose-700 hover:bg-rose-100" onClick={() => setAsking(false)} aria-label="Cancel delete">
        <X className="size-4" />
      </button>
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Icon className="size-6" />
      </div>
      <p className="font-medium text-slate-900">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const Spinner = ({ className = "size-4" }: { className?: string }) => <Loader2 className={`animate-spin ${className}`} />;

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card h-20 animate-pulse bg-slate-100/60" />
      ))}
    </div>
  );
}
