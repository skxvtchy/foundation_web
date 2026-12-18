"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FaceScan } from "@/lib/face/capture";
import { useAuth } from "@/components/auth/AuthProvider";
import ShopButton from "@/components/ShopButton";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";
import { track } from "@/lib/analytics/track";
import { analyzeSkinHealth, METRIC_ORDER, type SkinReport } from "@/lib/skin/analyze";
import { buildRoutine, CONCERN_LABEL, type RoutineStep } from "@/lib/skin/routine";
import { productLabel, type SkinType } from "@/lib/skin/products";
import SkinProgress from "./SkinProgress";
import { TutorialCta } from "../tutorial/TutorialPanel";

const SKIN_TYPES: { id: SkinType; label: string }[] = [
  { id: "dry", label: "Dry" },
  { id: "oily", label: "Oily" },
  { id: "combination", label: "Combo" },
  { id: "normal", label: "Normal" },
  { id: "sensitive", label: "Sensitive" },
];

const FOCUS_TIPS: Record<string, string> = {
  evenness: "Daily SPF stops marks getting darker; a brightening serum fades them over 6–8 weeks.",
  redness: "Go fragrance-free, skip scrubs, and lean on soothing niacinamide or azelaic acid.",
  shine: "A light gel moisturizer and a BHA a few nights a week keep oil in check — don't over-wash.",
  texture: "Gentle exfoliation or a retinoid smooths things out. No scrubbing or picking.",
  underEye: "Sleep, hydration, SPF and a caffeine eye cream help. Some shadow is genetic — that's normal!",
  glow: "Hydrate (inside and out), add vitamin C in the morning, and exfoliate gently once or twice a week.",
};

function headline(overall: number) {
  if (overall >= 82) return "Your skin is glowing";
  if (overall >= 70) return "Your skin is doing great";
  if (overall >= 58) return "Lovely skin, with room to glow";
  return "Your skin glow-up starts here";
}

const tone = (s: number) => (s >= 78 ? "good" : s >= 62 ? "ok" : "focus");

function ScoreRing({ value }: { value: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="skin-ring" role="img" aria-label={`Overall skin score ${value} out of 100`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <defs>
          <linearGradient id="skin-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f2a7b5" />
            <stop offset="1" stopColor="#b4445d" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--rose-soft)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#skin-ring-grad)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="skin-ring-label">
        <b data-testid="skin-overall">{value}</b>
        <span>/ 100</span>
      </div>
    </div>
  );
}

const Sun = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);

function Shop({ query, compact }: { query: string; compact?: boolean }) {
  return (
    <span className="skin-shop" onClickCapture={() => track("shop_click", { product: query, category: "skincare" })}>
      <ShopButton query={query} compact={compact} />
    </span>
  );
}

function StepCard({ s, n }: { s: RoutineStep; n: number }) {
  return (
    <li className="skin-step">
      <div className="skin-step-num" aria-hidden>
        {n}
      </div>
      <div className="skin-step-body">
        <div className="skin-step-kicker">{s.title}</div>
        <div className="skin-step-product">
          <span className="skin-brand">{s.product.brand}</span> {s.product.name}
        </div>
        <p className="skin-step-why">{s.why}</p>
        <p className="skin-step-often">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {s.howOften}
        </p>
        {s.caution && <p className="skin-step-caution">{s.caution}</p>}
        <div className="skin-step-actions">
          <Shop query={s.product.query} />
          <span className="skin-ingredients">{s.product.ingredients.slice(0, 2).join(" · ")}</span>
        </div>
        {s.alternatives.length > 0 && (
          <details className="skin-alts">
            <summary>
              {s.alternatives.length} other pick{s.alternatives.length > 1 ? "s" : ""}
              {s.alternatives.some((a) => a.budget) ? " (incl. a budget pick)" : ""}
            </summary>
            <ul>
              {s.alternatives.map((a) => (
                <li key={a.product.id}>
                  <span>
                    {productLabel(a.product)}
                    {a.budget && <em className="skin-budget">Budget pick</em>}
                  </span>
                  <Shop query={a.product.query} compact />
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}

/** The Skin tab: skin check scores, what to focus on, and a personal AM/PM routine. */
export default function SkinPanel({ scan, onStartTutorial }: { scan: FaceScan; onStartTutorial?: () => void }) {
  const { profile } = useAuth();
  const [result, setResult] = useState<{ id: string; report: SkinReport | null; error?: boolean } | null>(null);
  const [pickedType, setPickedType] = useState<SkinType | null>(null);
  const tracked = useRef<string | null>(null);

  useEffect(() => {
    // Let the loading state paint before the (short) synchronous analysis.
    const t = setTimeout(() => {
      try {
        const report = analyzeSkinHealth(scan);
        setResult({ id: scan.id, report });
        if (tracked.current !== scan.id) {
          tracked.current = scan.id;
          track("skin_analyzed", { overall: report.overall });
          track("routine_viewed");
        }
      } catch (e) {
        console.error("Skin check failed", e);
        setResult({ id: scan.id, report: null, error: true });
      }
    }, 30);
    return () => clearTimeout(t);
  }, [scan]);

  const report = result?.id === scan.id ? result.report : null;
  const profileType = profile.skinType || null;
  const skinType: SkinType = profileType ?? pickedType ?? report?.guessedType ?? "normal";

  const routine = useMemo(
    () =>
      report
        ? buildRoutine({
            scores: Object.fromEntries(METRIC_ORDER.map((k) => [k, report.metrics[k].score])) as Record<(typeof METRIC_ORDER)[number], number>,
            skinType,
            focusAreas: profile.focusAreas,
          })
        : null,
    [report, skinType, profile.focusAreas],
  );

  if (result?.id === scan.id && result.error) {
    return (
      <div className="skin">
        <p className="panel-intro">
          We couldn&rsquo;t read your skin from this photo. Try a front-facing photo in soft daylight, with your hair
          off your face.
        </p>
      </div>
    );
  }

  if (!report || !routine) {
    return (
      <div className="skin" aria-busy="true">
        <div className="skin-loading">
          <span className="spinner" />
          <p>Checking your skin…</p>
          <span className="muted small">Looking at tone, texture, oil and glow</span>
        </div>
      </div>
    );
  }

  const name = profile.name?.split(" ")[0];

  return (
    <div className="skin" data-testid="skin-panel" data-analysis-ms={Math.round(report.ms)}>
      <section className="skin-hero">
        <ScoreRing value={report.overall} />
        <div className="skin-hero-text">
          <span className="skin-eyebrow">{name ? `${name}'s skin check` : "Your skin check"}</span>
          <h2>{headline(report.overall)}</h2>
          <p>Here&rsquo;s what we see, and a simple routine made for you.</p>
        </div>
      </section>

      <section className="skin-card">
        <ul className="skin-metrics" data-testid="skin-metrics">
          {METRIC_ORDER.map((k) => {
            const m = report.metrics[k];
            return (
              <li key={k} className={`skin-metric ${tone(m.score)}`} title={m.about}>
                <div className="skin-metric-top">
                  <span>{m.label}</span>
                  <b>{m.score}</b>
                </div>
                <div className="skin-bar">
                  <i style={{ width: `${m.score}%` }} />
                </div>
                <p>{m.detail}</p>
              </li>
            );
          })}
        </ul>
        <p className="muted small skin-estimate">
          These are estimates from one photo — lighting, filters and makeup change them. For tracking, scan bare-faced in
          the same soft light each time.
        </p>
      </section>

      {report.focus.length > 0 && (
        <section className="skin-card skin-focus">
          <h3 className="skin-card-title">What to focus on</h3>
          <ol>
            {report.focus.map((k) => (
              <li key={k}>
                <b>{report.metrics[k].label}</b>
                <span>{FOCUS_TIPS[k]}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="skin-card skin-type">
        <h3 className="skin-card-title">Your skin type</h3>
        {profileType ? (
          <p className="muted small">
            From your profile: <b>{SKIN_TYPES.find((s) => s.id === profileType)?.label}</b>. Your routine is built for it.
          </p>
        ) : (
          <>
            <p className="muted small">
              {pickedType ? "Got it — your routine is updated." : `From your scan we'd guess ${SKIN_TYPES.find((s) => s.id === report.guessedType)?.label.toLowerCase()}. Tap to change:`}
            </p>
            <div className="chips" role="radiogroup" aria-label="Skin type">
              {SKIN_TYPES.map((s) => (
                <button
                  key={s.id}
                  role="radio"
                  aria-checked={skinType === s.id}
                  className={`chip ${skinType === s.id ? "on" : ""}`}
                  onClick={() => setPickedType(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </>
        )}
        {routine.targets.length > 0 && (
          <p className="skin-targets">
            Targeting:{" "}
            {routine.targets.map((c) => (
              <span key={c} className="skin-target">
                {CONCERN_LABEL[c]}
              </span>
            ))}
          </p>
        )}
      </section>

      <section className="skin-routine" data-testid="routine-am">
        <h3 className="panel-subhead">
          <span className="skin-time am">
            <Sun />
          </span>
          Morning routine
        </h3>
        <ol className="skin-steps">
          {routine.am.map((s, i) => (
            <StepCard key={s.step + s.product.id} s={s} n={i + 1} />
          ))}
        </ol>
      </section>

      <section className="skin-routine" data-testid="routine-pm">
        <h3 className="panel-subhead">
          <span className="skin-time pm">
            <Moon />
          </span>
          Night routine
        </h3>
        <ol className="skin-steps">
          {routine.pm.map((s, i) => (
            <StepCard key={s.step + s.product.id} s={s} n={i + 1} />
          ))}
        </ol>
      </section>

      <p className="disclosure skin-disclosure">{AMAZON_DISCLOSURE}</p>

      {onStartTutorial && <TutorialCta onStart={onStartTutorial} />}

      <SkinProgress report={report} scanId={scan.id} />

      <section className="skin-card skin-tips">
        <h3 className="skin-card-title">Little rules for big results</h3>
        <ul>
          {routine.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="skin-disclaimer">{routine.disclaimer}</p>
      </section>
    </div>
  );
}
