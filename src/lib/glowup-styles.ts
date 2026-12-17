/** Glow-up styles the user can ask the AI for (shared by the client and the server). */
export const GLOWUP_STYLES = {
  natural: { label: "Natural", blurb: "Your best skin, a healthy flush, defined lashes." },
  soft: { label: "Soft glam", blurb: "Sculpted cheeks, warm lids, a rosy nude lip." },
  bold: { label: "Bold", blurb: "Defined liner and a statement lip." },
} as const;

export type GlowupStyle = keyof typeof GLOWUP_STYLES;
export const isGlowupStyle = (s: unknown): s is GlowupStyle => typeof s === "string" && s in GLOWUP_STYLES;
