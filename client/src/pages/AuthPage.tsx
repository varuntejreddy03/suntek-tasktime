import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type User } from "../api";

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const submit = useMutation({
    mutationFn: () =>
      api<{ user: User }>(`/auth/${mode}`, "POST", mode === "login" ? { email: form.email, password: form.password } : form),
    onSuccess: ({ user }) => qc.setQueryData(["me"], user),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.mutate();
  };
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const isLogin = mode === "login";

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">⏱ Tasktime</h1>
        <p className="mb-6 text-center text-sm text-slate-500">
          {isLogin ? "Log in to track your tasks and time" : "Create an account to get started"}
        </p>
        <form onSubmit={onSubmit} className="card space-y-4 p-6">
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
            {!isLogin && <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>}
          </div>
          {submit.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{submit.error.message}</p>}
          <button className="btn-primary w-full" disabled={submit.isPending}>
            {submit.isPending ? "Please wait…" : isLogin ? "Log in" : "Create account"}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-600">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link to={isLogin ? "/signup" : "/login"} className="font-medium text-indigo-600 hover:underline">
            {isLogin ? "Create an account" : "Log in"}
          </Link>
        </p>
      </div>
    </div>
  );
}
