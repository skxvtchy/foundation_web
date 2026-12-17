import { GlowupFailed, GlowupNotConfigured, generateGlowup, glowupConfigured } from "@/lib/server/glowup";
import { isFocusArea, isGlowupStyle, isHairStyle } from "@/lib/glowup-styles";
import { requestUser } from "@/lib/supabase/server";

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
 * keys present) only signed-in users can create one.
 */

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

  try {
    const result = await generateGlowup(photo, { style, hair, areas });
    return new Response(result.bytes, {
      headers: { "Content-Type": result.type, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof GlowupNotConfigured) {
      return Response.json({ error: err.message, code: "not_configured" }, { status: 501 });
    }
    if (err instanceof GlowupFailed) return Response.json({ error: err.message }, { status: 422 });
    console.error("glow-up failed", err);
    return Response.json({ error: "The glow-up couldn't be created. Please try again." }, { status: 502 });
  }
}
