"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Are Supabase keys set? Accounts are off until they are. */
export const supabaseConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

/** The browser Supabase client (session kept in cookies), or null if not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  client ??= createBrowserClient(url!, key!);
  return client;
}

/** Absolute URL on this site, for links in auth emails. */
export const siteUrl = (path: string) => `${window.location.origin}${path}`;
