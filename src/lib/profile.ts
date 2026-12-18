/** What onboarding asks, stored in the Supabase user's metadata. */
export interface Profile {
  name: string;
  skinType: "dry" | "oily" | "combination" | "normal" | "sensitive" | "";
  experience: "beginner" | "some" | "pro" | "";
  vibe: string[];
  focusAreas: string[];
  onboarded: boolean;
  /** Chose "Skip for now": don't send them back to onboarding after every sign-in. */
  skipped: boolean;
}

export const EMPTY_PROFILE: Profile = {
  name: "",
  skinType: "",
  experience: "",
  vibe: [],
  focusAreas: [],
  onboarded: false,
  skipped: false,
};

const SKIN_TYPES: readonly Profile["skinType"][] = ["dry", "oily", "combination", "normal", "sensitive"];
const EXPERIENCES: readonly Profile["experience"][] = ["beginner", "some", "pro"];
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function profileFrom(meta: Record<string, unknown> | undefined): Profile {
  const p = (meta?.profile ?? {}) as Partial<Record<keyof Profile, unknown>>;
  return {
    name: typeof p.name === "string" ? p.name : typeof meta?.name === "string" ? (meta.name as string) : "",
    skinType: SKIN_TYPES.includes(p.skinType as Profile["skinType"]) ? (p.skinType as Profile["skinType"]) : "",
    experience: EXPERIENCES.includes(p.experience as Profile["experience"]) ? (p.experience as Profile["experience"]) : "",
    vibe: strings(p.vibe),
    focusAreas: strings(p.focusAreas),
    onboarded: Boolean(p.onboarded),
    skipped: Boolean(p.skipped),
  };
}

/** Send this user through onboarding after signing in? */
export const needsOnboarding = (p: Profile) => !p.onboarded && !p.skipped;
