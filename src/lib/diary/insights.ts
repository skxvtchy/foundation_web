/**
 * Gentle, local-only insights from the diary. Patterns, never diagnoses:
 * the copy always says a pattern isn't proof.
 */
import { addDays, hasContent, type DiaryEntry } from "./model";
import type { EntryMap } from "./store";

export interface Pattern {
  id: string;
  /** One friendly sentence. */
  text: string;
  /** How much better the skin felt on those days (feel points, 1–5 scale). */
  lift: number;
}

export interface Insights {
  /** Days logged in total. */
  logged: number;
  /** Consecutive days (ending today, or yesterday if today isn't logged yet) with at least one routine step. */
  streak: number;
  /** Average skin feel this week (last 7 days incl. today) and the 7 days before. */
  thisWeek: number | null;
  lastWeek: number | null;
  /** Routine days in the last 7. */
  routineDays: number;
  /** Habit patterns; only once there are enough rated days. */
  patterns: Pattern[];
  /** Rated days still needed before patterns can show. */
  needForPatterns: number;
}

export const MIN_FOR_PATTERNS = 7;

const didRoutine = (e: DiaryEntry | undefined) => !!e && e.amDone.length + e.pmDone.length > 0;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function feelsIn(map: EntryMap, from: string, days: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < days; i++) {
    const f = map[addDays(from, i)]?.skinFeel;
    if (f != null) out.push(f);
  }
  return out;
}

interface Habit {
  id: string;
  test: (e: DiaryEntry) => boolean | null;
  good: string;
}

// Each habit splits rated days into "did it" vs "didn't". null = not logged, so the day is left out.
const HABITS: Habit[] = [
  { id: "sleep", test: (e) => (e.sleep == null ? null : e.sleep >= 7), good: "you slept 7 hours or more" },
  { id: "water", test: (e) => (e.water === 0 ? null : e.water >= 6), good: "you drank 6+ glasses of water" },
  { id: "spf", test: (e) => (e.amDone.length ? e.amDone.includes("sunscreen") : null), good: "you wore SPF" },
  { id: "pm", test: (e) => (e.pmDone.length || e.amDone.length ? e.pmDone.length > 0 : null), good: "you did your night routine" },
  { id: "calm", test: (e) => (e.mood == null ? null : e.mood !== "stressed"), good: "you weren't feeling stressed" },
];

export function computeInsights(map: EntryMap, today: string): Insights {
  const entries = Object.values(map).filter(hasContent);
  let streak = 0;
  let day = didRoutine(map[today]) ? today : addDays(today, -1);
  while (didRoutine(map[day])) {
    streak++;
    day = addDays(day, -1);
  }
  let routineDays = 0;
  for (let i = 0; i < 7; i++) if (didRoutine(map[addDays(today, -i)])) routineDays++;

  const rated = entries.filter((e) => e.skinFeel != null);
  const patterns: Pattern[] = [];
  if (rated.length >= MIN_FOR_PATTERNS) {
    for (const h of HABITS) {
      const yes: number[] = [];
      const no: number[] = [];
      for (const e of rated) {
        const t = h.test(e);
        if (t === true) yes.push(e.skinFeel!);
        if (t === false) no.push(e.skinFeel!);
      }
      if (yes.length < 2 || no.length < 2) continue;
      const lift = avg(yes)! - avg(no)!;
      if (lift >= 0.5) {
        patterns.push({ id: h.id, lift, text: `Your skin felt better on days ${h.good}.` });
      }
    }
    patterns.sort((a, b) => b.lift - a.lift);
  }

  return {
    logged: entries.length,
    streak,
    thisWeek: avg(feelsIn(map, addDays(today, -6), 7)),
    lastWeek: avg(feelsIn(map, addDays(today, -13), 7)),
    routineDays,
    patterns: patterns.slice(0, 3),
    needForPatterns: Math.max(0, MIN_FOR_PATTERNS - rated.length),
  };
}
