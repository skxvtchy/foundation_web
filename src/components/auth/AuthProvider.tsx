"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { profileFrom, type Profile } from "@/lib/profile";

interface AuthState {
  /** Supabase keys are set, so accounts are available. */
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  profile: Profile;
  signOut: () => Promise<void>;
  saveProfile: (p: Profile) => Promise<string | null>;
  /** Re-read the session (e.g. after another tab signed in or out). */
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** Same session as far as the UI cares? Avoids re-rendering on every focus. */
const sameSession = (a: Session | null, b: Session | null) =>
  a?.access_token === b?.access_token &&
  JSON.stringify(a?.user?.user_metadata ?? null) === JSON.stringify(b?.user?.user_metadata ?? null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  // Same initial value on the server and the client, so no hydration mismatch.
  const [loading, setLoading] = useState(supabaseConfigured);

  const refresh = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    setSession((s) => (sameSession(s, data.session) ? s : data.session));
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // Keep this synchronous: awaiting Supabase calls here can deadlock.
      setSession((prev) => (sameSession(prev, s) ? prev : s));
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/auth/reset-password") {
        router.replace("/auth/reset-password");
      }
    });
    // Sessions live in cookies, which other tabs change silently: re-read on return.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      alive = false;
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [router, refresh]);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    // Revokes every session of this account; if the network fails, at least sign out here.
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
    setSession(null);
  }, []);

  const saveProfile = useCallback(async (p: Profile) => {
    const supabase = getSupabase();
    if (!supabase) return "Accounts aren't set up on this site.";
    const { data, error } = await supabase.auth.updateUser({ data: { name: p.name, profile: p } });
    if (error) return error.message;
    // Update the header straight away rather than waiting for the auth event.
    if (data.user) setSession((s) => (s ? { ...s, user: data.user } : s));
    return null;
  }, []);

  const user = session?.user ?? null;
  const profile = useMemo(() => profileFrom(user?.user_metadata), [user]);
  const value = useMemo<AuthState>(
    () => ({ configured: supabaseConfigured, loading, user, session, profile, signOut, saveProfile, refresh }),
    [loading, user, session, profile, signOut, saveProfile, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
