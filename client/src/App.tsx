import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChartColumn, Clock, ListTodo, LogOut, Square } from "lucide-react";
import { api, ApiError, type User } from "./api";
import { clock, elapsedSeconds, useActiveTimer, useNow, useTimerActions } from "./lib";
import { Brand, Spinner } from "./ui";
import AuthPage from "./pages/AuthPage";
import TasksPage from "./pages/TasksPage";
import TimeLogsPage from "./pages/TimeLogsPage";

const TodayPage = lazy(() => import("./pages/TodayPage")); // keeps the chart library out of the first load

const NAV = [
  { to: "/", label: "Focus", icon: ListTodo, end: true },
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
      <div className="grid min-h-dvh place-items-center text-accent">
        <Spinner className="size-6" />
      </div>
    );
  if (me.isError)
    return <div className="grid min-h-dvh place-items-center px-4 text-center text-muted">Can't reach the server. Refresh the page to try again.</div>;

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

function Tabs({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav aria-label="Main navigation" className={`flex gap-1 rounded-xl p-1 ${mobile ? "border border-line bg-white shadow-lg shadow-ink/10" : "bg-canvas"}`}>
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-accent ${mobile ? "flex-1 flex-col gap-1 px-2 text-xs" : ""} ${
              isActive ? "bg-accent-soft text-accent-hover" : "text-muted hover:bg-accent-soft/60 hover:text-ink"
            }`
          }
        >
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function Shell({ user }: { user: User }) {
  const qc = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", "POST"),
    onSuccess: () => {
      qc.setQueryData(["me"], null);
      qc.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== "me" });
      qc.getMutationCache().clear();
    },
  });
  const initials = user.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const { pathname } = useLocation();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Brand />
          <div className="hidden md:block">
            <Tabs />
          </div>
          <div className="flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-hover" title={`${user.name} (${user.email})`}>
              {initials}
            </div>
            <button className="icon-btn" onClick={() => logout.mutate()} disabled={logout.isPending} aria-label="Log out" title="Log out">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 pb-40 sm:px-6 sm:pt-8 md:pb-24">
        <Suspense fallback={<div className="grid h-40 place-items-center text-accent"><Spinner /></div>}>
          <div key={pathname} className="animate-rise">
            <Outlet />
          </div>
        </Suspense>
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <TimerDock hidden={pathname === "/"} />
        <div className="pointer-events-auto w-full md:hidden">
          <Tabs mobile />
        </div>
      </div>
    </div>
  );
}

/** Floating timer for pages without the big hero. Always mounted so the tab title keeps ticking. */
function TimerDock({ hidden }: { hidden: boolean }) {
  const { data: running } = useActiveTimer();
  const now = useNow(!!running);
  const { stop } = useTimerActions();
  const elapsed = running ? clock(elapsedSeconds(running.startedAt, now)) : null;

  useEffect(() => {
    document.title = elapsed && running ? `${elapsed} · ${running.task.title}` : "Tasktime";
    return () => {
      document.title = "Tasktime";
    };
  }, [elapsed, running]);

  if (!running || hidden) return null;
  return (
    <div className="pointer-events-auto flex w-full max-w-md animate-rise items-center gap-3 rounded-xl border border-rose-200 bg-white py-2 pr-2 pl-4 shadow-lg shadow-ink/10">
      <span className="size-2 shrink-0 rounded-full bg-rose-600" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{running.task.title}</span>
      <span className="font-display text-lg font-semibold text-rose-700 tabular-nums">{elapsed}</span>
      <button className="btn bg-rose-700 px-3 text-white hover:bg-rose-800" onClick={() => stop.mutate()} disabled={stop.isPending}>
        <Square className="size-3 fill-current" /> Stop
      </button>
    </div>
  );
}
