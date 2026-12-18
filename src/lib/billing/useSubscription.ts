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
  /** The member cancelled; access lasts until currentPeriodEnd. */
  cancelAtPeriodEnd: boolean;
  refresh: () => void;
}

interface Row {
  status: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
}

/** The signed-in user's subscription, read from the `subscriptions` table (RLS: own row only). */
export function useSubscription(): SubscriptionState {
  const { user, loading: authLoading } = useAuth();
  // Which request (user + refresh count) the stored row answers.
  const [result, setResult] = useState<{ key: string; row: Row | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  const supabase = getSupabase();
  const key = user ? `${user.id}:${nonce}` : null;

  useEffect(() => {
    if (!supabase || !user || !key) return;
    let live = true;
    supabase
      .from("subscriptions")
      .select("status, current_period_end, cancel_at_period_end")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setResult({ key, row: (data as Row | null) ?? null });
      });
    return () => {
      live = false;
    };
  }, [supabase, user, key]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  // While a refresh loads, keep showing this user's last known row.
  const forUser = !!user && !!result?.key.startsWith(`${user.id}:`);
  const shown = forUser ? result!.row : null;
  const loading = authLoading || (!!supabase && !!user && !forUser);
  const status = shown?.status ?? null;
  return {
    loading,
    plus: !!status && (ACTIVE_STATUSES as readonly string[]).includes(status),
    status,
    currentPeriodEnd: shown?.current_period_end ?? null,
    cancelAtPeriodEnd: !!shown?.cancel_at_period_end,
    refresh,
  };
}
