"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSubscription } from "@/lib/billing/useSubscription";
import { getSupabase } from "@/lib/supabase/client";
import { track } from "@/lib/analytics/track";
import { METRIC_INFO, METRIC_ORDER, type MetricKey, type SkinReport } from "@/lib/skin/analyze";

interface Checkin {
  id: number;
  created_at: string;
  overall: number;
  scores: Partial<Record<MetricKey, number>> | null;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function Sparkline({ values }: { values: number[] }) {
  const W = 300;
  const H = 70;
  const pad = 8;
  const lo = Math.min(...values) - 4;
  const hi = Math.max(...values) + 4;
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - lo) / Math.max(1, hi - lo)) * (H - pad * 2);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`;
  const last = values.length - 1;
  return (
    <svg className="skin-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Overall skin score trend: ${values.join(", ")}`}>
      <defs>
        <linearGradient id="skin-spark-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--rose-2)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--rose-2)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#skin-spark-fill)" />
      <path d={line} fill="none" stroke="var(--rose)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last])} r="4" fill="var(--rose)" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

/** Baddies+ skin progress: save today's numbers, see the trend. Upsell otherwise. */
export default function SkinProgress({ report, scanId }: { report: SkinReport; scanId: string }) {
  const { configured, user } = useAuth();
  const { plus, loading } = useSubscription();
  const [rows, setRows] = useState<Checkin[] | null>(null);
  const [savedScan, setSavedScan] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !user || !plus) return;
    let live = true;
    supabase
      .from("skin_checkins")
      .select("id, created_at, overall, scores")
      .order("created_at", { ascending: true })
      .limit(200)
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) setError("Couldn't load your check-ins right now.");
        setRows((data as Checkin[] | null) ?? []);
      });
    return () => {
      live = false;
    };
  }, [user, plus]);

  // Accounts aren't switched on for this site: nothing to save to.
  if (!configured) return null;

  if (!plus) {
    if (loading) return null;
    return (
      <section className="skin-card skin-upsell">
        <div className="skin-upsell-icon" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17l6-6 4 4 8-8" />
            <path d="M14 7h7v7" />
          </svg>
        </div>
        <div>
          <h3 className="skin-card-title">Track your skin glow-up week by week</h3>
          <p className="muted small">
            With Baddies+ you can save a check-in after each scan and watch your scores climb as your routine works.
          </p>
          <Link className="btn btn-primary sm" href="/pricing" onClick={() => track("upsell_click", { from: "skin_progress" })}>
            See Baddies+
          </Link>
        </div>
      </section>
    );
  }

  const save = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setSaving(true);
    setError(null);
    const scores = Object.fromEntries(METRIC_ORDER.map((k) => [k, report.metrics[k].score]));
    const { data, error: e } = await supabase
      .from("skin_checkins")
      .insert({ overall: report.overall, scores })
      .select("id, created_at, overall, scores")
      .single();
    setSaving(false);
    if (e || !data) {
      setError("Couldn't save your check-in. Please try again.");
      return;
    }
    setSavedScan(scanId);
    setRows((r) => [...(r ?? []), data as Checkin]);
    track("checkin_saved", { overall: report.overall });
  };

  const list = rows ?? [];
  const first = list[0];
  const latest = list[list.length - 1];
  const saved = savedScan === scanId;

  return (
    <section className="skin-card skin-progress" data-testid="skin-progress">
      <h3 className="skin-card-title">
        Your progress <span className="pill-tag">Baddies+</span>
      </h3>
      {list.length >= 2 ? (
        <>
          <Sparkline values={list.map((r) => r.overall)} />
          <div className="skin-spark-dates muted small">
            <span>{fmtDate(first.created_at)}</span>
            <span>
              {list.length} check-ins · {latest.overall - first.overall >= 0 ? "+" : ""}
              {latest.overall - first.overall} overall
            </span>
            <span>{fmtDate(latest.created_at)}</span>
          </div>
          <ul className="skin-deltas">
            {METRIC_ORDER.map((k) => {
              const a = first.scores?.[k];
              const b = latest.scores?.[k];
              if (a == null || b == null) return null;
              const d = b - a;
              return (
                <li key={k} className={d > 0 ? "up" : d < 0 ? "down" : ""}>
                  <span>{METRIC_INFO[k].label}</span>
                  <b>
                    {d > 0 ? "+" : ""}
                    {d}
                  </b>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="muted small">
          {rows === null
            ? "Loading your check-ins…"
            : list.length === 1
              ? "One check-in saved. Scan again next week in similar light to see your trend."
              : "Save your first check-in today, then scan once a week in the same spot and light."}
        </p>
      )}
      <button className="btn btn-primary full" onClick={save} disabled={saving || saved}>
        {saved ? "Saved — see you next week" : saving ? "Saving…" : "Save today's check-in"}
      </button>
      {error && (
        <p className="skin-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted small">We only save the numbers, never your photo.</p>
    </section>
  );
}
