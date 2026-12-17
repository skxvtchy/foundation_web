"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// Only NEXT_PUBLIC_ values belong here: this file ships to the browser.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Are Supabase keys set? Accounts are off until they are. */
export const supabaseConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

/**
 * The browser Supabase client (session kept in cookies, PKCE flow), or null
 * if not configured. It finishes `?code=` email links on whatever page they
 * land on, so a reset link that falls back to the Site URL still works.
 */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  client ??= createBrowserClient(url!, key!);
  return client;
}

/** Absolute URL on this site, for links in auth emails. */
export const siteUrl = (path: string) => `${window.location.origin}${path}`;

/**
 * Where links in auth emails return to. Always carries "?next=" so email
 * templates can append "&token_hash=…&type=…" to {{ .RedirectTo }}.
 */
export const authCallbackUrl = (next: string) => siteUrl(`/auth/callback?next=${encodeURIComponent(next || "/")}`);
