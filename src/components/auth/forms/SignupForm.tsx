"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase, siteUrl, supabaseConfigured } from "@/lib/supabase/client";
import AuthShell, { NotConfigured } from "../AuthShell";

export const MIN_PASSWORD = 8;

export default function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for your password.`);
    setBusy(true);
    setError("");
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { name: name.trim() },
        emailRedirectTo: siteUrl("/auth/callback?next=/onboarding"),
      },
    });
    setBusy(false);
    if (error) return setError(error.message);
    // With email confirmation off, Supabase signs the user in straight away.
    if (data.session) router.replace("/onboarding");
    else setSentTo(email.trim());
  };

  if (sentTo) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a confirmation link to ${sentTo}. Open it to finish setting up your account.`}>
        <Link className="btn btn-ghost full" href="/login">
          Back to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Join the baddies"
      subtitle="Get AI glow-ups on your own face and the real products to recreate them."
      footer={
        <>
          Already have an account? <Link href="/login">Sign in</Link>
        </>
      }
    >
      {!supabaseConfigured && <NotConfigured />}
      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>Your name</span>
          <input className="input" autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small className="muted">At least {MIN_PASSWORD} characters.</small>
        </label>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Creating your account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
