"use client";

import Link from "next/link";
import { GLOWUP_STYLES, HAIR_STYLES } from "@/lib/glowup-styles";
import { FREE_GLOWUPS, PLANS } from "@/lib/plans";
import { track } from "@/lib/analytics/track";
import { useAuth } from "../auth/AuthProvider";
import { IconBrush, IconCheck, IconLock, IconScan, IconSparkle, IconUpload } from "../icons";
import HeroVisual from "./HeroVisual";

interface Props {
  onScan: () => void;
  onUpload: () => void;
  warmUp: () => void;
}

const LOOKS = Object.values(GLOWUP_STYLES).map((s) => s.label);
const HAIR_COUNT = Object.keys(HAIR_STYLES).filter((k) => k !== "keep").length;

/** A range of skin tones, fair to deep, for the "every shade" visuals. */
const TONES = ["#f6dccb", "#efc8ad", "#e2b08e", "#d39a73", "#c1855f", "#a96d4a", "#8d5638", "#70432b", "#55311f", "#3e2417"];

const STEPS = [
  {
    title: "Scan",
    body: "Two seconds in front of your camera, or one selfie. Good light, no makeup needed.",
  },
  {
    title: "Skin report + routine",
    body: "See what your skin is loving and what it needs, with a simple AM/PM routine of real products.",
  },
  {
    title: "Follow your tutorial",
    body: "Pick a look and go step by step, on your own photo: what to use, where it goes and how to blend it.",
  },
  {
    title: "Track it in your diary",
    body: "Log how your skin feels, what you used and how you slept, and watch your skin check improve over time.",
  },
];

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Is it actually free?",
    a: (
      <>
        Yes. Your skin scan, routine, step-by-step tutorials, skin diary and foundation match are free. Free accounts
        also get {FREE_GLOWUPS} AI glow-ups to try. Baddies+ ({PLANS.plus.price}) unlocks more glow-ups, skin
        progress tracking and diary insights, and you can cancel any time.
      </>
    ),
  },
  {
    q: "Where does my face go?",
    a: (
      <>
        Your scan, skin report and makeup try-on all run in your browser, so your face stays on your device. AI
        glow-ups are the one exception: when you choose to make one, that photo is sent to our AI partner to create
        the looks and deleted right after.
      </>
    ),
  },
  {
    q: "How do the makeup tutorials work?",
    a: (
      <>
        Pick a look and we break it into steps, from prep and foundation to blush, eyes and lips. Each step shows
        where it goes on your own photo, the real product and shade to use, and a quick tip on how to apply it. Go at
        your own pace, tick steps off, and shop any product straight from the step.
      </>
    ),
  },
  {
    q: "Who can see my skin diary?",
    a: (
      <>
        Only you. Your diary is private to your account: entries are protected so no other user can read them, we
        never sell or share them, and diary entries are notes and ratings, not photos. You can delete an entry, or
        your whole account, any time.
      </>
    ),
  },
  {
    q: "Does it work for my skin tone and type?",
    a: (
      <>
        It&rsquo;s built for every skin tone, from very fair to very deep, and every skin type. Lighting matters
        though: face a window in daylight for the most accurate read, and swatch foundation in store if you&rsquo;re
        between shades.
      </>
    ),
  },
  {
    q: "Is the skin report medical advice?",
    a: (
      <>
        No. It&rsquo;s friendly, cosmetic guidance based on a photo. For anything painful, persistent or worrying
        (like cystic acne, rashes or changing moles), please see a dermatologist or doctor.
      </>
    ),
  },
  {
    q: "How are products picked, and do you earn from them?",
    a: (
      <>
        Products are matched to what your scan shows: your skin type, concerns and shade. They&rsquo;re real products
        you can buy today. When you buy through our Amazon links we may earn a small commission, at no extra cost to
        you.
      </>
    ),
  },
  {
    q: "Do I need an account?",
    a: (
      <>
        Not to scan, get your routine or follow a tutorial. You&rsquo;ll need a free account to keep a skin diary,
        create AI glow-ups and save your progress.
      </>
    ),
  },
];

export default function Landing({ onScan, onUpload, warmUp }: Props) {
  const { configured, user, profile } = useAuth();
  const signedIn = configured && !!user;
  const name = profile.name || "";

  const scan = (cta: string) => {
    track("cta_clicked", { cta });
    onScan();
  };
  const upload = (cta: string) => {
    track("cta_clicked", { cta });
    onUpload();
  };

  return (
    <main className="home lp">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="lp-hero">
        <div className="lp-hero-copy">
          <span className="lp-kicker">
            <IconSparkle width={14} height={14} />
            {signedIn && name ? `Welcome back, ${name}` : "Skin care · Tutorials · Skin diary"}
          </span>
          <h1>
            Your skin,
            <br />
            <em>but thriving.</em>
          </h1>
          <p className="lp-lede">
            Scan your face for a skin check and a routine made for you. Learn makeup step by step on your own photo,
            keep a skin diary, and see your AI glow-ups. Every skin tone, every skin type.
          </p>
          <div className="lp-ctas">
            <button
              className="btn btn-primary lg"
              onClick={() => scan("hero_scan")}
              onPointerEnter={warmUp}
              onFocus={warmUp}
            >
              <IconScan /> Scan my face
            </button>
            <button className="btn btn-ghost lg lp-btn-soft" onClick={() => upload("hero_upload")} onPointerEnter={warmUp}>
              <IconUpload /> Upload a selfie
            </button>
          </div>
          <ul className="lp-ticks">
            <li>
              <IconCheck width={15} height={15} /> Free to start
            </li>
            <li>
              <IconCheck width={15} height={15} /> No makeup needed
            </li>
            <li>
              <IconLock width={14} height={14} /> Your face stays on your device
            </li>
          </ul>
        </div>

        <HeroVisual />
      </section>

      {/* -------------------------------------------------------- How it works */}
      <section className="lp-section" aria-labelledby="how">
        <header className="lp-head">
          <span className="lp-kicker">How it works</span>
          <h2 id="how">From selfie to your best skin, one step at a time</h2>
        </header>
        <ol className="lp-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="lp-step">
              <span className="lp-step-n">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------------ Features */}
      <section className="lp-section" aria-labelledby="features">
        <header className="lp-head">
          <span className="lp-kicker">Everything in one place</span>
          <h2 id="features">Made to make you feel like you, glowing</h2>
        </header>
        <div className="lp-features">
          <article className="lp-feature f-skin">
            <div className="lp-feature-art" aria-hidden>
              <div className="art-routine">
                <div>
                  <b>AM</b>
                  <span>Cleanse</span>
                  <span>Treat</span>
                  <span>SPF</span>
                </div>
                <div>
                  <b>PM</b>
                  <span>Cleanse</span>
                  <span>Serum</span>
                  <span>Moisturise</span>
                </div>
              </div>
            </div>
            <h3>A skin routine that&rsquo;s actually yours</h3>
            <p>
              Your scan looks at things like shine, redness and texture, then builds a simple morning and night routine
              of real products for your skin type and goals.
            </p>
          </article>

          <article className="lp-feature f-tutorial">
            <div className="lp-feature-art" aria-hidden>
              <ol className="art-tutorial">
                {[
                  ["Prep", "#f4e4dc"],
                  ["Base", "#c79066"],
                  ["Blush", "#e0857a"],
                  ["Eyes", "#8a5a4a"],
                  ["Lips", "#a8625a"],
                ].map(([t, c], i) => (
                  <li key={t} className={i === 2 ? "now" : i < 2 ? "done" : ""}>
                    <span style={{ background: c }} />
                    {t}
                  </li>
                ))}
              </ol>
            </div>
            <h3>Step-by-step makeup, on your own face</h3>
            <p>
              Every look becomes a tutorial: each step shows exactly where it goes on your photo, the real shade to use
              and how to blend it. Tick it off, move on, shop what you need.
            </p>
            <button className="lp-feature-cta" onClick={() => scan("feature_tutorial")} onPointerEnter={warmUp}>
              Start my tutorial →
            </button>
          </article>

          <article className="lp-feature f-diary">
            <div className="lp-feature-art" aria-hidden>
              <div className="art-diary">
                <div className="art-diary-week">
                  {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                    <span key={i} className={i < 5 ? "on" : ""}>
                      {d}
                    </span>
                  ))}
                </div>
                <p>
                  <b>Today</b> Calm · Hydrated · Used SPF
                </p>
              </div>
            </div>
            <h3>A skin diary that connects the dots</h3>
            <p>
              Jot down how your skin feels, the products you used, sleep, water and your cycle. Over time you&rsquo;ll
              see what makes your skin happy, and what doesn&rsquo;t.
            </p>
            <Link className="lp-feature-cta" href="/diary" onClick={() => track("cta_clicked", { cta: "feature_diary" })}>
              Open my skin diary →
            </Link>
          </article>

          <article className="lp-feature f-glow">
            <div className="lp-feature-art" aria-hidden>
              <div className="art-chips">
                {LOOKS.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </div>
            </div>
            <h3>
              {LOOKS.length} AI glow-up looks + {HAIR_COUNT} hairstyles
            </h3>
            <p>
              From clean girl to full glam, see each look on your own face, then get the exact products that recreate
              it. Your features and skin tone always stay yours.
            </p>
          </article>

          <article className="lp-feature f-makeup">
            <div className="lp-feature-art" aria-hidden>
              <div className="art-swatches">
                {["#a5161f", "#c2545f", "#d98a86", "#b5525e", "#7c2a3c", "#e7a08f", "#9b3d2f", "#c97a6d", "#5a1e2b", "#e5b1a8", "#d0626a", "#8d4a52"].map(
                  (c) => (
                    <span key={c} style={{ background: c }} />
                  ),
                )}
              </div>
            </div>
            <h3>Try 150+ real shades on your own photo</h3>
            <p>
              Lipstick, blush, liner, shadow and more from brands like Fenty, MAC, NARS and Maybelline. Zoom in and play
              before you spend a cent.
            </p>
          </article>

          <article className="lp-feature f-shade">
            <div className="lp-feature-art" aria-hidden>
              <div className="art-tones">
                {TONES.map((t) => (
                  <span key={t} style={{ background: t }} />
                ))}
              </div>
            </div>
            <h3>Your foundation shade, in every brand</h3>
            <p>
              We read your skin depth and undertone, then show your closest match across the brands you love. No more
              orange jawlines.
            </p>
          </article>
        </div>
      </section>

      {/* ------------------------------------------------------------- Privacy */}
      <section className="lp-privacy" aria-labelledby="privacy">
        <div className="lp-privacy-icon" aria-hidden>
          <IconLock width={26} height={26} />
        </div>
        <div>
          <h2 id="privacy">Your face is yours. Full stop.</h2>
          <p>
            Your scan, skin report and makeup try-on happen right in your browser, so your face never leaves your
            device. Your skin diary is private to your account and never shared. When you choose to make an AI glow-up, that one photo goes to our AI partner and is deleted right
            after your looks are made.
          </p>
        </div>
        <ul className="lp-privacy-points">
          <li>
            <IconScan width={16} height={16} /> On-device face tracking
          </li>
          <li>
            <IconSparkle width={16} height={16} /> Glow-up photos deleted after
          </li>
          <li>
            <IconBrush width={16} height={16} /> Diary is private to you
          </li>
          <li>
            <IconCheck width={16} height={16} /> You choose what to share
          </li>
        </ul>
      </section>

      {/* ------------------------------------------------------------- Pricing */}
      <section className="lp-section" aria-labelledby="pricing">
        <header className="lp-head">
          <span className="lp-kicker">Pricing</span>
          <h2 id="pricing">Start free. Upgrade when you&rsquo;re obsessed.</h2>
        </header>
        <div className="lp-plans">
          <article className="lp-plan">
            <h3>{PLANS.free.name}</h3>
            <p className="lp-price">{PLANS.free.price}</p>
            <ul>
              {PLANS.free.features.map((f) => (
                <li key={f}>
                  <IconCheck width={16} height={16} /> {f}
                </li>
              ))}
            </ul>
            <button className="btn btn-ghost full" onClick={() => scan("pricing_free")} onPointerEnter={warmUp}>
              Start with a scan
            </button>
          </article>
          <article className="lp-plan plus">
            <span className="lp-plan-tag">Most glow</span>
            <h3>{PLANS.plus.name}</h3>
            <p className="lp-price">{PLANS.plus.price}</p>
            <ul>
              {PLANS.plus.features.map((f) => (
                <li key={f}>
                  <IconCheck width={16} height={16} /> {f}
                </li>
              ))}
            </ul>
            <Link className="btn btn-primary full" href="/pricing" onClick={() => track("cta_clicked", { cta: "pricing_plus" })}>
              See Baddies+
            </Link>
          </article>
        </div>
      </section>

      {/* ----------------------------------------------------------------- FAQ */}
      <section className="lp-section lp-faq-wrap" aria-labelledby="faq">
        <header className="lp-head">
          <span className="lp-kicker">Questions</span>
          <h2 id="faq">The honest answers</h2>
        </header>
        <div className="lp-faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------------- Final CTA */}
      <section className="lp-final">
        <h2>
          Ready to meet your <em>glowiest</em> self?
        </h2>
        <p>It takes two seconds and a little bit of light.</p>
        <div className="lp-ctas center">
          <button className="btn btn-light lg" onClick={() => scan("final_scan")} onPointerEnter={warmUp}>
            <IconScan /> Scan my face
          </button>
          {signedIn ? (
            <Link className="btn btn-ghost light lg" href="/account" onClick={() => track("cta_clicked", { cta: "final_account" })}>
              My account
            </Link>
          ) : (
            <Link className="btn btn-ghost light lg" href="/signup" onClick={() => track("cta_clicked", { cta: "final_signup" })}>
              Create free account
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
