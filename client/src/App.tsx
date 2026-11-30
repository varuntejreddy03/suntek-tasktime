import { useEffect } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type User } from "./api";
import { clock, elapsedSeconds, useActiveTimer, useNow, useRefresh } from "./lib";
import AuthPage from "./pages/AuthPage";
import TasksPage from "./pages/TasksPage";
import TimeLogsPage from "./pages/TimeLogsPage";
import TodayPage from "./pages/TodayPage";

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

  if (me.isPending) return <div className="grid min-h-screen place-items-center text-slate-500">Loading…</div>;
  if (me.isError)
    return <div className="grid min-h-screen place-items-center text-red-600">Can't reach the server. Refresh to retry.</div>;

  return (
    <BrowserRouter>
      <Routes>
        {me.data ? (
          <Route element={<Layout user={me.data} />}>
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

function Layout({ user }: { user: User }) {
  const qc = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", "POST"),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(["me"], null);
    },
  });
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-4 py-3">
          <span className="mr-2 font-semibold tracking-tight">⏱ Tasktime</span>
          <nav className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
            <NavLink to="/" end className={link}>Tasks</NavLink>
            <NavLink to="/logs" className={link}>Time logs</NavLink>
            <NavLink to="/today" className={link}>Today</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-sm text-slate-500 sm:inline">{user.name}</span>
            <button className="btn-ghost" onClick={() => logout.mutate()} disabled={logout.isPending}>
              Log out
            </button>
          </div>
        </div>
        <TimerBar />
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

function TimerBar() {
  const { data: running } = useActiveTimer();
  const now = useNow(!!running);
  const refresh = useRefresh();
  const stop = useMutation({ mutationFn: () => api("/timer/stop", "POST"), onSettled: refresh });
  const elapsed = running ? clock(elapsedSeconds(running.startedAt, now)) : null;

  useEffect(() => {
    document.title = elapsed && running ? `${elapsed} · ${running.task.title}` : "Tasktime";
  }, [elapsed, running]);

  if (!running) return null;
  return (
    <div className="border-t border-indigo-100 bg-indigo-50">
      <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-2 text-sm">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-indigo-400 opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-indigo-600" />
        </span>
        <span className="min-w-0 flex-1 truncate text-indigo-900">
          Tracking <strong>{running.task.title}</strong>
        </span>
        <span className="font-mono tabular-nums text-indigo-900" aria-live="off">{elapsed}</span>
        <button className="btn bg-indigo-600 py-1 text-white hover:bg-indigo-700" onClick={() => stop.mutate()} disabled={stop.isPending}>
          Stop
        </button>
      </div>
    </div>
  );
}
