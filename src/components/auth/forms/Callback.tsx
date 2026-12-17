"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { profileFrom } from "@/lib/profile";
import { queryParam, safeNext } from "@/lib/safe-next";
import AuthShell from "../AuthShell";

/**
 * Where links in Supabase emails land (sign-up confirmation, password reset).
 * Swaps the one-time code for a session, then moves on.
 */
export default function Callback() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    const linkError = queryParam("error_description");
    if (linkError) {
      queueMicrotask(() => setError(linkError));
      return;
    }
    const code = queryParam("code");
    const next = safeNext(queryParam("next"));
    (async () => {
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) return setError("This link has expired or was already used. Please request a new one.");
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) return setError("This link has expired or was already used. Please request a new one.");
      const goingToReset = next === "/auth/reset-password";
      router.replace(goingToReset || profileFrom(data.user.user_metadata).onboarded ? next : "/onboarding");
    })();
  }, [router]);

  return (
    <AuthShell title={error ? "That link didn't work" : "Signing you in…"} subtitle={error || undefined}>
      {error ? (
        <Link className="btn btn-primary full" href="/forgot-password">
          Get a new link
        </Link>
      ) : (
        <div className="spinner" />
      )}
    </AuthShell>
  );
}
