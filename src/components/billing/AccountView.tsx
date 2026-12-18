"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { NotConfigured } from "@/components/auth/AuthShell";
import { useSubscription } from "@/lib/billing/useSubscription";
import { fetchQuota, openBillingPortal, startCheckout, type Quota } from "@/lib/billing/client";
import { queryParam } from "@/lib/safe-next";
import { track } from "@/lib/analytics/track";
import { PLUS_PRICE_LABEL } from "@/lib/plans";
import BillingHeader from "./BillingHeader";

const longDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : null;

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Payment due",
  unpaid: "Unpaid",
  canceled: "Ended",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
};

export default function AccountView() {
  const router = useRouter();
  const { configured, loading, user, session, profile, signOut } = useAuth();
  const sub = useSubscription();
  const [quota, setQuota] = useState<{ token: string; q: Quota | null } | null>(null);
  const [busy, setBusy] = useState<"checkout" | "portal" | "signout" | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(false);
  const { refresh } = sub;

  // Signed-out visitors go to sign in, then come back here.
  useEffect(() => {
    if (configured && !loading && !user && busy !== "signout") router.replace("/login?next=/account");
  }, [configured, loading, user, busy, router]);

  // Back from Stripe Checkout: say thanks and re-read the membership (the webhook may land a moment later).
  useEffect(() => {
    if (queryParam("checkout") !== "success") return;
    queueMicrotask(() => setToast(true));
    window.history.replaceState(null, "", "/account");
    refresh();
    const timers = [2000, 5000, 10000, 20000].map((ms) => window.setTimeout(refresh, ms));
    timers.push(window.setTimeout(() => setToast(false), 9000));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [refresh]);

  const token = session?.access_token ?? null;
  useEffect(() => {
    if (!token) return;
    let live = true;
    fetchQuota(session).then((q) => live && setQuota({ token, q }));
    return () => {
      live = false;
    };
    // Re-count when the plan changes (free → plus changes the period).
  }, [token, session, sub.plus]);

  if (!configured) {
    return (
      <div className="bl-page">
        <BillingHeader />
        <main className="bl-main bl-account">
          <h1 className="bl-title">Your account</h1>
          <NotConfigured />
        </main>
      </div>
    );
  }

  if (loading || !user) {
    return (
      <div className="bl-page">
        <BillingHeader />
        <main className="bl-main bl-account" aria-busy="true">
          <span className="bl-cta-skeleton" aria-hidden />
        </main>
      </div>
    );
  }

  const run = async (kind: "checkout" | "portal") => {
    if (kind === "checkout") track("upgrade_clicked", { source: "account" });
    setBusy(kind);
    setError("");
    try {
      await (kind === "checkout" ? startCheckout(session) : openBillingPortal(session));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const name = profile.name || user.email?.split("@")[0] || "you";
  const q = quota && quota.token === token ? quota.q : null;
  const periodEnd = longDate(sub.currentPeriodEnd);
  const hasBilling = !!sub.status; // a Stripe subscription exists (any state)
  const pct = q ? Math.min(100, Math.round((q.used / Math.max(1, q.limit)) * 100)) : 0;

  let planLine: string;
  if (sub.loading) planLine = "Checking your plan…";
  else if (sub.plus && sub.cancelAtPeriodEnd) planLine = periodEnd ? `Cancelled. You keep Baddies+ until ${periodEnd}.` : "Cancelled.";
  else if (sub.plus) planLine = periodEnd ? `Renews on ${periodEnd}. ${PLUS_PRICE_LABEL}.` : `${PLUS_PRICE_LABEL}.`;
  else if (sub.status === "past_due" || sub.status === "unpaid")
    planLine = "Your last payment didn't go through. Update your card to keep Baddies+.";
  else planLine = `Upgrade to Baddies+ for more glow-ups and skin progress tracking. ${PLUS_PRICE_LABEL}, cancel any time.`;

  return (
    <div className="bl-page">
      <BillingHeader />
      {toast && (
        <div className="bl-toast" role="status">
          {sub.plus ? (
            <>
              <strong>Welcome to Baddies+ ✦</strong>
              <span>Your membership is ready. Thank you for joining!</span>
            </>
          ) : (
            <>
              <strong>Payment received ✦</strong>
              <span>We&rsquo;re switching on Baddies+ for you. This takes a few seconds.</span>
            </>
          )}
          <button aria-label="Dismiss" onClick={() => setToast(false)}>
            ×
          </button>
        </div>
      )}
      <main className="bl-main bl-account">
        <header className="bl-account-head">
          <span className="bl-avatar" aria-hidden>
            {name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="bl-title">Hi, {name}</h1>
            <p className="muted">{user.email}</p>
          </div>
        </header>

        <section className={`bl-card ${sub.plus ? "plus" : ""}`} aria-labelledby="plan">
          <div className="bl-card-row">
            <h2 id="plan">Your plan</h2>
            {sub.loading ? (
              <span className="bl-pill">…</span>
            ) : sub.plus ? (
              <span className="bl-pill on">✦ Baddies+</span>
            ) : (
              <span className="bl-pill">Free</span>
            )}
          </div>
          {sub.status && !sub.plus && STATUS_LABEL[sub.status] && sub.status !== "canceled" && (
            <p className="bl-status">Status: {STATUS_LABEL[sub.status]}</p>
          )}
          <p className="bl-plan-line">{planLine}</p>
          <div className="bl-actions">
            {!sub.loading && !sub.plus && (
              <button className="btn btn-primary" onClick={() => run("checkout")} disabled={busy !== null}>
                {busy === "checkout" ? "Opening checkout…" : "Upgrade to Baddies+"}
              </button>
            )}
            {hasBilling && (
              <button className="btn btn-ghost" onClick={() => run("portal")} disabled={busy !== null}>
                {busy === "portal" ? "Opening…" : "Manage billing"}
              </button>
            )}
            {!sub.plus && (
              <Link className="bl-link" href="/pricing">
                Compare plans
              </Link>
            )}
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
        </section>

        <section className="bl-card" aria-labelledby="glowups">
          <div className="bl-card-row">
            <h2 id="glowups">AI glow-ups</h2>
            {q && (
              <span className="bl-count">
                <strong>{q.remaining}</strong> left
              </span>
            )}
          </div>
          {q ? (
            <>
              <div className="bl-meter" role="meter" aria-valuemin={0} aria-valuemax={q.limit} aria-valuenow={q.used} aria-label="Glow-ups used">
                <span style={{ width: `${pct}%` }} />
              </div>
              <p className="muted bl-small">
                {Math.min(q.used, q.limit)} of {q.limit} used
                {q.period === "month"
                  ? ` this month${q.resetsAt ? ` · refreshes ${longDate(q.resetsAt)}` : ""}`
                  : " · free glow-ups never expire"}
              </p>
            </>
          ) : (
            <p className="muted bl-small">{quota ? "We couldn't load your glow-ups right now." : "Loading…"}</p>
          )}
          <Link className="btn btn-ghost sm" href="/">
            Create a glow-up
          </Link>
        </section>

        <section className="bl-card" aria-labelledby="privacy">
          <h2 id="privacy">Your data</h2>
          <p className="muted bl-small">
            Glow-up photos are deleted from our AI provider right after your picture is made. Skin check-ins store your scores
            only, never photos.
          </p>
          <div className="bl-actions">
            <button
              className="btn btn-ghost"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("signout");
                await signOut();
                router.replace("/");
              }}
            >
              {busy === "signout" ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
