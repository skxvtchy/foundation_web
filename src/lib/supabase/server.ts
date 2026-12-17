import { createClient, type User } from "@supabase/supabase-js";

/**
 * Who is calling an API route? Reads the Supabase access token the browser
 * sends as `Authorization: Bearer …` and asks Supabase to verify it.
 *
 * Returns `{ required: false }` when Supabase isn't configured (local
 * development without accounts), so routes can decide what to allow.
 */
export async function requestUser(request: Request): Promise<{ required: boolean; user: User | null }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { required: false, user: null };
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return { required: true, user: null };
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  return { required: true, user: error ? null : data.user };
}
