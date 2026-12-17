/** What onboarding asks, stored in the Supabase user's metadata. */
export interface Profile {
  name: string;
  skinType: "dry" | "oily" | "combination" | "normal" | "sensitive" | "";
  experience: "beginner" | "some" | "pro" | "";
  vibe: string[];
  focusAreas: string[];
  onboarded: boolean;
}

export const EMPTY_PROFILE: Profile = { name: "", skinType: "", experience: "", vibe: [], focusAreas: [], onboarded: false };

export function profileFrom(meta: Record<string, unknown> | undefined): Profile {
  const p = (meta?.profile ?? {}) as Partial<Profile>;
  return {
    ...EMPTY_PROFILE,
    ...p,
    name: typeof p.name === "string" ? p.name : typeof meta?.name === "string" ? (meta.name as string) : "",
    vibe: Array.isArray(p.vibe) ? p.vibe : [],
    focusAreas: Array.isArray(p.focusAreas) ? p.focusAreas : [],
    onboarded: Boolean(p.onboarded),
  };
}
