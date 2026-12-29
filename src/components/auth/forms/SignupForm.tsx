"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { track } from "@/lib/analytics/track";
import { authCallbackUrl, getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { destinationAfterAuth, nextQuery, queryParam, safeNext, useQueryParam } from "@/lib/safe-next";
import AuthShell, { NotConfigured } from "../AuthShell";
import { EMAIL_RE, FormAlert, MIN_PASSWORD, PasswordField, ResendConfirmation, authMessage } from "../fields";
import { useRedirectIfSignedIn } from "../useAuthRedirect";
import s from "../auth.module.css";

export { MIN_PASSWORD };

type Field = "name" | "email" | "password" | "";

export default function SignupForm() {
  const router = useRouter();
  const next = useQueryParam("next") ?? "/";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [bad, setBad] = useState<Field>("");
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  useRedirectIfSignedIn(!busy && !sentTo);

  const fail = (msg: string, field: Field) => {
    setError(msg);
    setBad(field);
    ({ name: nameRef, email: emailRef, password: pwRef, "": null })[field]?.current?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase || busy) return;
    const addr = email.trim();
    setExists(false);
    if (!name.trim()) return fail("Tell us your first name.", "name");
    if (!EMAIL_RE.test(addr)) return fail("Enter a valid email address.", "email");
    if (password.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters for your password.`, "password");
    setBusy(true);
    setError("");
    setBad("");
    const dest = safeNext(queryParam("next"));
    const { data, error } = await supabase.auth.signUp({
      email: addr,
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: authCallbackUrl(dest) },
    });
    if (error) {
      setBusy(false);
      const taken = error.code === "user_already_exists" || error.code === "email_exists";
      setExists(taken);
      return fail(authMessage(error), taken ? "email" : error.code === "weak_password" ? "password" : "");
    }
    // An email that already has an account gets a look-alike user with no identities: not a sign-up.
    if (data.user?.identities?.length !== 0) track("signup_completed", { method: "password", needsConfirmation: !data.session });
    if (data.session) {
      // Email confirmation is off: signed in straight away.
      router.replace(destinationAfterAuth(profileFrom(data.user?.user_metadata), dest));
      return;
    }
    // Confirmation is on. (If the email already had an account, Supabase
    // answers the same way so nobody can probe for accounts; it sends no email.)
    setBusy(false);
    setSentTo(addr);
  };

  if (sentTo) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={`We sent a confirmation link to ${sentTo}. Tap it to finish setting up your account. It may take a minute to arrive.`}
        footer={
          <span className={s.footerRow}>
            <button type="button" className={s.linkBtn} onClick={() => setSentTo("")}>
              Use a different email
            </button>
            <Link href={`/login${nextQuery(next)}`}>Already confirmed? Sign in</Link>
          </span>
        }
      >
        <ResendConfirmation email={sentTo} next={safeNext(next)} startCooling />
        <p className={s.hint} style={{ margin: 0 }}>
          Already have an account with this email? <Link href={`/login${nextQuery(next)}`}>Sign in</Link> or{" "}
          <Link href="/forgot-password">reset your password</Link>.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Join the baddies"
      subtitle="Get a skin plan made for you, AI glow-ups on your own face, and the real products to recreate them."
      footer={
        <>
          Already have an account? <Link href={`/login${nextQuery(next)}`}>Sign in</Link>
        </>
      }
    >
      {!supabaseConfigured && <NotConfigured />}
      <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
        <div className="field">
          <label htmlFor="signup-name">First name</label>
          <input
            ref={nameRef}
            id="signup-name"
            name="name"
            className="input"
            autoComplete="given-name"
            required
            maxLength={40}
            aria-invalid={bad === "name" || undefined}
            aria-describedby={bad === "name" ? "signup-error" : undefined}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="signup-email">Email</label>
          <input
            ref={emailRef}
            id="signup-email"
            name="email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={bad === "email" || undefined}
            aria-describedby={bad === "email" ? "signup-error" : undefined}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordField
          ref={pwRef}
          id="signup-password"
          name="password"
          label="Password"
          hint={`At least ${MIN_PASSWORD} characters.`}
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          invalid={bad === "password"}
          aria-describedby={bad === "password" ? "signup-error" : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FormAlert id="signup-error" message={error}>
          {exists && (
            <>
              {" "}
              <Link href={`/login${nextQuery(next)}`}>Sign in</Link> · <Link href="/forgot-password">Reset password</Link>
            </>
          )}
        </FormAlert>
        <button type="submit" className="btn btn-primary full" disabled={busy || !supabaseConfigured}>
          {busy ? "Creating your account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
