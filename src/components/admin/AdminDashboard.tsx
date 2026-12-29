"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import type { DailyRow, DashboardStats, UsageStats } from "@/lib/analytics/stats";
import s from "./admin.module.css";

type Result = { kind: "ok"; stats: DashboardStats } | { kind: "error"; code: string; message: string };
type Status = Result | { kind: "loading" };

const RANGES = [7, 30, 90] as const;

const METRICS: { key: keyof Omit<DailyRow, "day">; label: string }[] = [
  { key: "visitors", label: "Visitors" },
  { key: "pageViews", label: "Page views" },
  { key: "scans", label: "Skin scans" },
  { key: "shopClicks", label: "Shop clicks" },
  { key: "glowups", label: "Glow-ups" },
  { key: "signups", label: "Sign-ups" },
  { key: "newSubscriptions", label: "New subs" },
];

const FUNNEL_LABELS: Record<string, string> = {
  visit: "Visited",
  scan: "Scanned skin",
  signup: "Signed up",
  glowup: "Made a glow-up",
  upgrade: "Upgraded to Baddies+",
};

const FEATURE_LABELS: Record<string, string> = {
  scan_started: "Opened the camera scan",
  face_captured: "Captured a face",
  face_capture_failed: "Photo had no usable face",
  camera_unavailable: "Camera didn't open",
  skin_analyzed: "Got a skin report",
  live_view_opened: "Live try-on",
  brush_opened: "Makeup brush",
  product_tried: "Tried a product",
  look_tried: "Tried a ready-made look",
  look_saved: "Saved a look",
  saved_look_applied: "Reused a saved look",
  look_downloaded: "Downloaded an image",
  kit_product_added: "Added to My kit",
  glowup_generated: "Made an AI glow-up",
  glowup_look_applied: "Applied a glow-up look",
  checkin_saved: "Saved a skin check-in",
  shop_click: "Clicked through to Amazon",
};

const TAB_LABELS: Record<string, string> = {
  skin: "Skin",
  glowup: "Glow-up",
  face: "Face",
  eyes: "Eyes",
  lips: "Lips",
  looks: "Looks",
  kit: "My kit",
};

const nf = new Intl.NumberFormat("en-US");
const fmt = (n: number) => nf.format(n);
const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0)}%` : "—");
const duration = (seconds: number) => {
  const n = Math.round(seconds);
  return n < 60 ? `${n}s` : `${Math.floor(n / 60)}m ${n % 60}s`;
};
const dayLabel = (d: string, long = false) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });

export default function AdminDashboard() {
  const { configured, loading, session } = useAuth();
  const token = session?.access_token ?? null;
  const [days, setDays] = useState<number>(30);
  const [nonce, setNonce] = useState(0);
  const key = `${token}|${days}|${nonce}`;
  const [result, setResult] = useState<{ key: string; value: Result } | null>(null);
  const status: Status = result?.key === key ? result.value : { kind: "loading" };

  useEffect(() => {
    if (!token) return;
    let live = true;
    const done = (value: Result) => live && setResult({ key, value });
    fetch(`/api/admin/stats?days=${days}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (res.ok) done({ kind: "ok", stats: body as DashboardStats });
        else done({ kind: "error", code: body.code ?? String(res.status), message: body.error ?? "Couldn't load analytics." });
      })
      .catch(() => done({ kind: "error", code: "network", message: "Couldn't reach the server." }));
    return () => {
      live = false;
    };
  }, [key, token, days]);

  if (!configured)
    return <Notice title="Analytics isn't set up yet" text="Add your Supabase keys to .env.local to turn on accounts and analytics." />;
  if (loading) return <Notice title="Loading…" />;
  if (!token)
    return (
      <Notice title="Owners only" text="Sign in with an admin account to see analytics.">
        <Link className="btn btn-primary" href="/login?next=/admin">
          Sign in
        </Link>
      </Notice>
    );
  if (status.kind === "error" && (status.code === "forbidden" || status.code === "sign_in"))
    return (
      <Notice title="Not authorized" text="Sorry, this page is only for the site owner. Your account doesn't have access.">
        <Link className="btn btn-light" href="/">
          Back to Baddies
        </Link>
      </Notice>
    );

  return (
    <main className={s.page}>
      <header className={s.header}>
        <div>
          <p className={s.eyebrow}>Baddies · Owner dashboard</p>
          <h1 className={s.title}>Analytics</h1>
        </div>
        <div className={s.controls}>
          <div className={s.segmented} role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={days === r} className={days === r ? s.segOn : s.seg} onClick={() => setDays(r)}>
                {r} days
              </button>
            ))}
          </div>
          <button type="button" className={s.refresh} onClick={() => setNonce((n) => n + 1)} disabled={status.kind === "loading"}>
            Refresh
          </button>
        </div>
      </header>

      {status.kind === "loading" && <div className={s.skeleton} aria-busy="true" aria-label="Loading analytics" />}
      {status.kind === "error" && (
        <div className={s.error} role="alert">
          {status.message}
        </div>
      )}
      {status.kind === "ok" && <Dashboard stats={status.stats} />}
    </main>
  );
}

function Notice({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <main className={s.page}>
      <div className={s.notice}>
        <h1 className={s.noticeTitle}>{title}</h1>
        {text && <p className={s.muted}>{text}</p>}
        {children}
      </div>
    </main>
  );
}

function Dashboard({ stats }: { stats: DashboardStats }) {
  const t = stats.totals;
  const tiles = [
    { label: "Visitors", value: t.visitors, sub: `${fmt(t.pageViews)} page views` },
    { label: "Skin scans", value: t.scans, sub: `${pct(t.scans, t.visitors)} of visitors` },
    { label: "Sign-ups", value: t.signups, sub: `${pct(t.signups, t.visitors)} of visitors` },
    { label: "Glow-ups", value: t.glowups },
    { label: "Amazon clicks", value: t.shopClicks, sub: t.visitors ? `${(t.shopClicks / t.visitors).toFixed(2)} per visitor` : undefined },
    { label: "Checkouts started", value: t.checkouts },
    { label: "New Baddies+ subs", value: t.newSubscriptions, sub: t.cancellations ? `${fmt(t.cancellations)} canceled` : undefined },
  ];
  const empty = t.events === 0;

  return (
    <>
      <p className={s.range}>
        {dayLabel(stats.since)} – {dayLabel(stats.daily.at(-1)?.day ?? stats.since)} (UTC) · {fmt(t.events)} events
        {stats.truncated && " · showing the first 200,000 events, run the SQL migration for full numbers"}
      </p>
      {empty && <div className={s.hint}>No events yet in this range. Events appear here a few seconds after people use the site.</div>}
      <section className={s.tiles} aria-label="Totals">
        {tiles.map((tile) => (
          <div key={tile.label} className={s.tile}>
            <span className={s.tileLabel}>{tile.label}</span>
            <span className={s.tileValue}>{fmt(tile.value)}</span>
            {tile.sub && <span className={s.tileSub}>{tile.sub}</span>}
          </div>
        ))}
      </section>

      <section className={s.card}>
        <DailyChart daily={stats.daily} />
      </section>

      {stats.usage ? (
        <Usage usage={stats.usage} visitors={t.visitors} />
      ) : (
        <div className={`${s.hint} ${s.sectionHint}`}>
          To see active people, time in the app and feature use, run <code>supabase/migrations/003_usage.sql</code> in the Supabase SQL Editor.
        </div>
      )}

      <div className={s.grid2}>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Funnel</h2>
          <p className={s.cardSub}>People reaching each step in this range</p>
          <Funnel funnel={stats.funnel} />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Top Amazon products</h2>
          <p className={s.cardSub}>Shop-button clicks (affiliate link opens)</p>
          <RankList
            rows={stats.topProducts.map((p) => ({ label: p.product, meta: p.category ?? undefined, value: p.clicks }))}
            empty="No shop clicks yet."
          />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Top looks</h2>
          <p className={s.cardSub}>Glow-up and makeup looks people chose</p>
          <RankList rows={stats.topLooks.map((l) => ({ label: l.look, value: l.count }))} empty="No looks yet." />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Top pages</h2>
          <p className={s.cardSub}>Page views by path</p>
          <RankList rows={stats.topPages.map((p) => ({ label: p.path, value: p.views }))} empty="No page views yet." mono />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Where visitors come from</h2>
          <p className={s.cardSub}>Referring sites (first page of a visit)</p>
          <RankList
            rows={stats.topReferrers.map((r) => ({ label: r.referrer.replace(/^https?:\/\/(www\.)?/, ""), value: r.visits }))}
            empty="No referrers yet: visits so far are direct or from apps."
          />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>All events</h2>
          <p className={s.cardSub}>Every event name recorded in this range</p>
          <RankList rows={stats.eventNames.map((e) => ({ label: e.name, value: e.count }))} empty="No events yet." mono limit={50} />
        </section>
      </div>
    </>
  );
}

function Usage({ usage: u, visitors }: { usage: UsageStats; visitors: number }) {
  const people = (n: number) => `${fmt(n)} ${n === 1 ? "person" : "people"}`;
  const tiles = [
    { label: "Active today", value: fmt(u.active.day), sub: "last 24 hours" },
    { label: "Active this week", value: fmt(u.active.week), sub: "last 7 days" },
    { label: "Active this month", value: fmt(u.active.month), sub: "last 30 days" },
    { label: "Sessions", value: fmt(u.sessions), sub: visitors ? `${(u.sessions / visitors).toFixed(1)} per visitor` : undefined },
    { label: "Avg. time in app", value: duration(u.avgSessionSeconds), sub: "per session, on screen" },
    { label: "Came back", value: fmt(u.returningVisitors), sub: `${pct(u.returningVisitors, visitors)} of visitors` },
    { label: "Accounts", value: fmt(u.accounts.total), sub: `${fmt(u.accounts.new)} new · ${fmt(u.accounts.confirmed)} confirmed` },
    { label: "Signed-in users", value: fmt(u.signedInUsers), sub: "active in this range" },
  ];
  return (
    <>
      <h2 className={s.sectionTitle}>App usage</h2>
      <section className={`${s.tiles} ${s.usageTiles}`} aria-label="App usage">
        {tiles.map((tile) => (
          <div key={tile.label} className={s.tile}>
            <span className={s.tileLabel}>{tile.label}</span>
            <span className={s.tileValue}>{tile.value}</span>
            {tile.sub && <span className={s.tileSub}>{tile.sub}</span>}
          </div>
        ))}
      </section>
      <div className={s.grid2}>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Feature use</h2>
          <p className={s.cardSub}>Times used, and how many people</p>
          <RankList
            rows={u.features.map((f) => ({ label: FEATURE_LABELS[f.name] ?? f.name, meta: people(f.people), value: f.uses })).sort((a, b) => b.value - a.value)}
            empty="Nobody has used the app in this range yet."
            limit={20}
          />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Studio tabs opened</h2>
          <p className={s.cardSub}>Skin opens by itself, so it counts only returns to it</p>
          <RankList
            rows={u.tabs.map((x) => ({ label: TAB_LABELS[x.tab] ?? x.tab, meta: people(x.people), value: x.uses })).sort((a, b) => b.value - a.value)}
            empty="No tabs opened yet."
          />
        </section>
        <section className={s.card}>
          <h2 className={s.cardTitle}>Most tried products</h2>
          <p className={s.cardSub}>Put on a photo in the studio</p>
          <RankList rows={u.products.map((p) => ({ label: p.product, value: p.tries }))} empty="No products tried yet." />
        </section>
      </div>
      <h2 className={s.sectionTitle}>Growth and sales</h2>
    </>
  );
}

function DailyChart({ daily }: { daily: DailyRow[] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]["key"]>("visitors");
  const [hover, setHover] = useState<number | null>(null);
  const label = METRICS.find((m) => m.key === metric)!.label;
  const values = daily.map((d) => d[metric]);
  const max = Math.max(1, ...values);
  const nice = niceMax(max);
  const W = 760;
  const H = 240;
  const pad = { l: 40, r: 8, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = daily.length;
  const slot = iw / Math.max(1, n);
  const barW = Math.max(2, Math.min(28, slot - 2));
  const y = (v: number) => pad.t + ih - (v / nice) * ih;
  const ticks = [0, nice / 2, nice];
  const labelEvery = Math.ceil(n / 8);
  const total = values.reduce((a, b) => a + b, 0);
  const h = hover !== null ? daily[hover] : null;

  return (
    <>
      <div className={s.chartHead}>
        <div>
          <h2 className={s.cardTitle}>Daily {label.toLowerCase()}</h2>
          <p className={s.cardSub}>
            {fmt(total)} {metric === "visitors" ? "visitor-days" : "total"} in range
          </p>
        </div>
        <div className={s.chips} role="group" aria-label="Metric">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={metric === m.key}
              className={metric === m.key ? s.chipOn : s.chip}
              onClick={() => setMetric(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className={s.chartWrap}>
        <div className={s.chartInner} onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} className={s.chart} role="img" aria-label={`Daily ${label}, ${daily.length} days`}>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={pad.l} x2={W - pad.r} y1={y(tk)} y2={y(tk)} className={tk === 0 ? s.axis : s.grid} />
                <text x={pad.l - 8} y={y(tk) + 4} textAnchor="end" className={s.tick}>
                  {fmt(tk)}
                </text>
              </g>
            ))}
            {daily.map((d, i) => {
              const v = d[metric];
              const x = pad.l + i * slot + (slot - barW) / 2;
              const top = y(v);
              const hgt = pad.t + ih - top;
              const r = Math.min(4, barW / 2, hgt);
              return (
                <g key={d.day}>
                  {v > 0 && (
                    <path
                      d={`M${x},${pad.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${pad.t + ih} Z`}
                      className={hover === i ? s.barOn : s.bar}
                    />
                  )}
                  {i % labelEvery === 0 && (
                    <text x={x + barW / 2} y={H - 8} textAnchor="middle" className={s.tick}>
                      {dayLabel(d.day)}
                    </text>
                  )}
                  <rect
                    x={pad.l + i * slot}
                    y={pad.t}
                    width={slot}
                    height={ih}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    tabIndex={-1}
                  />
                </g>
              );
            })}
          </svg>
          {h && hover !== null && (
            <div className={s.tooltip} style={{ left: `${((pad.l + (hover + 0.5) * slot) / W) * 100}%` }}>
              <strong>{dayLabel(h.day, true)}</strong>
              <span>
                {label}: <b>{fmt(h[metric])}</b>
              </span>
            </div>
          )}
        </div>
      </div>
      <details className={s.tableToggle}>
        <summary>Show as table</summary>
        <div className={s.tableScroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Day</th>
                {METRICS.map((m) => (
                  <th key={m.key}>{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.day}>
                  <td>{dayLabel(d.day, true)}</td>
                  {METRICS.map((m) => (
                    <td key={m.key}>{fmt(d[m.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function niceMax(v: number): number {
  const exp = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= v) return Math.max(2, m * exp);
  return v;
}

function Funnel({ funnel }: { funnel: DashboardStats["funnel"] }) {
  const top = Math.max(1, funnel[0]?.count ?? 0);
  return (
    <ol className={s.funnel}>
      {funnel.map((f, i) => (
        <li key={f.step} className={s.funnelRow}>
          <div className={s.funnelText}>
            <span>{FUNNEL_LABELS[f.step] ?? f.step}</span>
            <span>
              <b>{fmt(f.count)}</b>
              {i > 0 && <span className={s.muted}> · {pct(f.count, funnel[i - 1].count)} of previous</span>}
            </span>
          </div>
          <div className={s.track}>
            <div className={s.fill} style={{ width: `${Math.max(f.count ? 1.5 : 0, (f.count / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function RankList({
  rows,
  empty,
  mono,
  limit = 10,
}: {
  rows: { label: string; meta?: string; value: number }[];
  empty: string;
  mono?: boolean;
  limit?: number;
}) {
  if (!rows.length) return <p className={s.empty}>{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className={s.rank}>
      {rows.slice(0, limit).map((r) => (
        <li key={r.label + (r.meta ?? "")} className={s.rankRow}>
          <div className={s.rankBar} style={{ width: `${(r.value / max) * 100}%` }} aria-hidden="true" />
          <span className={mono ? s.rankLabelMono : s.rankLabel} title={r.label}>
            {r.label}
            {r.meta && <span className={s.rankMeta}> · {r.meta}</span>}
          </span>
          <span className={s.rankValue}>{fmt(r.value)}</span>
        </li>
      ))}
    </ol>
  );
}
