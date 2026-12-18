"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSubscription } from "@/lib/billing/useSubscription";
import { openBillingPortal, startCheckout } from "@/lib/billing/client";
import { track } from "@/lib/analytics/track";
import { FREE_GLOWUPS, PLANS, PLUS_GLOWUPS_PER_MONTH, PLUS_PRICE_LABEL } from "@/lib/plans";
import BillingHeader from "./BillingHeader";
import HomeFooter from "@/components/home/HomeFooter";

const [priceAmount, pricePer] = (() => {
  const m = PLUS_PRICE_LABEL.match(/^(.*?)\s*\/\s*(.+)$/);
  return m ? [m[1], m[2]] : [PLUS_PRICE_LABEL, ""];
})();

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "What do I get with Baddies+?",
    a: (
      <>
        Up to {PLUS_GLOWUPS_PER_MONTH} AI glow-ups a month (a fair-use limit that refreshes on the 1st), every makeup look
        and hairstyle, skin progress tracking so you can see how your skin changes week by week, and diary insights
        that show what helps your skin. The skin scan, routine, step-by-step tutorials, skin diary and shade match stay
        free for everyone.
      </>
    ),
  },
  {
    q: "What's free?",
    a: (
      <>
        Everything on the left: your skin scan and AM/PM routine, step-by-step makeup tutorials on your own photo, your
        skin diary, foundation shade match and{" "}
        {FREE_GLOWUPS} AI glow-ups to try it out. No card needed.
      </>
    ),
  },
  {
    q: "How does billing work?",
    a: (
      <>
        Baddies+ is {PLUS_PRICE_LABEL}, charged to your card through Stripe when you join and then on the same day each
        month. We never see or store your card number. Prices shown may not include tax where it applies.
      </>
    ),
  },
  {
    q: "How do I cancel?",
    a: (
      <>
        Any time, in two taps: Account → Manage billing → Cancel. You keep Baddies+ until the end of the month you&rsquo;ve
        paid for and you won&rsquo;t be charged again. No emails to send, no calls.
      </>
    ),
  },
  {
    q: "What happens to my photos?",
    a: (
      <>
        Your camera and skin scan run on your device. For an AI glow-up, your photo is sent to our image provider to
        create the picture and deleted from it right after; we don&rsquo;t keep it. Skin check-ins save numbers only (your
        scores), never photos, and you can delete them.
      </>
    ),
  },
  {
    q: "Is this medical advice?",
    a: (
      <>
        No. Baddies gives general cosmetic guidance. For acne that hurts, sudden changes or anything that worries you,
        please see a dermatologist or doctor.
      </>
    ),
  },
];

export default function PricingView() {
  const { configured, loading: authLoading, user, session } = useAuth();
  const sub = useSubscription();
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    track("pricing_viewed");
  }, []);

  const checkout = async () => {
    track("upgrade_clicked", { source: "pricing" });
    setBusy("checkout");
    setError("");
    try {
      await startCheckout(session);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const manage = async () => {
    setBusy("portal");
    setError("");
    try {
      await openBillingPortal(session);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const ready = !authLoading && !(user && sub.loading);

  let plusCta: React.ReactNode;
  let freeCta: React.ReactNode;
  if (!configured) {
    plusCta = (
      <button className="btn btn-primary lg full" disabled>
        Coming soon
      </button>
    );
    freeCta = (
      <Link className="btn btn-ghost lg full" href="/">
        Open the studio
      </Link>
    );
  } else if (!ready) {
    plusCta = <span className="bl-cta-skeleton" aria-hidden />;
    freeCta = <span className="bl-cta-skeleton ghost" aria-hidden />;
  } else if (!user) {
    plusCta = (
      <Link
        className="btn btn-primary lg full"
        href="/signup?next=/pricing"
        onClick={() => track("upgrade_clicked", { source: "pricing_signed_out" })}
      >
        Get Baddies+
      </Link>
    );
    freeCta = (
      <Link className="btn btn-ghost lg full" href="/signup">
        Start free
      </Link>
    );
  } else if (sub.plus) {
    plusCta = (
      <div className="bl-plus-on">
        <span className="bl-pill on">✦ You&rsquo;re a Baddie+</span>
        <button className="btn btn-ghost full" onClick={manage} disabled={busy !== null}>
          {busy === "portal" ? "Opening…" : "Manage billing"}
        </button>
      </div>
    );
    freeCta = (
      <Link className="btn btn-ghost lg full" href="/">
        Open the studio
      </Link>
    );
  } else {
    plusCta = (
      <button className="btn btn-primary lg full" onClick={checkout} disabled={busy !== null}>
        {busy === "checkout" ? "Opening secure checkout…" : "Get Baddies+"}
      </button>
    );
    freeCta = <span className="bl-pill">Your current plan</span>;
  }

  return (
    <div className="bl-page">
      <BillingHeader />
      <main className="bl-main">
        <section className="bl-hero">
          <span className="bl-kicker">Pricing</span>
          <h1>
            Your glow-up, <em>your pace</em>
          </h1>
          <p>
            Start free with your skin scan, routine, makeup tutorials and skin diary. Join Baddies+ when you want more
            glow-ups and to watch your skin get better over time.
          </p>
        </section>

        <section className="bl-plans" aria-label="Plans">
          <article className="bl-plan">
            <header>
              <h2>{PLANS.free.name}</h2>
              <p className="bl-price">
                <span className="bl-amount">{PLANS.free.price}</span>
                <span className="bl-per">forever</span>
              </p>
              <p className="bl-plan-sub">Everything you need to start your routine.</p>
            </header>
            <ul className="bl-features">
              {PLANS.free.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <div className="bl-cta">{freeCta}</div>
          </article>

          <article className="bl-plan plus">
            <span className="bl-badge">Everything unlocked</span>
            <header>
              <h2>{PLANS.plus.name}</h2>
              <p className="bl-price">
                <span className="bl-amount">{priceAmount}</span>
                {pricePer && <span className="bl-per">/ {pricePer}</span>}
              </p>
              <p className="bl-plan-sub">For your full glow-up era.</p>
            </header>
            <ul className="bl-features">
              <li className="lead">Everything in Free, plus:</li>
              {PLANS.plus.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <div className="bl-cta">
              {plusCta}
              <small>Cancel any time · Secure payment by Stripe</small>
            </div>
          </article>
        </section>

        {error && (
          <p className="auth-error bl-error" role="alert">
            {error}
          </p>
        )}

        <section className="bl-faq" aria-labelledby="faq">
          <h2 id="faq">Questions, answered</h2>
          {FAQ.map(({ q, a }) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <HomeFooter />
    </div>
  );
}
