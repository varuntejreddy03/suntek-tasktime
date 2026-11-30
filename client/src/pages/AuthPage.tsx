import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChartColumn, Sparkles, Timer } from "lucide-react";
import { api, type User } from "../api";
import { Spinner } from "../ui";

// Seeded by server/prisma/seed.ts; also listed in the README for reviewers.
const DEMO = { email: "demo@tasktime.dev", password: "Demo@12345" };

const FEATURES = [
  { icon: Sparkles, title: "Write tasks how you think them", text: "AI turns “follow up with designer” into a clear, actionable task." },
  { icon: Timer, title: "One-click time tracking", text: "Start and stop a live timer on any task. Every session is logged." },
  { icon: ChartColumn, title: "See where your day went", text: "A daily summary and weekly chart of your focused time." },
];

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const qc = useQueryClient();
  const isLogin = mode === "login";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const submit = useMutation({
    mutationFn: (body: Partial<typeof form>) => api<{ user: User }>(`/auth/${body.name !== undefined ? "signup" : "login"}`, "POST", body),
    onSuccess: ({ user }) => qc.setQueryData(["me"], user),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.mutate(isLogin ? { email: form.email, password: form.password } : form);
  };
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-12 text-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-xl bg-white/15"><Timer className="size-5" /></div>
          <span className="text-lg font-semibold tracking-tight">Tasktime</span>
        </div>
        <div className="my-auto max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">Know what you did today, not just what you planned.</h2>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Icon className="size-5" /></div>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-indigo-100">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute -right-24 -bottom-24 size-96 rounded-full bg-white/5" aria-hidden />
      </aside>

      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white"><Timer className="size-5" /></div>
            <span className="text-lg font-semibold tracking-tight">Tasktime</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{isLogin ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-slate-500">{isLogin ? "Log in to pick up where you left off." : "Start tracking your tasks in under a minute."}</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            {!isLogin && (
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input id="name" className="input" value={form.name} onChange={set("name")} required autoComplete="name" autoFocus />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="input" value={form.email} onChange={set("email")} required autoComplete="email" autoFocus={isLogin} />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                value={form.password}
                onChange={set("password")}
                required
                minLength={isLogin ? 1 : 8}
                autoComplete={isLogin ? "current-password" : "new-password"}
              />
              {!isLogin && <p className="mt-1.5 text-xs text-slate-500">At least 8 characters.</p>}
            </div>
            {submit.error && (
              <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">{submit.error.message}</p>
            )}
            <button className="btn-primary w-full py-2.5" disabled={submit.isPending}>
              {submit.isPending && <Spinner />}
              {isLogin ? "Log in" : "Create account"}
            </button>
          </form>

          {isLogin && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
              </div>
              <button className="btn-secondary w-full py-2.5" onClick={() => submit.mutate(DEMO)} disabled={submit.isPending}>
                <Sparkles className="size-4 text-indigo-500" /> Try the demo account
              </button>
            </>
          )}

          <p className="mt-8 text-center text-sm text-slate-600">
            {isLogin ? "New here? " : "Already have an account? "}
            <Link to={isLogin ? "/signup" : "/login"} className="font-medium text-indigo-600 hover:text-indigo-500">
              {isLogin ? "Create an account" : "Log in"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
