"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { destinationAfterAuth, nextQuery, safeNext } from "@/lib/safe-next";
import AuthShell, { NotConfigured } from "../AuthShell";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];
const RESET = "/auth/reset-password";

type Problem = { kind: "expired" | "otherBrowser" | "confirmed" | "broken"; recovery: boolean; next: string };

/** Query string and #fragment together (Supabase puts link errors in either). */
function linkParams() {
  const all = new URLSearchParams(window.location.hash.slice(1));
  new URLSearchParams(window.location.search).forEach((v, k) => all.set(k, v));
  return all;
}

/**
 * Where links in Supabase emails land (sign-up confirmation, password reset).
 * Handles both link styles:
 *  - `?code=…` (PKCE, Supabase's default template). The browser client swaps
 *    it for a session as it starts; it needs the code verifier stored when
 *    the email was requested, so it only works in that same browser.
 *  - `?token_hash=…&type=…` (recommended template). Works in any browser.
 */
export default function Callback() {
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const started = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Announce the outcome by moving focus to its heading.
  useEffect(() => {
    if (problem) headingRef.current?.focus();
  }, [problem]);

  useEffect(() => {
    const supabase = getSupabase();
    // Effects run twice in development; a link can only be used once.
    if (!supabase || started.current) return;
    started.current = true;
    const params = linkParams();
    const type = params.get("type") as EmailOtpType | null;
    const next = safeNext(params.get("next"));
    const recovery = type === "recovery" || next === RESET;
    const fail = (kind: Problem["kind"]) => queueMicrotask(() => setProblem({ kind, recovery, next }));

    (async () => {
      const errorCode = params.get("error_code");
      if (params.get("error") || errorCode || params.get("error_description")) {
        return fail(errorCode === "otp_expired" || errorCode === "access_denied" ? "expired" : "broken");
      }
      const tokenHash = params.get("token_hash");
      const code = params.get("code");
      if (tokenHash) {
        if (!type || !OTP_TYPES.includes(type)) return fail("broken");
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) return fail("expired");
      } else {
        // Wait for the client's own start-up, which exchanges `?code=` itself.
        const { error } = await supabase.auth.initialize();
        if (error && code) return fail("expired");
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          // A code but no stored verifier: the link was opened in another
          // browser or app. A sign-up link has still confirmed the email.
          if (code) return fail(recovery ? "otherBrowser" : "confirmed");
          return fail("broken");
        }
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) return fail("expired");
      // Clean the one-time values out of the address bar and history.
      window.history.replaceState(null, "", "/auth/callback");
      router.replace(recovery ? RESET : destinationAfterAuth(profileFrom(data.user.user_metadata), next));
    })();
  }, [router]);

  if (!supabaseConfigured) {
    return (
      <AuthShell title="Signing you in…">
        <NotConfigured />
      </AuthShell>
    );
  }
  if (!problem) {
    return (
      <AuthShell title="Signing you in…">
        <p role="status" className="auth-sub" style={{ margin: 0 }}>
          One sec, checking your link.
        </p>
      </AuthShell>
    );
  }

  const login = `/login${nextQuery(problem.next)}`;
  if (problem.kind === "confirmed") {
    return (
      <AuthShell headingRef={headingRef} title="Email confirmed" subtitle="You're all set. Sign in to continue.">
        <Link className="btn btn-primary full" href={login}>
          Sign in
        </Link>
      </AuthShell>
    );
  }
  const subtitle =
    problem.kind === "otherBrowser"
      ? "Open the reset link in the same browser you requested it from, or request a new link here."
      : problem.kind === "expired"
        ? "This link has expired or was already used. Links work once and for a limited time."
        : "This link is incomplete. Try copying the whole link from the email, or request a new one.";
  return (
    <AuthShell headingRef={headingRef} title="That link didn't work" subtitle={subtitle}>
      {problem.recovery ? (
        <Link className="btn btn-primary full" href="/forgot-password">
          Get a new reset link
        </Link>
      ) : (
        <>
          <Link className="btn btn-primary full" href={login}>
            Sign in
          </Link>
          <p className="auth-sub" style={{ margin: 0 }}>
            Not confirmed yet? Sign in and we&rsquo;ll offer to resend the confirmation email.
          </p>
        </>
      )}
    </AuthShell>
  );
}
