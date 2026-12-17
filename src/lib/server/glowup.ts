import type { GlowupStyle } from "../glowup-styles";

/**
 * Server-side glow-up generation with Higgsfield AI.
 *
 * The prompt asks for makeup only: the person's face shape, features, skin
 * tone and everything else must stay the same, so the result is something
 * real products can actually recreate.
 *
 * Configure with environment variables (never commit them):
 *   HIGGSFIELD_API_KEY   — your Higgsfield API key
 */

const SHARED = [
  "Edit this photo of a real person to show them wearing makeup.",
  "Keep them unmistakably the same person: identical face shape, jaw, nose, eyes, lips, skin tone, skin texture, hair, expression, pose, lighting, background and camera angle.",
  "Do not slim, reshape, whiten or retouch the face beyond what makeup does; keep natural skin texture and pores visible.",
  "Only add makeup that real products can achieve.",
].join(" ");

const LOOKS: Record<GlowupStyle, string> = {
  natural:
    "Makeup: a sheer foundation in their exact skin shade that evens out redness, light concealer under the eyes, groomed and softly filled brows, brown-black mascara, a soft blush on the apples of the cheeks, a subtle highlight on the cheekbones, and a my-lips-but-better nude lip with a little gloss.",
  soft:
    "Makeup: a skin-matched satin foundation, concealer, soft bronzer under the cheekbones, a warm rosy blush, champagne highlight, warm brown matte eyeshadow blended on the lids, a thin brown liner, volumising black mascara, defined brows, and a rosy nude matte lipstick.",
  bold:
    "Makeup: a skin-matched matte foundation, concealer, sculpted cheeks, a black winged eyeliner, black volumising mascara, defined brows, a soft neutral eyeshadow, and a classic blue-red matte lipstick.",
};

export const glowupPrompt = (style: GlowupStyle) => `${SHARED} ${LOOKS[style]}`;

export class GlowupNotConfigured extends Error {}

export interface GlowupResult {
  /** The generated image as bytes, with its MIME type. */
  bytes: ArrayBuffer;
  type: string;
}

export function glowupConfigured() {
  return Boolean(process.env.HIGGSFIELD_API_KEY);
}

export async function generateGlowup(photo: Blob, style: GlowupStyle): Promise<GlowupResult> {
  const key = process.env.HIGGSFIELD_API_KEY;
  if (!key) throw new GlowupNotConfigured("Set HIGGSFIELD_API_KEY on the server to enable AI glow-ups.");
  return callHiggsfield(key, photo, glowupPrompt(style));
}

/**
 * The Higgsfield request itself. Kept in one place so it can be completed
 * against Higgsfield's API reference (endpoint, auth header, how the input
 * image is passed, and how the finished image is returned or polled).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- filled in once the API reference is available
async function callHiggsfield(key: string, photo: Blob, prompt: string): Promise<GlowupResult> {
  throw new GlowupNotConfigured(
    "The Higgsfield API request hasn't been connected yet. It needs Higgsfield's API reference to finish.",
  );
}
