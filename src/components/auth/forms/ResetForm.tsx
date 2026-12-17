"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { track } from "@/lib/analytics/track";
import { getSupabase } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { destinationAfterAuth } from "@/lib/safe-next";
import { useAuth } from "../AuthProvider";
import AuthShell, { Loading } from "../AuthShell";
import { FormAlert, MIN_PASSWORD, PasswordField, authMessage } from "../fields";

/** Choose a new password (reached from the reset email's link, which signs you in). */
export default function ResetForm() {
  const router = useRouter();
  const { user, loading, configured } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [bad, setBad] = useState<"password" | "confirm" | "">("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [doneAt, setDoneAt] = useState("");
  const pwRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!doneAt) return;
    headingRef.current?.focus();
    const t = setTimeout(() => router.replace(doneAt), 1500);
    return () => clearTimeout(t);
  }, [doneAt, router]);

  const fail = (msg: string, field: "password" | "confirm" | "") => {
    setError(msg);
    setBad(field);
    (field === "confirm" ? confirmRef : pwRef).current?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase || busy) return;
    if (password.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters.`, "password");
    if (password !== confirm) return fail("Those passwords don't match.", "confirm");
    setBusy(true);
    setError("");
    setBad("");
    const { data, error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      if (error.status === 401 || error.code === "session_not_found" || error.code === "bad_jwt") return setExpired(true);
      return fail(authMessage(error), error.code === "same_password" || error.code === "weak_password" ? "password" : "");
    }
    track("password_reset_completed");
    setDoneAt(destinationAfterAuth(profileFrom(data.user?.user_metadata), "/"));
  };

  if (configured && loading) return <Loading />;

  if (doneAt) {
    return (
      <AuthShell headingRef={headingRef} title="Password updated" subtitle="You're signed in. Taking you back to your glow-up…">
        <Link className="btn btn-primary full" href={doneAt}>
          Continue
        </Link>
      </AuthShell>
    );
  }

  if (expired || !user) {
    return (
      <AuthShell title="This link has expired" subtitle="Password reset links work once and for a limited time. Request a new one and open it in this browser.">
        <Link className="btn btn-primary full" href="/forgot-password">
          Send a new link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle={user.email ? `For ${user.email}` : undefined}>
      <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
        {/* Lets password managers save the new password under the right account. */}
        <input type="email" name="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
        <PasswordField
          ref={pwRef}
          id="reset-password"
          name="new-password"
          label="New password"
          hint={`At least ${MIN_PASSWORD} characters.`}
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          invalid={bad === "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <PasswordField
          ref={confirmRef}
          id="reset-confirm"
          name="confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          required
          invalid={bad === "confirm"}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <FormAlert message={error} />
        <button type="submit" className="btn btn-primary full" disabled={busy}>
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
    </AuthShell>
  );
}
