"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import { FieldError, Notice, Spinner } from "./ui";

export function AuthForm({ mode, firstRun, canRegister }: { mode: "login" | "register"; firstRun?: boolean; canRegister?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(""); setFields({});
    try {
      await api("POST", `/api/auth/${mode}`, mode === "register"
        ? { name: f.get("name"), email: f.get("email"), password: f.get("password") }
        : { email: f.get("email"), password: f.get("password") });
      router.replace("/");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setFields(err.fields);
      setError(errMessage(err));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-700 text-white">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.3-4.3" /></svg>
          </span>
          <h1 className="text-xl font-extrabold">Algeria Product Finder AI</h1>
          <p className="mt-1 text-sm text-slate-500">{mode === "login" ? "Sign in to your research workspace" : firstRun ? "Create the first account to get started" : "Create your account"}</p>
        </div>
        <form onSubmit={submit} className="card card-pad space-y-4" noValidate>
          {error && <Notice kind="error">{error}</Notice>}
          {mode === "register" && (
            <div>
              <label className="label" htmlFor="name">Name</label>
              <input id="name" name="name" className={`input ${fields.name ? "input-error" : ""}`} autoComplete="name" required />
              <FieldError msg={fields.name} />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" className={`input ${fields.email ? "input-error" : ""}`} autoComplete="email" required />
            <FieldError msg={fields.email} />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className={`input ${fields.password ? "input-error" : ""}`} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 8 : undefined} required />
            {mode === "register" && <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>}
            <FieldError msg={fields.password} />
          </div>
          <button className="btn btn-primary w-full" disabled={busy}>{busy && <Spinner />}{mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          {mode === "login" ? (canRegister ? <>No account? <Link className="font-semibold text-teal-700 hover:underline" href="/register">Create one</Link></> : "Registration is closed on this server.") : <>Already registered? <Link className="font-semibold text-teal-700 hover:underline" href="/login">Sign in</Link></>}
        </p>
      </div>
    </main>
  );
}
