"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabase, siteUrl, supabaseConfigured } from "@/lib/supabase/client";
import AuthShell, { NotConfigured } from "../AuthShell";

export default function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: siteUrl("/auth/callback?next=/auth/reset-password"),
    });
    setBusy(false);
    // Rate limits are worth reporting; anything else gets the same answer, so
    // the page never reveals which emails have accounts.
    if (error && error.status === 429) return setError("Too many requests. Please wait a minute and try again.");
    setSent(true);
  };

  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={`If there's an account for ${email.trim()}, we've sent a link to reset your password.`}
      >
        <Link className="btn btn-ghost full" href="/login">
          Back to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a link to choose a new one."
      footer={<Link href="/login">Back to sign in</Link>}
    >
      {!supabaseConfigured && <NotConfigured />}
      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
