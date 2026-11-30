import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type User } from "../api";
import { clock, useNow } from "../lib";
import { Brand, Spinner } from "../ui";

// Seeded by server/prisma/seed.ts; also listed in the README for reviewers.
const DEMO = { email: "demo@tasktime.dev", password: "Demo@12345" };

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
    <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-[1.15fr_1fr]">
      <section className="hidden rounded-3xl border border-line bg-linear-to-br from-[#e8f5ee] to-[#f6fbf8] p-10 lg:block xl:p-14">
        <Brand large />
        <h2 className="mt-10 font-display text-6xl leading-[1.05] font-bold tracking-tight">
          Make every
          <br />
          <span className="text-accent">hour count.</span>
        </h2>
        <p className="mt-5 max-w-md text-lg text-muted">
          Type a rough note, let AI sharpen it, press play. Tasktime shows exactly where your day went.
        </p>
        <Preview />
      </section>

      <main className="mx-auto w-full max-w-sm animate-rise [animation-delay:100ms]">
        <div className="mb-8 flex justify-center lg:hidden">
          <Brand large />
        </div>
        <div className="card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight">{isLogin ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-muted">{isLogin ? "Log in to pick up where you left off." : "Start tracking in under a minute."}</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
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
              <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800" role="alert">{submit.error.message}</p>
            )}
            <button className="btn-primary w-full py-2.5" disabled={submit.isPending}>
              {submit.isPending && <Spinner />}
              {isLogin ? "Log in" : "Create account"}
            </button>
          </form>

          {isLogin && (
            <button className="btn-secondary mt-3 w-full py-2.5" onClick={() => submit.mutate(DEMO)} disabled={submit.isPending}>
              Try the demo account
            </button>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link to={isLogin ? "/signup" : "/login"} className="font-medium text-accent hover:underline">
            {isLogin ? "Create an account" : "Log in"}
          </Link>
        </p>
      </main>
    </div>
  );
}

/** Decorative live-timer card showing what the app does. */
function Preview() {
  const now = useNow();
  const [opened] = useState(() => Date.now() - 25 * 60_000);
  return (
    <div className="card mt-8 max-w-md p-5" aria-hidden>
      <p className="text-xs text-slate-500">
        You typed <span className="text-ink">“follow up with designer”</span>
      </p>
      <p className="mt-2 font-display text-lg font-semibold text-ink">Follow Up With UI Designer</p>
      <p className="text-sm text-muted">Confirm when the wireframes will be ready.</p>
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3">
        <span className="flex items-center gap-2 text-xs font-medium text-rose-800">
          <span className="size-2 rounded-full bg-rose-600" /> Tracking
        </span>
        <span className="font-display text-2xl font-semibold text-ink tabular-nums">{clock((now - opened) / 1000)}</span>
      </div>
    </div>
  );
}
