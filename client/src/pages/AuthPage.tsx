import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChartColumn, ListChecks, Timer } from "lucide-react";
import { api, type User } from "../api";
import { Brand, Spinner } from "../ui";

// Seeded by server/src/lib/demo.ts and reset daily; also listed in the README for reviewers.
const DEMO = { email: "demo@tasktime.dev", password: "Demo@12345" };

const FEATURES = [
  { icon: ListChecks, title: "Natural-language tasks", text: "Type “follow up with designer”. AI writes a clear title and description." },
  { icon: Timer, title: "One-click live timer", text: "Start and stop on any task. Every session is saved as a time log." },
  { icon: ChartColumn, title: "Daily summary", text: "See what you worked on, finished and still have open, plus your week." },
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
  const tryDemo = () => submit.mutate(DEMO);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="flex items-center justify-between">
        <Brand />
        <button className="btn-ghost" onClick={tryDemo} disabled={submit.isPending}>
          Try the demo →
        </button>
      </header>

      <div className="mt-8 grid gap-10 lg:mt-12 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-14">
        <section className="animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            <span className="size-1.5 rounded-full bg-accent" /> Tasks + time tracking
          </p>
          <h1 className="mt-4 font-display text-4xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
            Know where your <span className="text-accent">hours</span> actually go.
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted sm:text-lg">
            Write tasks the way you think them, press play, and get an honest summary of your day.
          </p>
          <ul className="mt-7 grid gap-4 sm:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3 sm:block">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-accent shadow-sm ring-1 ring-line">
                  <Icon className="size-4.5" />
                </div>
                <div className="sm:mt-3">
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-0.5 text-sm text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-10 hidden lg:block">
            <DemoVideo />
          </div>
        </section>

        <main className="w-full animate-rise [animation-delay:80ms] lg:sticky lg:top-10 lg:self-start">
          <div className="card mx-auto max-w-md p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold tracking-tight">{isLogin ? "Welcome back" : "Create your account"}</h2>
            <p className="mt-1 text-sm text-muted">{isLogin ? "Log in to pick up where you left off." : "Start tracking in under a minute."}</p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              {!isLogin && (
                <div>
                  <label className="label" htmlFor="name">Name</label>
                  <input id="name" className="input" value={form.name} onChange={set("name")} required autoComplete="name" />
                </div>
              )}
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input id="email" type="email" className="input" value={form.email} onChange={set("email")} required autoComplete="email" />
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

            <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
            </div>
            <button className="btn-secondary w-full py-2.5" onClick={tryDemo} disabled={submit.isPending}>
              Try the demo account
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">Sample tasks and a week of time logs, reset every day.</p>
          </div>
          <p className="mt-5 text-center text-sm text-muted">
            {isLogin ? "New here? " : "Already have an account? "}
            <Link to={isLogin ? "/signup" : "/login"} className="font-semibold text-accent hover:underline">
              {isLogin ? "Create an account" : "Log in"}
            </Link>
          </p>
        </main>

        <div className="lg:hidden">
          <DemoVideo />
        </div>
      </div>
    </div>
  );
}

/** Recorded walkthrough of the real app in a browser frame. */
function DemoVideo() {
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-28px_rgba(22,39,35,0.35)]">
      <div className="flex items-center gap-2 border-b border-line bg-canvas px-4 py-2.5" aria-hidden>
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="mx-auto rounded-md bg-white px-3 py-0.5 text-xs text-muted ring-1 ring-line">suntek.varuntej.in</span>
      </div>
      <video
        className="block aspect-[16/10] w-full bg-canvas"
        poster="/demo-poster.jpg"
        autoPlay={!reduced}
        controls={reduced}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="Demo: create a task with AI, start the timer, complete a task, and view the daily summary"
      >
        <source src="/demo.mp4" type="video/mp4" />
      </video>
      <figcaption className="border-t border-line px-4 py-2.5 text-xs text-muted">
        AI task → live timer → mark done → daily summary. Recorded from this app.
      </figcaption>
    </figure>
  );
}
