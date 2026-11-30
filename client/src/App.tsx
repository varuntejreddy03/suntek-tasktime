import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChartColumn, Clock, ListTodo, LogOut, Timer } from "lucide-react";
import { api, ApiError, type User } from "./api";
import { clock, elapsedSeconds, useActiveTimer, useNow, useTimerActions } from "./lib";
import { Spinner } from "./ui";
import AuthPage from "./pages/AuthPage";
import TasksPage from "./pages/TasksPage";
import TimeLogsPage from "./pages/TimeLogsPage";

const TodayPage = lazy(() => import("./pages/TodayPage")); // keeps the chart library out of the first load

const NAV = [
  { to: "/", label: "Tasks", icon: ListTodo, end: true },
  { to: "/logs", label: "Time logs", icon: Clock },
  { to: "/today", label: "Today", icon: ChartColumn },
];

export default function App() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () =>
      api<{ user: User }>("/auth/me")
        .then((r) => r.user)
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) return null;
          throw e;
        }),
    staleTime: Infinity,
  });

  if (me.isPending)
    return (
      <div className="grid min-h-dvh place-items-center text-slate-400">
        <Spinner className="size-6" />
      </div>
    );
  if (me.isError)
    return <div className="grid min-h-dvh place-items-center px-4 text-center text-slate-600">Can't reach the server. Refresh the page to try again.</div>;

  return (
    <BrowserRouter>
      <Routes>
        {me.data ? (
          <Route element={<Shell user={me.data} />}>
            <Route index element={<TasksPage />} />
            <Route path="logs" element={<TimeLogsPage />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        ) : (
          <>
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="signup" element={<AuthPage mode="signup" />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-8 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/30">
        <Timer className="size-4.5" />
      </div>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">Tasktime</span>
    </div>
  );
}

function Shell({ user }: { user: User }) {
  const qc = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", "POST"),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(["me"], null);
    },
  });
  const initials = user.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="min-h-dvh bg-slate-50 lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-5 lg:flex">
        <div className="px-2"><Brand /></div>
        <nav className="mt-8 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
              <Icon className="size-4.5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-6"><TimerCard /></div>
        <div className="mt-auto flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{initials}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <button className="icon-btn" onClick={() => logout.mutate()} disabled={logout.isPending} aria-label="Log out" title="Log out">
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <button className="btn-ghost px-2.5" onClick={() => logout.mutate()} disabled={logout.isPending}>
          <LogOut className="size-4" /> Log out
        </button>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6 pb-40 sm:px-6 lg:pt-10 lg:pb-12">
        <Suspense fallback={<div className="grid h-40 place-items-center text-slate-400"><Spinner /></div>}>
          <Outlet />
        </Suspense>
      </main>

      {/* Mobile: running timer + bottom tabs */}
      <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden">
        <div className="px-3 pb-2"><TimerCard compact /></div>
        <nav className="grid grid-cols-3 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive ? "text-indigo-600" : "text-slate-500"}`
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}

function TimerCard({ compact = false }: { compact?: boolean }) {
  const { data: running } = useActiveTimer();
  const now = useNow(!!running);
  const { stop } = useTimerActions();
  const elapsed = running ? clock(elapsedSeconds(running.startedAt, now)) : null;

  useEffect(() => {
    if (compact) return; // only one copy writes the tab title
    document.title = elapsed && running ? `${elapsed} · ${running.task.title}` : "Tasktime";
  }, [compact, elapsed, running]);

  if (!running) {
    if (compact) return null;
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
        No timer running.
        <br />
        Press <span className="font-medium text-slate-700">▶</span> on a task to start.
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/20 ${compact ? "p-3" : "flex-col items-stretch p-4"}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="relative flex size-2 shrink-0">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-rose-500" />
        </span>
        <span className="truncate text-xs text-slate-300">{running.task.title}</span>
      </div>
      <div className={`flex items-center gap-3 ${compact ? "" : "justify-between"}`}>
        <span className={`font-mono font-semibold tabular-nums ${compact ? "text-base" : "text-2xl"}`}>{elapsed}</span>
        <button
          className="btn bg-rose-500 px-3 py-1.5 text-white hover:bg-rose-600"
          onClick={() => stop.mutate()}
          disabled={stop.isPending}
          aria-label="Stop timer"
        >
          <span className="size-2.5 rounded-[2px] bg-white" /> Stop
        </button>
      </div>
    </div>
  );
}
