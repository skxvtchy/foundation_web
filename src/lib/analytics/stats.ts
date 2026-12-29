import type { SupabaseClient } from "@supabase/supabase-js";

/** What GET /api/admin/stats returns (also the shape of SQL analytics_dashboard()). */
export interface DashboardStats {
  days: number;
  /** First UTC day in the window, YYYY-MM-DD. */
  since: string;
  source?: "rpc" | "scan";
  /** True when the JS fallback hit its row cap; numbers are then a lower bound. */
  truncated?: boolean;
  totals: {
    visitors: number;
    pageViews: number;
    scans: number;
    signups: number;
    glowups: number;
    shopClicks: number;
    checkouts: number;
    newSubscriptions: number;
    cancellations: number;
    events: number;
  };
  daily: DailyRow[];
  funnel: { step: "visit" | "scan" | "signup" | "glowup" | "upgrade"; count: number }[];
  topProducts: { product: string; category: string | null; clicks: number }[];
  topLooks: { look: string; count: number }[];
  topPages: { path: string; views: number }[];
  topReferrers: { referrer: string; visits: number }[];
  eventNames: { name: string; count: number }[];
  /** Null until supabase/migrations/003_usage.sql has been run. */
  usage?: UsageStats | null;
}

/** How people use the app: what SQL analytics_usage() returns (migration 003). */
export interface UsageStats {
  /** Different browsers seen in the last 1, 7 and 30 days, whatever the range. */
  active: { day: number; week: number; month: number };
  sessions: number;
  /** Mean time on screen per session that reported any, in seconds. */
  avgSessionSeconds: number;
  /** Browsers seen on two or more days in the range. */
  returningVisitors: number;
  signedInUsers: number;
  /** From Supabase Auth itself, so it includes people who opted out of tracking. */
  accounts: { total: number; confirmed: number; new: number };
  features: { name: string; people: number; uses: number }[];
  tabs: { tab: string; people: number; uses: number }[];
  products: { product: string; tries: number }[];
}

export interface DailyRow {
  day: string;
  visitors: number;
  pageViews: number;
  scans: number;
  signups: number;
  glowups: number;
  shopClicks: number;
  checkouts: number;
  newSubscriptions: number;
  events: number;
}

interface Row {
  id: number;
  created_at: string;
  name: string;
  anon_id: string | null;
  user_id: string | null;
  path: string | null;
  referrer: string | null;
  props: Record<string, unknown> | null;
}

const PAGE = 1000;
const MAX_ROWS = 200_000;
const LOOK_EVENTS = new Set(["glowup_generated", "look_selected", "look_tried"]);

export function clampDays(value: string | null): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(365, Math.max(1, n)) : 30;
}

/** Start of the window: midnight UTC, (days - 1) days before today. */
export function windowStart(days: number, now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
}

/** Prefer the SQL function (one round trip); scan rows if it isn't installed. */
export async function dashboardStats(admin: SupabaseClient, days: number): Promise<DashboardStats> {
  const { data, error } = await admin.rpc("analytics_dashboard", { p_days: days });
  if (!error && data && typeof data === "object") return { ...(data as DashboardStats), source: "rpc" };
  return scanStats(admin, days);
}

/** App usage, or null when the SQL function isn't installed yet. */
export async function usageStats(admin: SupabaseClient, days: number): Promise<UsageStats | null> {
  const { data, error } = await admin.rpc("analytics_usage", { p_days: days });
  if (error) console.warn("analytics: usage not loaded (run 003_usage.sql?)", error.message);
  return !error && data ? (data as UsageStats) : null;
}

/** Fallback: page through the window's rows (keyset on id) and aggregate here. */
export async function scanStats(admin: SupabaseClient, days: number): Promise<DashboardStats> {
  const since = windowStart(days);
  const rows: Row[] = [];
  let lastId = 0;
  let truncated = false;
  for (;;) {
    const { data, error } = await admin
      .from("events")
      .select("id,created_at,name,anon_id,user_id,path,referrer,props")
      .gte("created_at", since.toISOString())
      .gt("id", lastId)
      .order("id", { ascending: true })
      .limit(PAGE);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE) break;
    lastId = page[page.length - 1].id;
    if (rows.length >= MAX_ROWS) {
      truncated = true;
      break;
    }
  }
  return { ...aggregate(rows, days, since), source: "scan", ...(truncated ? { truncated } : {}) };
}

export function aggregate(rows: Row[], days: number, since: Date): DashboardStats {
  const dayKeys: string[] = [];
  for (let i = 0; i < days; i++) dayKeys.push(new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  const daily = new Map<string, DailyRow & { anon: Set<string> }>(
    dayKeys.map((day) => [
      day,
      { day, visitors: 0, pageViews: 0, scans: 0, signups: 0, glowups: 0, shopClicks: 0, checkouts: 0, newSubscriptions: 0, events: 0, anon: new Set() },
    ]),
  );
  const visitors = new Set<string>();
  const actors = { scan: new Set<string>(), signup: new Set<string>(), glowup: new Set<string>(), upgrade: new Set<string>() };
  const totals: DashboardStats["totals"] = {
    visitors: 0, pageViews: 0, scans: 0, signups: 0, glowups: 0, shopClicks: 0, checkouts: 0, newSubscriptions: 0, cancellations: 0, events: 0,
  };
  const products = new Map<string, { clicks: number; category: string | null }>();
  const looks = new Map<string, number>();
  const pages = new Map<string, number>();
  const referrers = new Map<string, number>();
  const names = new Map<string, number>();
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);

  for (const r of rows) {
    const d = daily.get(r.created_at.length >= 10 ? new Date(r.created_at).toISOString().slice(0, 10) : "");
    const actor = r.user_id ?? (r.anon_id ? `a:${r.anon_id}` : null);
    const props = r.props ?? {};
    totals.events++;
    inc(names, r.name);
    if (r.anon_id) visitors.add(r.anon_id);
    if (d) {
      d.events++;
      if (r.anon_id) d.anon.add(r.anon_id);
    }
    switch (r.name) {
      case "page_view":
        totals.pageViews++;
        if (d) d.pageViews++;
        if (r.path) inc(pages, r.path);
        if (r.referrer) inc(referrers, r.referrer);
        break;
      case "skin_analyzed":
        totals.scans++;
        if (d) d.scans++;
        if (actor) actors.scan.add(actor);
        break;
      case "signup_completed":
        totals.signups++;
        if (d) d.signups++;
        if (actor) actors.signup.add(actor);
        break;
      case "glowup_generated":
        totals.glowups++;
        if (d) d.glowups++;
        if (actor) actors.glowup.add(actor);
        break;
      case "shop_click": {
        totals.shopClicks++;
        if (d) d.shopClicks++;
        const product = str(props.product);
        if (product) {
          const p = products.get(product) ?? { clicks: 0, category: null };
          p.clicks++;
          // Same tie-break as SQL max(): the alphabetically largest category.
          const cat = str(props.category);
          if (cat && (!p.category || cat > p.category)) p.category = cat;
          products.set(product, p);
        }
        break;
      }
      case "checkout_started":
        totals.checkouts++;
        if (d) d.checkouts++;
        break;
      case "subscription_created":
        totals.newSubscriptions++;
        if (d) d.newSubscriptions++;
        if (actor) actors.upgrade.add(actor);
        break;
      case "subscription_canceled":
        totals.cancellations++;
        break;
    }
    if (LOOK_EVENTS.has(r.name)) {
      const look = str(props.look) ?? str(props.style);
      if (look) inc(looks, look);
    }
  }
  totals.visitors = visitors.size;

  const top = <T,>(m: Map<string, number>, make: (k: string, n: number) => T, limit = 10) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, limit).map(([k, n]) => make(k, n));

  return {
    days,
    since: since.toISOString().slice(0, 10),
    totals,
    daily: dayKeys.map((k) => {
      const { anon, ...row } = daily.get(k)!;
      return { ...row, visitors: anon.size };
    }),
    funnel: [
      { step: "visit", count: visitors.size },
      { step: "scan", count: actors.scan.size },
      { step: "signup", count: actors.signup.size },
      { step: "glowup", count: actors.glowup.size },
      { step: "upgrade", count: actors.upgrade.size },
    ],
    topProducts: [...products.entries()]
      .sort((a, b) => b[1].clicks - a[1].clicks || (a[0] < b[0] ? -1 : 1))
      .slice(0, 10)
      .map(([product, p]) => ({ product, category: p.category, clicks: p.clicks })),
    topLooks: top(looks, (look, count) => ({ look, count })),
    topPages: top(pages, (path, views) => ({ path, views })),
    topReferrers: top(referrers, (referrer, visits) => ({ referrer, visits })),
    eventNames: top(names, (name, count) => ({ name, count }), 50),
  };
}
