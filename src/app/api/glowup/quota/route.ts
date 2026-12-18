import { connection } from "next/server";
import { requestUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getQuota } from "@/lib/billing/server";

/**
 * The signed-in user's glow-up allowance:
 * `{ plus, used, limit, remaining, period, resetsAt }`.
 * Without Supabase (local development) there are no quotas: `{ unlimited: true }`.
 */
export async function GET(request: Request) {
  await connection(); // per-user answer: never prerender
  const auth = await requestUser(request);
  if (!auth.required) return Response.json({ unlimited: true, plus: false, used: 0, limit: null, remaining: null });
  if (!auth.user) return Response.json({ error: "Sign in to see your glow-ups.", code: "sign_in" }, { status: 401 });
  const admin = supabaseAdmin();
  if (!admin) return Response.json({ error: "Glow-ups aren't available right now.", code: "not_configured" }, { status: 503 });
  try {
    const quota = await getQuota(admin, auth.user.id);
    return Response.json(quota, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("quota lookup failed", err);
    return Response.json({ error: "We couldn't load your glow-ups." }, { status: 503 });
  }
}
