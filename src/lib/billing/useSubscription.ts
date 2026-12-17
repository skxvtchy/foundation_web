"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSupabase } from "@/lib/supabase/client";
import { ACTIVE_STATUSES } from "@/lib/plans";

export interface SubscriptionState {
  loading: boolean;
  /** An active or trialing Baddies+ membership. */
  plus: boolean;
  status: string | null;
  currentPeriodEnd: string | null;
  refresh: () => void;
}

/** The signed-in user's subscription, read from the `subscriptions` table (RLS: own row only). */
export function useSubscription(): SubscriptionState {
  const { user } = useAuth();
  const [row, setRow] = useState<{ status: string; current_period_end: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !user) {
      queueMicrotask(() => setRow(null));
      return;
    }
    let live = true;
    queueMicrotask(() => live && setLoading(true));
    supabase
      .from("subscriptions")
      .select("status, current_period_end")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!live) return;
        setRow(data ?? null);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const status = row?.status ?? null;
  return {
    loading,
    plus: !!status && (ACTIVE_STATUSES as readonly string[]).includes(status),
    status,
    currentPeriodEnd: row?.current_period_end ?? null,
    refresh,
  };
}
