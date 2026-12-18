"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { track } from "@/lib/analytics/track";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { destinationAfterAuth, nextQuery, queryParam, useQueryParam } from "@/lib/safe-next";
import AuthShell, { NotConfigured } from "../AuthShell";
import { EMAIL_RE, FormAlert, PasswordField, ResendConfirmation, authMessage } from "../fields";
import { useRedirectIfSignedIn } from "../useAuthRedirect";

export default function LoginForm() {
  const router = useRouter();
  const next = useQueryParam("next") ?? "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [bad, setBad] = useState<"email" | "password" | "">("");
  const [unconfirmed, setUnconfirmed] = useState("");
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  // While signing in, the form handles the redirect itself.
  useRedirectIfSignedIn(!busy);

  const fail = (msg: string, field: "email" | "password" | "") => {
    setError(msg);
    setBad(field);
    (field === "password" ? pwRef : emailRef).current?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase || busy) return;
    const addr = email.trim();
    setUnconfirmed("");
    if (!EMAIL_RE.test(addr)) return fail("Enter a valid email address.", "email");
    if (!password) return fail("Enter your password.", "password");
    setBusy(true);
    setError("");
    setBad("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: addr, password });
    if (error) {
      setBusy(false);
      if (error.code === "email_not_confirmed") setUnconfirmed(addr);
      return fail(authMessage(error), error.code === "invalid_credentials" ? "password" : "");
    }
    track("login", { method: "password" });
    router.replace(destinationAfterAuth(profileFrom(data.user?.user_metadata), queryParam("next") ?? "/"));
  };

  return (
    <AuthShell
      title="Welcome back, baddie"
      subtitle="Sign in to see your skin plan, glow-ups and saved looks."
      footer={
        <>
          New here? <Link href={`/signup${nextQuery(next)}`}>Create an account</Link>
        </>
      }
    >
      {!supabaseConfigured && <NotConfigured />}
      <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input
            ref={emailRef}
            id="login-email"
            name="email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={bad === "email" || undefined}
            aria-describedby={error ? "login-error" : undefined}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordField
          ref={pwRef}
          id="login-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          required
          invalid={bad === "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Link className="auth-link right" href="/forgot-password">
          Forgot password?
        </Link>
        <FormAlert id="login-error" message={error} />
        {unconfirmed && <ResendConfirmation email={unconfirmed} next={next} />}
        <button type="submit" className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
