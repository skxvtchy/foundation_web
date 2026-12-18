/**
 * What the AI glow-up can do, shared by the client (labels) and the server
 * (prompts). Everything here is makeup or hair styling: the person's own
 * features always stay the same.
 */
import type { ProductType } from "./makeup/catalog";

export const GLOWUP_STYLES = {
  baddie: {
    label: "Baddie",
    blurb: "Full glam: sculpted cheeks, a cut crease, lashes and an overlined glossy brown-nude lip.",
    prompt:
      "Makeup look: full-glam baddie. A full-coverage matte foundation in their exact shade, bright under-eye concealer, sharply sculpted contour and bronzer, a warm blush, an intense highlight on the cheekbones, laminated brows, a blended brown cut crease, a sharp black winged liner, full fluffy false lashes, and a softly overlined brown-nude lip with gloss.",
  },
  natural: {
    label: "Natural",
    blurb: "Your best skin, a healthy flush, defined lashes, a my-lips-but-better nude.",
    prompt:
      "Makeup look: natural. A sheer foundation in their exact skin shade that evens out redness, light concealer under the eyes, groomed softly filled brows, brown-black mascara, a soft blush on the apples of the cheeks, a subtle highlight on the cheekbones, and a my-lips-but-better nude lip with a little gloss.",
  },
  clean: {
    label: "Clean girl",
    blurb: "Dewy skin, brushed-up brows, cream blush and a glossy lip.",
    prompt:
      "Makeup look: clean girl. Dewy skin tint in their exact shade, a touch of concealer only where needed, brushed-up laminated brows, a cream blush high on the cheeks, a soft dewy highlight, mascara, and a glossy tinted lip balm.",
  },
  glass: {
    label: "Glass skin",
    blurb: "Luminous, even skin with a wet-look glow and a juicy lip.",
    prompt:
      "Makeup look: glass skin. A luminous skin-matched foundation with a dewy wet-look finish on the high points, concealer, soft peach blush, a glassy highlight on cheekbones, nose bridge and cupid's bow, soft brown mascara, and a juicy gradient lip tint.",
  },
  soft: {
    label: "Soft glam",
    blurb: "Sculpted cheeks, warm brown lids, soft liner, a rosy nude lip.",
    prompt:
      "Makeup look: soft glam. A skin-matched satin foundation, concealer, soft bronzer under the cheekbones, a warm rosy blush, champagne highlight, warm brown matte eyeshadow blended on the lids, a thin brown liner, volumising black mascara, defined brows, and a rosy nude matte lipstick.",
  },
  red: {
    label: "Red lip",
    blurb: "Flawless skin, a black winged liner and a classic red lip.",
    prompt:
      "Makeup look: classic red lip. A skin-matched matte foundation, concealer, a touch of blush, a black winged eyeliner, black volumising mascara, defined brows, and a classic blue-red matte lipstick with a crisp lip line.",
  },
  smoky: {
    label: "Smoky eye",
    blurb: "A blended smoky eye, full lashes and a soft nude lip.",
    prompt:
      "Makeup look: smoky eye. A skin-matched foundation, concealer, contoured cheeks, a soft highlight, a charcoal and brown smoky eyeshadow blended up to the crease and smudged along the lower lash line, black liner, dramatic black mascara, defined brows, and a soft nude lip.",
  },
  sunkissed: {
    label: "Sunkissed",
    blurb: "Bronzed glow, golden shimmer lids, glossy peach lip.",
    prompt:
      "Makeup look: sunkissed. A sheer luminous foundation, bronzer on the high points of the face, a terracotta blush, a gold highlight on the cheekbones, golden bronze shimmer eyeshadow on the lids, brown mascara, and a glossy peach lip.",
  },
  berry: {
    label: "Berry",
    blurb: "Plum-toned lids and a deep berry lip.",
    prompt:
      "Makeup look: berry. A skin-matched foundation, concealer, sculpted cheeks, a berry blush, plum shimmer eyeshadow on the lids, black liner and mascara, defined brows, and a deep berry lipstick.",
  },
  bridal: {
    label: "Bridal",
    blurb: "Soft, long-wear glow with rosy cheeks and a pink-nude lip.",
    prompt:
      "Makeup look: bridal. A flawless long-wear foundation in their exact shade, concealer, soft contour, a rosy blush, a pearly highlight, soft champagne and taupe eyeshadow, a thin brown liner, wispy lashes, groomed brows, and a pink-nude satin lipstick.",
  },
} as const;

export type GlowupStyle = keyof typeof GLOWUP_STYLES;
export const isGlowupStyle = (s: unknown): s is GlowupStyle => typeof s === "string" && s in GLOWUP_STYLES;

export const HAIR_STYLES = {
  keep: { label: "Keep my hair", prompt: "" },
  blowout: { label: "Bouncy blowout", prompt: "a voluminous bouncy blowout with soft face-framing layers" },
  sleek: { label: "Sleek straight", prompt: "sleek, glossy, straight hair with a middle part" },
  bun: { label: "Slick bun", prompt: "a slicked-back high bun with a clean middle part" },
  waves: { label: "Soft waves", prompt: "soft, glossy beach waves" },
  ponytail: { label: "Snatched pony", prompt: "a sleek, snatched high ponytail" },
  curls: { label: "Defined curls", prompt: "defined, bouncy, moisturised curls with volume" },
  braids: { label: "Braids", prompt: "neat long knotless braids" },
} as const;

export type HairStyle = keyof typeof HAIR_STYLES;
export const isHairStyle = (s: unknown): s is HairStyle => typeof s === "string" && s in HAIR_STYLES;

/**
 * What the user wants the glow-up to focus on. Each one becomes a line of the
 * prompt and makes sure the matching product is in the recommendations.
 */
export const FOCUS_AREAS = {
  darkCircles: { label: "Dark circles", prompt: "brighten and cover dark circles under the eyes with concealer", types: ["concealer"] },
  redness: { label: "Redness", prompt: "neutralise redness around the nose and cheeks", types: ["foundation", "concealer"] },
  unevenTone: { label: "Uneven tone", prompt: "even out the skin tone with foundation", types: ["foundation"] },
  blemishes: { label: "Blemishes", prompt: "cover blemishes and spots with concealer while keeping skin texture", types: ["concealer", "foundation"] },
  shine: { label: "Shine", prompt: "control shine for a soft-matte finish", types: ["foundation"] },
  dullness: { label: "Dull skin", prompt: "add a healthy glow with highlight and blush", types: ["highlighter", "blush"] },
  brows: { label: "Sparse brows", prompt: "fill in and shape the brows", types: ["brows"] },
  eyes: { label: "Tired eyes", prompt: "open up the eyes with lash-line definition and mascara", types: ["mascara", "eyeliner"] },
  lips: { label: "Thin lips", prompt: "define and softly overline the lips with liner", types: ["lipliner", "lipstick"] },
  definition: { label: "Face definition", prompt: "add definition with soft contour under the cheekbones and along the jaw", types: ["contour"] },
} as const satisfies Record<string, { label: string; prompt: string; types: readonly ProductType[] }>;

export type FocusArea = keyof typeof FOCUS_AREAS;
export const isFocusArea = (s: unknown): s is FocusArea => typeof s === "string" && s in FOCUS_AREAS;

/** Most looks one tap can create at once (each is a separate paid generation). */
export const MAX_GLOWUPS_AT_ONCE = 4;
