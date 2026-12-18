"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSupabase } from "@/lib/supabase/client";
import { track } from "@/lib/analytics/track";
import { filledFields, toKey, type DiaryEntry } from "./model";
import { flushPending, loadAccount, loadLocal, loadPending, saveAccount, saveLocal, type EntryMap } from "./store";

export type SaveStatus = "idle" | "saving" | "saved" | "device" | "queued";

export interface DiaryState {
  /** Today's date key, known only after mount (the server can't know the visitor's day). */
  today: string | null;
  ready: boolean;
  /** Entries are going to the user's account (vs. this device). */
  cloud: boolean;
  entries: EntryMap;
  status: SaveStatus;
  /** Entries just moved from this device to the account. */
  moved: number;
  dismissMoved: () => void;
  save: (entry: DiaryEntry) => void;
}

const SAVE_DELAY = 700;

/** The diary for whoever is here: their account when signed in, this device otherwise. */
export function useDiary(): DiaryState {
  const { configured, loading: authLoading, user } = useAuth();
  const userId = user?.id ?? null;
  const [today, setToday] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ key: string; entries: EntryMap; offline: boolean } | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [moved, setMoved] = useState(0);
  const timers = useRef(new Map<string, number>());
  const queued = useRef(new Map<string, DiaryEntry>());
  const tracked = useRef(new Set<string>());
  const who = useRef<string | null>(null);

  const key = configured && authLoading ? null : (userId ?? "device");
  useEffect(() => {
    who.current = key === "device" ? null : key;
  }, [key]);

  // Today's date (and roll over at midnight if the page stays open).
  useEffect(() => {
    const tick = () => setToday((t) => (t === toKey(new Date()) ? t : toKey(new Date())));
    queueMicrotask(tick);
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Load whenever the person changes (signed out → signed in moves device entries to the account).
  useEffect(() => {
    if (!key) return;
    let live = true;
    const sb = getSupabase();
    if (key === "device" || !sb) {
      queueMicrotask(() => live && setLoaded({ key, entries: loadLocal(), offline: false }));
      return () => {
        live = false;
      };
    }
    loadAccount(sb, key)
      .catch(() => null)
      .then((res) => {
        if (!live) return;
        if (res) {
          setLoaded({ key, entries: res.entries, offline: false });
          if (res.moved) setMoved(res.moved);
        } else {
          setLoaded({ key, entries: loadPending(key), offline: true });
          setStatus("queued");
        }
      });
    return () => {
      live = false;
    };
  }, [key]);

  const persist = useCallback(async (entry: DiaryEntry) => {
    const uid = who.current;
    const sb = getSupabase();
    queued.current.delete(entry.date);
    let result: SaveStatus;
    if (uid && sb) {
      result = (await saveAccount(sb, uid, entry)) === "saved" ? "saved" : "queued";
    } else {
      result = saveLocal(entry) ? "device" : "queued";
    }
    if (queued.current.size === 0) setStatus(result);
    if (!tracked.current.has(entry.date) && result !== "queued") {
      tracked.current.add(entry.date);
      track("diary_entry_saved", { fields: filledFields(entry), account: Boolean(uid), past_day: entry.date !== toKey(new Date()) });
    }
  }, []);

  const save = useCallback(
    (entry: DiaryEntry) => {
      const e = { ...entry, updatedAt: new Date().toISOString() };
      setLoaded((l) => (l ? { ...l, entries: { ...l.entries, [e.date]: e } } : l));
      setStatus("saving");
      queued.current.set(e.date, e);
      const t = timers.current.get(e.date);
      if (t) window.clearTimeout(t);
      timers.current.set(
        e.date,
        window.setTimeout(() => {
          timers.current.delete(e.date);
          void persist(e);
        }, SAVE_DELAY),
      );
    },
    [persist],
  );

  // Never lose a change: on leaving the page, write waiting saves right away
  // (to the device; account saves that can't finish are retried next visit).
  useEffect(() => {
    const flushNow = () => {
      for (const [date, e] of queued.current) {
        const t = timers.current.get(date);
        if (t) window.clearTimeout(t);
        timers.current.delete(date);
        void persist(e);
      }
    };
    const onHide = () => document.visibilityState === "hidden" && flushNow();
    const onOnline = async () => {
      const sb = getSupabase();
      if (who.current && sb) {
        const left = await flushPending(sb, who.current);
        if (left === 0) setStatus((s) => (s === "queued" ? "saved" : s));
      }
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    return () => {
      flushNow();
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
    };
  }, [persist]);

  const ready = Boolean(today && loaded && loaded.key === key);
  return {
    today,
    ready,
    cloud: key !== null && key !== "device",
    entries: ready ? loaded!.entries : {},
    status,
    moved,
    dismissMoved: useCallback(() => setMoved(0), []),
    save,
  };
}
