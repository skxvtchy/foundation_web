import { GlowupNotConfigured, generateGlowup, glowupConfigured } from "@/lib/server/glowup";
import { isGlowupStyle } from "@/lib/glowup-styles";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Is AI glow-up available on this server? */
export async function GET() {
  return Response.json({ available: glowupConfigured() });
}

/** Generate a glow-up of the posted face photo. The photo isn't stored. */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send the photo as multipart form data." }, { status: 400 });
  }
  const photo = form.get("photo");
  const style = form.get("style") ?? "natural";
  if (!(photo instanceof Blob) || !TYPES.has(photo.type)) {
    return Response.json({ error: "Send a JPEG, PNG or WebP photo." }, { status: 400 });
  }
  if (photo.size > MAX_BYTES) return Response.json({ error: "That photo is too large." }, { status: 413 });
  if (!isGlowupStyle(style)) return Response.json({ error: "Unknown style." }, { status: 400 });

  try {
    const result = await generateGlowup(photo, style);
    return new Response(result.bytes, {
      headers: { "Content-Type": result.type, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof GlowupNotConfigured) {
      return Response.json({ error: err.message, code: "not_configured" }, { status: 501 });
    }
    console.error("glow-up failed", err);
    return Response.json({ error: "The glow-up couldn't be created. Please try again." }, { status: 502 });
  }
}
