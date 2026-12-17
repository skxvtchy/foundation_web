"use client";

import { useEffect, useId, useState, type InputHTMLAttributes, type Ref } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { authCallbackUrl, getSupabase } from "@/lib/supabase/client";
import s from "./auth.module.css";

export const MIN_PASSWORD = 8;
export const RESEND_COOLDOWN = 60;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Password input with a show/hide toggle. */
export function PasswordField({
  label,
  hint,
  invalid,
  ref,
  ...input
}: { label: string; hint?: string; invalid?: boolean; ref?: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const hintId = useId();
  return (
    <div className="field">
      <label htmlFor={input.id}>{label}</label>
      <span className={s.pwWrap}>
        <input
          {...input}
          ref={ref}
          className="input"
          type={show ? "text" : "password"}
          aria-invalid={invalid || undefined}
          aria-describedby={[hint ? hintId : "", input["aria-describedby"] ?? ""].join(" ").trim() || undefined}
        />
        <button
          type="button"
          className={s.pwToggle}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
          aria-controls={input.id}
          onClick={() => setShow((v) => !v)}
        >
          {show ? "Hide" : "Show"}
        </button>
      </span>
      {hint && (
        <small id={hintId} className={s.hint}>
          {hint}
        </small>
      )}
    </div>
  );
}

/**
 * Error area. The live region is always in the DOM so screen readers
 * announce messages as they appear.
 */
export function FormAlert({ id, message, children }: { id?: string; message: string; children?: React.ReactNode }) {
  return (
    <div aria-live="assertive" aria-atomic="true" className={s.live}>
      {message ? (
        <div id={id} className="auth-error">
          {message}
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function FormStatus({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" className={s.live}>
      {message ? <p className={s.success}>{message}</p> : null}
    </div>
  );
}

/** Seconds left in "for security purposes, you can only request this after 42 seconds". */
const waitSeconds = (msg: string) => Number(msg.match(/(\d+)\s*seconds?/)?.[1] ?? 0);

export const isRateLimited = (e: AuthError | null) => !!e && (e.status === 429 || e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit");

/** Friendly text for Supabase auth errors. */
export function authMessage(e: AuthError): string {
  if (isRateLimited(e)) {
    const wait = waitSeconds(e.message);
    return wait ? `Too many tries. Please wait ${wait} seconds and try again.` : "Too many tries. Please wait a minute and try again.";
  }
  switch (e.code) {
    case "invalid_credentials":
      return "That email and password don't match. Check them, or reset your password.";
    case "email_not_confirmed":
      return "Please confirm your email first. We sent you a link when you signed up.";
    case "user_already_exists":
    case "email_exists":
      return "There's already an account with this email. Sign in instead, or reset your password.";
    case "weak_password":
      return e.message || `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
    case "same_password":
      return "Choose a password you haven't used for this account before.";
    case "otp_expired":
    case "flow_state_not_found":
    case "flow_state_expired":
      return "This link has expired or was already used. Please request a new one.";
    case "session_not_found":
    case "bad_jwt":
      return "Your reset session has expired. Please request a new link.";
    case "signup_disabled":
      return "New sign-ups are paused right now. Please try again later.";
    case "email_address_invalid":
      return "That email address can't be used. Please try another.";
  }
  if (e.name === "AuthRetryableFetchError" || e.status === 0) return "Can't reach the server. Check your connection and try again.";
  return e.message || "Something went wrong. Please try again.";
}

/** "Resend confirmation email" with a cooldown, for unconfirmed sign-ups. */
export function ResendConfirmation({ email, next, startCooling = false }: { email: string; next: string; startCooling?: boolean }) {
  const [left, setLeft] = useState(startCooling ? RESEND_COOLDOWN : 0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const resend = async () => {
    const supabase = getSupabase();
    if (!supabase || !email) return;
    setBusy(true);
    setNote("");
    setError("");
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: authCallbackUrl(next) } });
    setBusy(false);
    if (error) {
      setError(authMessage(error));
      if (isRateLimited(error)) setLeft(waitSeconds(error.message) || RESEND_COOLDOWN);
      return;
    }
    setNote("Sent! Check your inbox (and spam folder).");
    setLeft(RESEND_COOLDOWN);
  };

  return (
    <div className={s.resend}>
      <span>Didn&rsquo;t get it?</span>
      <button type="button" className={s.textBtn} onClick={resend} disabled={busy || left > 0}>
        {busy ? "Sending…" : left > 0 ? `Resend in ${left}s` : "Resend confirmation email"}
      </button>
      <span role="status" aria-live="polite" style={{ flexBasis: "100%" }}>
        {note}
      </span>
      {error && (
        <span role="alert" style={{ flexBasis: "100%", color: "#8a2a2a" }}>
          {error}
        </span>
      )}
    </div>
  );
}
