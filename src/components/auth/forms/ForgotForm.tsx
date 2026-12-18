"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { track } from "@/lib/analytics/track";
import { authCallbackUrl, getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import AuthShell, { NotConfigured } from "../AuthShell";
import { EMAIL_RE, FormAlert, RESEND_COOLDOWN, authMessage, isRateLimited } from "../fields";
import s from "../auth.module.css";

export default function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (sent) headingRef.current?.focus();
  }, [sent]);

  const send = async () => {
    const supabase = getSupabase();
    if (!supabase || busy) return;
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) {
      setError("Enter a valid email address.");
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: authCallbackUrl("/auth/reset-password") });
    setBusy(false);
    // Rate limits are worth reporting; anything else gets the same answer, so
    // the page never reveals which emails have accounts.
    if (isRateLimited(error)) {
      setError(authMessage(error!));
      return;
    }
    track("password_reset_requested");
    setSent(true);
    setCooldown(RESEND_COOLDOWN);
  };

  if (sent) {
    return (
      <AuthShell
        headingRef={headingRef}
        title="Check your email"
        subtitle={`If there's an account for ${email.trim()}, we've sent a link to reset your password. Open it on this device, in this browser.`}
        footer={<Link href="/login">Back to sign in</Link>}
      >
        <div className={s.resend}>
          <span>Didn&rsquo;t get it? Check spam, or</span>
          <button type="button" className={s.textBtn} disabled={busy || cooldown > 0} onClick={send}>
            {busy ? "Sending…" : cooldown > 0 ? `send again in ${cooldown}s` : "send it again"}
          </button>
          <button type="button" className={s.textBtn} onClick={() => setSent(false)}>
            use a different email
          </button>
        </div>
        <FormAlert message={error} />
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
      <form
        className="auth-form"
        noValidate
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="field">
          <label htmlFor="forgot-email">Email</label>
          <input
            ref={emailRef}
            id="forgot-email"
            name="email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={!!error || undefined}
            aria-describedby={error ? "forgot-error" : undefined}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <FormAlert id="forgot-error" message={error} />
        <button type="submit" className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
