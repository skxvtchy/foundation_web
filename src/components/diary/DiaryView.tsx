"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSubscription } from "@/lib/billing/useSubscription";
import { track } from "@/lib/analytics/track";
import { buildRoutine } from "@/lib/skin/routine";
import type { SkinType } from "@/lib/skin/products";
import type { MetricKey } from "@/lib/skin/analyze";
import { useDiary, type SaveStatus } from "@/lib/diary/useDiary";
import { computeInsights } from "@/lib/diary/insights";
import { emptyEntry, fromKey } from "@/lib/diary/model";
import DiaryHeader from "./DiaryHeader";
import EntryEditor from "./EntryEditor";
import InsightsPanel from "./InsightsPanel";
import { MonthCalendar, WeekStrip } from "./Calendar";
import { CheckIcon, LockIcon } from "./icons";

const SKIN_KEY = "baddies.diary.skin.v1";
const SKIN_TYPES: { id: SkinType; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "dry", label: "Dry" },
  { id: "oily", label: "Oily" },
  { id: "combination", label: "Combination" },
  { id: "sensitive", label: "Sensitive" },
];
/** Neutral scan scores: without a scan, the routine follows skin type and focus areas only. */
const NEUTRAL: Record<MetricKey, number> = { evenness: 80, redness: 80, shine: 80, texture: 80, underEye: 80, glow: 80 };

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  device: "Saved on this device",
  queued: "Offline: saved here, will sync",
};

function SaveBadge({ status }: { status: SaveStatus }) {
  return (
    <p className={`dy-save is-${status}`} role="status" aria-live="polite">
      {status !== "idle" && (
        <>
          {status === "saving" ? <span className="dy-save-dot" aria-hidden /> : <CheckIcon />}
          {STATUS_TEXT[status]}
        </>
      )}
    </p>
  );
}

function Skeleton() {
  return (
    <div className="dy-layout" aria-busy="true" aria-label="Loading your diary">
      <div className="dy-col-main">
        <div className="dy-skel dy-skel-week" />
        <div className="dy-skel dy-skel-page" />
      </div>
      <div className="dy-col-side">
        <div className="dy-skel dy-skel-cal" />
      </div>
    </div>
  );
}

export default function DiaryView() {
  const { configured, user, profile } = useAuth();
  const { plus } = useSubscription();
  const diary = useDiary();
  const { today, ready, entries } = diary;
  const [selected, setSelected] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [localSkin, setLocalSkin] = useState<SkinType | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const viewed = useRef(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(SKIN_KEY) as SkinType | null;
      if (v && SKIN_TYPES.some((t) => t.id === v)) queueMicrotask(() => setLocalSkin(v));
    } catch {
      /* storage blocked */
    }
  }, []);

  useEffect(() => {
    if (ready && !viewed.current) {
      viewed.current = true;
      track("diary_viewed", { account: diary.cloud, has_entries: Object.keys(entries).length > 0 });
    }
  }, [ready, diary.cloud, entries]);

  const skinType: SkinType = (profile.skinType || localSkin || "normal") as SkinType;
  const focus = profile.focusAreas;
  const routine = useMemo(() => buildRoutine({ scores: NEUTRAL, skinType, focusAreas: focus }), [skinType, focus]);
  const insights = useMemo(() => (today ? computeInsights(entries, today) : null), [entries, today]);

  const sel = selected && today && selected <= today ? selected : today;
  const shownMonth = month ?? (sel ? `${sel.slice(0, 7)}-01` : null);

  const pick = (d: string, scroll = false) => {
    setSelected(d);
    setMonth(`${d.slice(0, 7)}-01`);
    if (scroll && window.matchMedia("(max-width: 899px)").matches) {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const chooseSkin = (t: SkinType) => {
    setLocalSkin(t);
    try {
      localStorage.setItem(SKIN_KEY, t);
    } catch {
      /* storage blocked */
    }
  };

  const signedOut = !user;
  const firstName = profile.name.split(" ")[0];

  return (
    <div className="dy-root">
      <DiaryHeader />
      <main className="dy-main">
        <section className="dy-hero">
          <p className="dy-eyebrow">Skin diary</p>
          <h1 className="dy-title">
            Dear skin<span className="dy-title-comma">,</span>
            <em> how are we today?</em>
          </h1>
          <p className="dy-lede">
            {firstName ? `${firstName}, a` : "A"} minute a day to log how your skin feels, tick off your routine and notice
            what really helps your glow.
          </p>
          <p className="dy-private">
            <LockIcon /> Your diary is private to you.
          </p>
        </section>

        {diary.moved > 0 && (
          <div className="dy-toast" role="status">
            <CheckIcon />
            <span>
              Moved {diary.moved} {diary.moved === 1 ? "entry" : "entries"} from this device to your account.
            </span>
            <button type="button" onClick={diary.dismissMoved} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        {!ready || !today || !sel || !insights ? (
          <Skeleton />
        ) : (
          <div className="dy-layout">
            <div className="dy-col-main" ref={editorRef}>
              <div className="dy-week-row">
                <WeekStrip entries={entries} today={today} selected={sel} onSelect={(d) => pick(d)} />
              </div>
              <div className="dy-bar">
                {sel !== today ? (
                  <button type="button" className="dy-back" onClick={() => pick(today)}>
                    ← Back to today
                  </button>
                ) : (
                  <span />
                )}
                <SaveBadge status={diary.status} />
              </div>

              {insights.logged === 0 && sel === today && (
                <div className="dy-welcome">
                  <span className="dy-welcome-art" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </span>
                  <div>
                    <h2>Your first page is waiting</h2>
                    <p>
                      Start with how your skin feels today. Everything saves as you go, and after a week you&rsquo;ll start to
                      see what your skin loves.
                    </p>
                  </div>
                </div>
              )}

              <EntryEditor
                key={sel}
                entry={entries[sel] ?? emptyEntry(sel)}
                isToday={sel === today}
                am={routine.am}
                pm={routine.pm}
                onChange={diary.save}
                routineExtra={
                  profile.skinType ? (
                    <span className="dy-hint">For {profile.skinType} skin</span>
                  ) : (
                    <label className="dy-skin-pick">
                      <span>For</span>
                      <select value={skinType} onChange={(e) => chooseSkin(e.target.value as SkinType)} aria-label="Skin type for your routine">
                        {SKIN_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label} skin
                          </option>
                        ))}
                      </select>
                    </label>
                  )
                }
              />
              <p className="dy-routine-note">
                Steps come from your Baddies routine. <Link href="/">Scan your skin</Link> for one picked for you.
              </p>
            </div>

            <aside className="dy-col-side" aria-label="Calendar and insights">
              <MonthCalendar
                entries={entries}
                today={today}
                selected={sel}
                month={shownMonth!}
                onMonth={setMonth}
                onSelect={(d) => pick(d, true)}
              />
              <InsightsPanel insights={insights} plus={plus} />
              {signedOut ? (
                <div className="dy-card dy-keep">
                  <h2 className="dy-card-title">Keep it safe</h2>
                  <p>Saved on this device. Create a free account to keep it safe and see it on any phone or laptop.</p>
                  {configured ? (
                    <Link className="btn btn-primary sm" href="/signup?next=/diary" onClick={() => track("diary_signup_clicked")}>
                      Create a free account
                    </Link>
                  ) : null}
                  <p className="dy-fine">
                    Already have one? <Link href="/login?next=/diary">Sign in</Link> and we&rsquo;ll move these entries over.
                  </p>
                </div>
              ) : (
                <p className="dy-fine dy-side-fine">
                  <LockIcon /> Saved to your account. Only you can see your diary, and it&rsquo;s never used for ads.
                </p>
              )}
            </aside>
          </div>
        )}
        {sel && ready && (
          <p className="sr-only" aria-live="polite">
            Showing {fromKey(sel).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </p>
        )}
      </main>
    </div>
  );
}
