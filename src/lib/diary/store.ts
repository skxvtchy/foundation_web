/**
 * Where diary entries live.
 *
 * - Signed out: this browser's localStorage (`baddies.diary.v1`).
 * - Signed in: the `skin_diary` table in Supabase (RLS: own rows only).
 *   Saves that fail (offline, flaky network) wait in localStorage under
 *   `baddies.diary.pending.v1` and are retried on the next load or when the
 *   browser comes back online.
 * - On sign-in, entries saved on this device move to the account (upsert by
 *   date; the newer copy of a day wins) and are then removed from the device.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanEntry, hasContent, type DiaryEntry } from "./model";

export const LOCAL_KEY = "baddies.diary.v1";
export const PENDING_KEY = "baddies.diary.pending.v1";
const TABLE = "skin_diary";

export type EntryMap = Record<string, DiaryEntry>;

// ---- localStorage ------------------------------------------------------------

function readMap(key: string): EntryMap {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "{}") as unknown;
    const out: EntryMap = {};
    if (raw && typeof raw === "object") {
      for (const v of Object.values(raw as Record<string, unknown>)) {
        const e = cleanEntry(v);
        if (e) out[e.date] = e;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(key: string, map: EntryMap): boolean {
  try {
    if (Object.keys(map).length) localStorage.setItem(key, JSON.stringify(map));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false; // storage full or blocked (private mode)
  }
}

export const loadLocal = (): EntryMap => readMap(LOCAL_KEY);

export function saveLocal(entry: DiaryEntry): boolean {
  const map = readMap(LOCAL_KEY);
  if (hasContent(entry)) map[entry.date] = entry;
  else delete map[entry.date];
  return writeMap(LOCAL_KEY, map);
}

/** Pending account saves are kept per user so a shared device never mixes diaries. */
function readPending(userId: string): EntryMap {
  try {
    const all = JSON.parse(localStorage.getItem(PENDING_KEY) || "{}") as Record<string, unknown>;
    const mine = all?.[userId];
    if (!mine || typeof mine !== "object") return {};
    const out: EntryMap = {};
    for (const v of Object.values(mine)) {
      const e = cleanEntry(v);
      if (e) out[e.date] = e;
    }
    return out;
  } catch {
    return {};
  }
}

function writePending(userId: string, map: EntryMap) {
  try {
    const all = (JSON.parse(localStorage.getItem(PENDING_KEY) || "{}") || {}) as Record<string, EntryMap>;
    if (Object.keys(map).length) all[userId] = map;
    else delete all[userId];
    if (Object.keys(all).length) localStorage.setItem(PENDING_KEY, JSON.stringify(all));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* nothing we can do */
  }
}

export const hasPending = (userId: string) => Object.keys(readPending(userId)).length > 0;

// ---- Supabase ------------------------------------------------------------------

interface Row {
  entry_date: string;
  skin_feel: number | null;
  mood: string | null;
  concerns: string[] | null;
  am_done: string[] | null;
  pm_done: string[] | null;
  water_glasses: number | null;
  sleep_hours: number | string | null;
  period_day: boolean | null;
  notes: string | null;
  updated_at: string | null;
}

const COLUMNS = "entry_date,skin_feel,mood,concerns,am_done,pm_done,water_glasses,sleep_hours,period_day,notes,updated_at";

const fromRow = (r: Row) =>
  cleanEntry({
    date: r.entry_date,
    skinFeel: r.skin_feel,
    mood: r.mood,
    concerns: r.concerns,
    amDone: r.am_done,
    pmDone: r.pm_done,
    water: r.water_glasses,
    sleep: r.sleep_hours,
    periodDay: r.period_day,
    notes: r.notes,
    updatedAt: r.updated_at,
  });

const toRow = (e: DiaryEntry, userId: string) => ({
  user_id: userId,
  entry_date: e.date,
  skin_feel: e.skinFeel,
  mood: e.mood,
  concerns: e.concerns,
  am_done: e.amDone,
  pm_done: e.pmDone,
  water_glasses: e.water,
  sleep_hours: e.sleep,
  period_day: e.periodDay,
  notes: e.notes.trim() ? e.notes : null,
  updated_at: e.updatedAt || new Date().toISOString(),
});

async function upsertRows(sb: SupabaseClient, userId: string, entries: DiaryEntry[]): Promise<boolean> {
  if (!entries.length) return true;
  const { error } = await sb.from(TABLE).upsert(
    entries.map((e) => toRow(e, userId)),
    { onConflict: "user_id,entry_date" },
  );
  return !error;
}

async function fetchAll(sb: SupabaseClient): Promise<EntryMap | null> {
  const { data, error } = await sb.from(TABLE).select(COLUMNS).order("entry_date", { ascending: false }).limit(1000);
  if (error || !data) return null;
  const out: EntryMap = {};
  for (const r of data as Row[]) {
    const e = fromRow(r);
    if (e) out[e.date] = e;
  }
  return out;
}

const newer = (a: DiaryEntry, b: DiaryEntry | undefined) => !b || (a.updatedAt || "") > (b.updatedAt || "");

/**
 * Load a signed-in user's diary. First retries any saves that were waiting,
 * then moves this device's signed-out entries to the account.
 * Returns null if the account copy can't be read (offline).
 */
export async function loadAccount(sb: SupabaseClient, userId: string): Promise<{ entries: EntryMap; moved: number } | null> {
  const remote = await fetchAll(sb);
  if (!remote) {
    // Offline: show what's waiting to sync so the user doesn't see an empty diary.
    return null;
  }

  // 1) Retry pending saves (the newer copy of a day wins).
  const pending = readPending(userId);
  const retry = Object.values(pending).filter((e) => hasContent(e) && newer(e, remote[e.date]));
  if (await upsertRows(sb, userId, retry)) {
    for (const e of retry) remote[e.date] = e;
    writePending(userId, {});
  }

  // 2) Move signed-out entries from this device to the account.
  const local = loadLocal();
  const moving = Object.values(local).filter((e) => hasContent(e) && newer(e, remote[e.date]));
  let moved = 0;
  if (Object.keys(local).length) {
    if (await upsertRows(sb, userId, moving)) {
      for (const e of moving) remote[e.date] = e;
      moved = moving.length;
      writeMap(LOCAL_KEY, {});
    }
  }
  return { entries: remote, moved };
}

/** What's waiting to sync for this user (shown while offline). */
export const loadPending = (userId: string): EntryMap => readPending(userId);

/** Save one day to the account; if that fails, keep it on the device to retry. */
export async function saveAccount(sb: SupabaseClient, userId: string, entry: DiaryEntry): Promise<"saved" | "queued"> {
  let ok = false;
  try {
    if (hasContent(entry)) ok = await upsertRows(sb, userId, [entry]);
    else ok = !(await sb.from(TABLE).delete().eq("entry_date", entry.date)).error;
  } catch {
    ok = false;
  }
  const pending = readPending(userId);
  if (ok) {
    if (pending[entry.date]) {
      delete pending[entry.date];
      writePending(userId, pending);
    }
    return "saved";
  }
  pending[entry.date] = entry;
  writePending(userId, pending);
  return "queued";
}

/** Retry waiting saves (e.g. when the browser comes back online). Returns how many are still waiting. */
export async function flushPending(sb: SupabaseClient, userId: string): Promise<number> {
  const pending = readPending(userId);
  const list = Object.values(pending);
  if (!list.length) return 0;
  if (await upsertRows(sb, userId, list.filter(hasContent))) {
    writePending(userId, {});
    return 0;
  }
  return list.length;
}
