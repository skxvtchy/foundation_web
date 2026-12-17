import { GlowupFailed, GlowupNotConfigured, GlowupSetupError, generateGlowup, glowupConfigured } from "@/lib/server/glowup";
import { isFocusArea, isGlowupStyle, isHairStyle } from "@/lib/glowup-styles";
import { requestUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getQuota, recordGlowup, type Quota } from "@/lib/billing/server";
import { logServerEvent } from "@/lib/analytics/server";
import { FREE_GLOWUPS, PLUS_GLOWUPS_PER_MONTH } from "@/lib/plans";

/** Generation plus polling can take a minute or two. */
export const maxDuration = 180;

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Is AI glow-up available on this server? */
export async function GET() {
  return Response.json({ available: glowupConfigured() });
}

/*
 * Each glow-up is a paid generation, so when accounts are set up (Supabase
 * keys present) only signed-in users can create one, within their plan's
 * quota: FREE_GLOWUPS in total on the free plan, PLUS_GLOWUPS_PER_MONTH per
 * calendar month on Baddies+. Usage is counted from `glowup_usage`, which
 * only this route writes (service-role key), and only after a success.
 * Without Supabase keys (local development) there are no accounts and no quotas.
 */

const monthDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" }) : "next month";

function quotaBlocked(quota: Quota) {
  if (quota.plus) {
    return Response.json(
      {
        error: `You've used all ${PLUS_GLOWUPS_PER_MONTH} glow-ups for this month. Your glow-ups refresh on ${monthDay(quota.resetsAt)}.`,
        code: "monthly_cap",
        quota,
      },
      { status: 429 },
    );
  }
  return Response.json(
    {
      error: `You've used your ${FREE_GLOWUPS} free glow-ups. Join Baddies+ for up to ${PLUS_GLOWUPS_PER_MONTH} a month.`,
      code: "upgrade",
      quota,
    },
    { status: 402 },
  );
}

/** Generate a glow-up of the posted face photo. The photo isn't stored. */
export async function POST(request: Request) {
  const auth = await requestUser(request);
  if (auth.required && !auth.user) {
    return Response.json({ error: "Sign in to create a glow-up.", code: "sign_in" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send the photo as multipart form data." }, { status: 400 });
  }
  const photo = form.get("photo");
  const style = form.get("style") ?? "natural";
  const hair = form.get("hair") ?? "keep";
  const areas = form.getAll("area");
  if (!(photo instanceof Blob) || !TYPES.has(photo.type)) {
    return Response.json({ error: "Send a JPEG, PNG or WebP photo." }, { status: 400 });
  }
  if (photo.size > MAX_BYTES) return Response.json({ error: "That photo is too large." }, { status: 413 });
  if (!isGlowupStyle(style)) return Response.json({ error: "Unknown makeup look." }, { status: 400 });
  if (!isHairStyle(hair)) return Response.json({ error: "Unknown hairstyle." }, { status: 400 });
  if (!areas.every(isFocusArea) || areas.length > 10) return Response.json({ error: "Unknown focus area." }, { status: 400 });

  const userId = auth.user?.id ?? null;
  const admin = auth.required ? supabaseAdmin() : null;
  let quota: Quota | null = null;
  if (auth.required) {
    if (!admin) {
      console.error("glow-up: SUPABASE_SERVICE_ROLE_KEY is missing, so quotas can't be checked");
      return Response.json({ error: "Glow-ups aren't available right now.", code: "not_configured" }, { status: 503 });
    }
    try {
      quota = await getQuota(admin, userId!);
    } catch (err) {
      console.error("glow-up quota check failed", err);
      return Response.json({ error: "We couldn't check your glow-ups. Please try again." }, { status: 503 });
    }
    if (quota.remaining <= 0) {
      await logServerEvent("glowup_quota_blocked", { plus: quota.plus, used: quota.used, limit: quota.limit }, userId);
      return quotaBlocked(quota);
    }
  }

  try {
    const result = await generateGlowup(photo, { style, hair, areas });
    if (admin && userId) await recordGlowup(admin, userId, style, hair);
    await logServerEvent("glowup_generated", { style, hair, plus: quota?.plus ?? false }, userId);
    return new Response(result.bytes, {
      headers: { "Content-Type": result.type, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof GlowupNotConfigured) {
      return Response.json({ error: err.message, code: "not_configured" }, { status: 501 });
    }
    if (err instanceof GlowupFailed) return Response.json({ error: err.message }, { status: 422 });
    console.error("glow-up failed:", err instanceof Error ? err.message : err);
    // While developing, show the real reason; visitors on the live site get a plain message.
    const dev = process.env.NODE_ENV !== "production";
    const reason = err instanceof Error ? err.message : String(err);
    if (err instanceof GlowupSetupError) {
      return Response.json(
        { error: dev ? reason : "AI glow-ups are unavailable right now. Please try again later.", code: "setup" },
        { status: 503 },
      );
    }
    return Response.json(
      { error: dev ? `The glow-up couldn't be created: ${reason}` : "The glow-up couldn't be created. Please try again." },
      { status: 502 },
    );
  }
}
