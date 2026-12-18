import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Waitlist storage.
 *
 * Production: a `waitlist` table in Supabase (see supabase/migrations), written
 * with the service-role key from the server only. Row Level Security is on
 * with no policies, so the public anon key can neither read nor write it.
 *
 * Local development without Supabase keys: sign-ups go to `.data/waitlist.json`
 * (git-ignored) so the form works out of the box. That fallback is never used
 * in production, where a missing key is reported instead.
 */

export interface JoinOutcome {
  /** 1-based place in line. */
  position: number;
  /** The email was already on the list. */
  already: boolean;
}

/** Where a sign-up came from: one of the two forms on the site, or the HTTP API. */
export type Source = "hero" | "footer" | "api";

/**
 * The waitlist can't take sign-ups right now: no Supabase keys in production,
 * or the `waitlist` table hasn't been created yet.
 */
export class WaitlistUnavailable extends Error {}

const MISSING_TABLE =
  "The waitlist table doesn't exist yet. In Supabase, open SQL Editor, paste supabase/migrations/001_waitlist.sql and run it.";

/** PostgREST / Postgres errors that mean "there is no waitlist table". */
function isMissingTable(error: { code?: string; message?: string }) {
  return error.code === "PGRST205" || error.code === "42P01" || /schema cache|does not exist/i.test(error.message ?? "");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

/** Trimmed, lower-cased email, or null when it isn't a plausible address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

let client: SupabaseClient | null | undefined;

function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return client;
}

const localFileAllowed = () => process.env.NODE_ENV !== "production";

export async function addToWaitlist(email: string, source: Source): Promise<JoinOutcome> {
  const db = supabase();
  if (db) return addToSupabase(db, email, source);
  if (localFileAllowed()) return addToLocalFile(email, source);
  throw new WaitlistUnavailable("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to store waitlist sign-ups.");
}

export interface WaitlistStatus {
  /** Where sign-ups go. */
  storage: "supabase" | "local-file" | "none";
  /** True when a sign-up right now would be saved. */
  ready: boolean;
  message: string;
}

/** Is the waitlist set up and accepting sign-ups? Safe to show publicly: no emails, keys or counts. */
export async function waitlistStatus(): Promise<WaitlistStatus> {
  const db = supabase();
  if (db) {
    const { error } = await db.from("waitlist").select("id").limit(1);
    if (!error) return { storage: "supabase", ready: true, message: "The waitlist is open and saving sign-ups to Supabase." };
    if (isMissingTable(error)) return { storage: "supabase", ready: false, message: MISSING_TABLE };
    console.error("[waitlist] status check failed:", error.code, error.message);
    return {
      storage: "supabase",
      ready: false,
      message: "Can't read the waitlist table. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the service_role key, not the anon key).",
    };
  }
  if (localFileAllowed()) {
    return { storage: "local-file", ready: true, message: "Development mode: sign-ups are saved to .data/waitlist.json." };
  }
  return { storage: "none", ready: false, message: "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to store waitlist sign-ups." };
}

/** How many people are on the list, or null when that can't be read. */
export async function countWaitlist(): Promise<number | null> {
  const db = supabase();
  if (db) {
    const { count, error } = await db.from("waitlist").select("id", { count: "exact", head: true });
    if (error) {
      console.error("[waitlist] count failed:", isMissingTable(error) ? MISSING_TABLE : error.message);
      return null;
    }
    return count;
  }
  if (localFileAllowed()) return (await readLocalFile()).length;
  return null;
}

// --- Supabase ----------------------------------------------------------------

async function addToSupabase(db: SupabaseClient, email: string, source: Source): Promise<JoinOutcome> {
  let id: number;
  let already = false;

  const inserted = await db.from("waitlist").insert({ email, source }).select("id").single();
  if (inserted.error) {
    if (isMissingTable(inserted.error)) throw new WaitlistUnavailable(MISSING_TABLE);
    // 23505 = unique_violation: they're already on the list.
    if (inserted.error.code !== "23505") throw new Error(`Waitlist insert failed: ${inserted.error.message}`);
    const existing = await db.from("waitlist").select("id").eq("email", email).single();
    if (existing.error) throw new Error(`Waitlist lookup failed: ${existing.error.message}`);
    id = existing.data.id;
    already = true;
  } else {
    id = inserted.data.id;
  }

  const { count, error } = await db.from("waitlist").select("id", { count: "exact", head: true }).lte("id", id);
  if (error) throw new Error(`Waitlist position failed: ${error.message}`);
  return { position: count ?? 1, already };
}

// --- Local file (development only) ------------------------------------------

interface LocalEntry {
  email: string;
  source: Source;
  created_at: string;
}

const LOCAL_FILE = path.join(process.cwd(), ".data", "waitlist.json");
let writeQueue: Promise<unknown> = Promise.resolve();

async function readLocalFile(): Promise<LocalEntry[]> {
  try {
    const data = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function addToLocalFile(email: string, source: Source): Promise<JoinOutcome> {
  // Serialise writes so two quick sign-ups can't overwrite each other.
  const run = writeQueue.then(async () => {
    const entries = await readLocalFile();
    const index = entries.findIndex((e) => e.email === email);
    if (index >= 0) return { position: index + 1, already: true };
    entries.push({ email, source, created_at: new Date().toISOString() });
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(entries, null, 2));
    return { position: entries.length, already: false };
  });
  writeQueue = run.catch(() => undefined);
  return run;
}
