"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { queryParam, safeNext } from "@/lib/safe-next";
import AuthShell, { NotConfigured } from "../AuthShell";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
      return;
    }
    const onboarded = profileFrom(data.user?.user_metadata).onboarded;
    router.replace(onboarded ? safeNext(queryParam("next")) : "/onboarding");
  };

  return (
    <AuthShell
      title="Welcome back, baddie"
      subtitle="Sign in to create AI glow-ups and keep your looks."
      footer={
        <>
          New here? <Link href="/signup">Create an account</Link>
        </>
      }
    >
      {!supabaseConfigured && <NotConfigured />}
      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <Link className="auth-link right" href="/forgot-password">
          Forgot password?
        </Link>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
