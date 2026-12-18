/**
 * Skin Diary data model: one entry per day, plus validation so anything read
 * from localStorage or the database is clamped to sane values.
 */

export const SKIN_FEELS = [
  { value: 1, label: "Struggling", color: "#b7a1aa" },
  { value: 2, label: "Meh", color: "#d8b0a4" },
  { value: 3, label: "Okay", color: "#efc6a0" },
  { value: 4, label: "Good", color: "#ec9db0" },
  { value: 5, label: "Glowing", color: "#d4577d" },
] as const;

export const CONCERNS = [
  { id: "breakout", label: "Breakout" },
  { id: "dry", label: "Dry" },
  { id: "oily", label: "Oily" },
  { id: "red", label: "Red" },
  { id: "irritated", label: "Irritated" },
  { id: "dull", label: "Dull" },
  { id: "glowing", label: "Glowy" },
] as const;

export const MOODS = [
  { id: "calm", emoji: "😌", label: "Calm" },
  { id: "happy", emoji: "🥰", label: "Happy" },
  { id: "energized", emoji: "✨", label: "Energized" },
  { id: "tired", emoji: "😴", label: "Tired" },
  { id: "stressed", emoji: "😣", label: "Stressed" },
  { id: "low", emoji: "🥲", label: "Low" },
] as const;

export const WATER_GOAL = 8;
export const MAX_WATER = 12;
export const MAX_NOTES = 1000;

export interface DiaryEntry {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  skinFeel: number | null;
  mood: string | null;
  concerns: string[];
  /** Routine steps ticked off (step ids like "cleanser", "sunscreen"). */
  amDone: string[];
  pmDone: string[];
  water: number;
  sleep: number | null;
  periodDay: boolean;
  notes: string;
  /** ISO time of the last change, for merging device and account copies. */
  updatedAt: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z][a-zA-Z0-9_-]{0,31}$/;
const CONCERN_IDS = new Set<string>(CONCERNS.map((c) => c.id));
const MOOD_IDS = new Set<string>(MOODS.map((m) => m.id));

export const isDate = (v: unknown): v is string => typeof v === "string" && DATE_RE.test(v) && !Number.isNaN(Date.parse(v));

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const ids = (v: unknown, allowed?: Set<string>) =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === "string" && ID_RE.test(x) && (!allowed || allowed.has(x))))].slice(0, 12)
    : [];

export function emptyEntry(date: string): DiaryEntry {
  return { date, skinFeel: null, mood: null, concerns: [], amDone: [], pmDone: [], water: 0, sleep: null, periodDay: false, notes: "", updatedAt: "" };
}

/** Clamp anything entry-shaped into a valid entry, or null if it has no valid date. */
export function cleanEntry(raw: unknown): DiaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isDate(r.date)) return null;
  const feel = num(r.skinFeel);
  const water = num(r.water);
  const sleep = num(r.sleep);
  return {
    date: r.date,
    skinFeel: feel == null ? null : clamp(Math.round(feel), 1, 5),
    mood: typeof r.mood === "string" && MOOD_IDS.has(r.mood) ? r.mood : null,
    concerns: ids(r.concerns, CONCERN_IDS),
    amDone: ids(r.amDone),
    pmDone: ids(r.pmDone),
    water: water == null ? 0 : clamp(Math.round(water), 0, MAX_WATER),
    sleep: sleep == null ? null : clamp(Math.round(sleep * 2) / 2, 0, 24),
    periodDay: r.periodDay === true,
    notes: typeof r.notes === "string" ? r.notes.slice(0, MAX_NOTES) : "",
    updatedAt: typeof r.updatedAt === "string" && !Number.isNaN(Date.parse(r.updatedAt)) ? r.updatedAt : "",
  };
}

/** Has the user actually logged anything for this day? */
export function hasContent(e: DiaryEntry | undefined | null): boolean {
  if (!e) return false;
  return (
    e.skinFeel != null ||
    e.mood != null ||
    e.concerns.length > 0 ||
    e.amDone.length > 0 ||
    e.pmDone.length > 0 ||
    e.water > 0 ||
    e.sleep != null ||
    e.periodDay ||
    e.notes.trim() !== ""
  );
}

/** How many sections are filled in (for analytics: a count, never the content). */
export function filledFields(e: DiaryEntry): number {
  return [
    e.skinFeel != null,
    e.mood != null,
    e.concerns.length > 0,
    e.amDone.length > 0,
    e.pmDone.length > 0,
    e.water > 0,
    e.sleep != null,
    e.periodDay,
    e.notes.trim() !== "",
  ].filter(Boolean).length;
}

// ---- Dates (local calendar days) ------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (k: string, n: number) => {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
};
