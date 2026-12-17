"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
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
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabaseConfigured);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase()?.auth.signOut();
  }, []);

  const saveProfile = useCallback(async (p: Profile) => {
    const supabase = getSupabase();
    if (!supabase) return "Accounts aren't set up on this site.";
    const { data, error } = await supabase.auth.updateUser({ data: { name: p.name, profile: p } });
    if (error) return error.message;
    if (data.user) setSession((s) => (s ? { ...s, user: data.user } : s));
    return null;
  }, []);

  const user = session?.user ?? null;
  const value = useMemo<AuthState>(
    () => ({
      configured: supabaseConfigured,
      loading,
      user,
      session,
      profile: profileFrom(user?.user_metadata),
      signOut,
      saveProfile,
    }),
    [loading, user, session, signOut, saveProfile],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
