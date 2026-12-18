"use client";

import Link from "next/link";
import { MIN_FOR_PATTERNS, type Insights } from "@/lib/diary/insights";
import { SKIN_FEELS } from "@/lib/diary/model";
import { track } from "@/lib/analytics/track";
import { DropFace, LeafIcon, LockIcon } from "./icons";

const fmt = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

function WeekCompare({ thisWeek, lastWeek }: { thisWeek: number | null; lastWeek: number | null }) {
  if (thisWeek == null) return <span className="dy-stat-sub">Rate your skin to see this</span>;
  if (lastWeek == null) return <span className="dy-stat-sub">First week, lovely start</span>;
  const diff = thisWeek - lastWeek;
  if (Math.abs(diff) < 0.25) return <span className="dy-stat-sub">About the same as last week</span>;
  return (
    <span className={`dy-stat-sub ${diff > 0 ? "is-up" : "is-down"}`}>
      {diff > 0 ? "↑" : "↓"} {fmt(Math.abs(diff))} vs last week ({fmt(lastWeek)})
    </span>
  );
}

export default function InsightsPanel({ insights, plus }: { insights: Insights; plus: boolean }) {
  const { streak, thisWeek, lastWeek, routineDays, patterns, needForPatterns } = insights;
  const face = thisWeek == null ? null : SKIN_FEELS[Math.min(4, Math.max(0, Math.round(thisWeek) - 1))];
  const free = plus ? patterns : patterns.slice(0, 1);
  const locked = plus ? [] : patterns.slice(1);

  return (
    <section className="dy-card dy-insights" aria-labelledby="dy-insights-title">
      <h2 id="dy-insights-title" className="dy-card-title">
        Your skin, lately
      </h2>
      <div className="dy-stats">
        <div className="dy-stat">
          <span className="dy-stat-num">{streak}</span>
          <span className="dy-stat-label">day{streak === 1 ? "" : "s"} streak</span>
          <span className="dy-stat-sub">{streak ? "Routine days in a row" : "Tick a routine step to start"}</span>
        </div>
        <div className="dy-stat">
          <span className="dy-stat-num dy-stat-face">
            {face && <DropFace value={face.value} color={face.color} size={26} />}
            {thisWeek == null ? "—" : fmt(thisWeek)}
          </span>
          <span className="dy-stat-label">skin feel this week</span>
          <WeekCompare thisWeek={thisWeek} lastWeek={lastWeek} />
        </div>
        <div className="dy-stat">
          <span className="dy-stat-num">
            {routineDays}
            <small>/7</small>
          </span>
          <span className="dy-stat-label">routine days</span>
          <span className="dy-stat-sub">In the last 7 days</span>
        </div>
      </div>

      <div className="dy-patterns">
        <h3 className="dy-label">
          <LeafIcon /> What seems to help
        </h3>
        {needForPatterns > 0 ? (
          <div className="dy-pattern-wait">
            <p>
              Rate your skin on {needForPatterns} more day{needForPatterns === 1 ? "" : "s"} and we&rsquo;ll look for gentle
              patterns, like whether sleep or SPF lines up with your better-skin days.
            </p>
            <div className="dy-progress" role="progressbar" aria-label="Days until patterns" aria-valuemin={0} aria-valuemax={MIN_FOR_PATTERNS} aria-valuenow={MIN_FOR_PATTERNS - needForPatterns}>
              <span style={{ width: `${((MIN_FOR_PATTERNS - needForPatterns) / MIN_FOR_PATTERNS) * 100}%` }} />
            </div>
          </div>
        ) : patterns.length === 0 ? (
          <p className="dy-pattern-wait">No clear patterns yet. Keep logging and they&rsquo;ll show up here.</p>
        ) : (
          <ul className="dy-pattern-list">
            {free.map((p) => (
              <li key={p.id}>{p.text}</li>
            ))}
            {locked.map((p) => (
              <li key={p.id} className="is-locked" aria-hidden>
                Your skin felt better on days you looked after this habit.
              </li>
            ))}
          </ul>
        )}
        {locked.length > 0 && (
          <div className="dy-unlock">
            <LockIcon />
            <span>
              {locked.length} more pattern{locked.length === 1 ? "" : "s"} found in your diary.
            </span>
            <Link href="/pricing" className="dy-unlock-link" onClick={() => track("upgrade_clicked", { source: "diary_insights" })}>
              See them with Baddies+
            </Link>
          </div>
        )}
        <p className="dy-fine">
          These are patterns in your own notes, not proof. Lots of things affect skin, and this isn&rsquo;t medical advice.
        </p>
      </div>
    </section>
  );
}
