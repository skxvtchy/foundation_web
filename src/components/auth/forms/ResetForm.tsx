"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "../AuthProvider";
import AuthShell from "../AuthShell";
import { MIN_PASSWORD } from "./SignupForm";

/** Choose a new password (reached from the reset email's link). */
export default function ResetForm() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("Those passwords don't match.");
    setBusy(true);
    setError("");
    const { error } = await getSupabase()!.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setDone(true);
    setTimeout(() => router.replace("/"), 1500);
  };

  if (!loading && !user) {
    return (
      <AuthShell title="This link has expired" subtitle="Password reset links work once and for a limited time.">
        <Link className="btn btn-primary full" href="/forgot-password">
          Send a new link
        </Link>
      </AuthShell>
    );
  }

  if (done) return <AuthShell title="Password updated" subtitle="You're signed in. Taking you back to the studio…" />;

  return (
    <AuthShell title="Choose a new password">
      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>New password</span>
          <input className="input" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary full" disabled={busy || loading}>
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
    </AuthShell>
  );
}
