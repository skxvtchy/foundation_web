import { supabaseAdmin } from "@/lib/supabase/admin";
import { requestUser } from "@/lib/supabase/server";
import { clampDays, dashboardStats, usageStats } from "@/lib/analytics/stats";

/*
 * GET /api/admin/stats?days=30 — dashboard numbers for /admin.
 * Only for signed-in users whose (confirmed) email is listed in ADMIN_EMAILS
 * (comma-separated, case-insensitive). Send `Authorization: Bearer <token>`.
 */

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function GET(request: Request) {
  const admin = supabaseAdmin();
  if (!admin) {
    return Response.json(
      { error: "Analytics needs Supabase: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.", code: "not_configured" },
      { status: 501 },
    );
  }
  const { user } = await requestUser(request);
  if (!user) return Response.json({ error: "Sign in to see analytics.", code: "sign_in" }, { status: 401 });
  const email = user.email?.toLowerCase();
  if (!email || !user.email_confirmed_at || !adminEmails().has(email)) {
    return Response.json({ error: "This account can't see analytics.", code: "forbidden" }, { status: 403 });
  }

  const days = clampDays(new URL(request.url).searchParams.get("days"));
  try {
    const [stats, usage] = await Promise.all([dashboardStats(admin, days), usageStats(admin, days)]);
    return Response.json({ ...stats, usage }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("analytics: stats failed", err);
    return Response.json(
      { error: "Couldn't load analytics. Has supabase/migrations/002_analytics.sql been run?" },
      { status: 502 },
    );
  }
}
