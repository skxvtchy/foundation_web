import Image from "next/image";
import { Suspense } from "react";
import WaitlistForm from "@/components/WaitlistForm";
import WaitlistCount, { COUNT_FALLBACK } from "@/components/WaitlistCount";
import PhoneMockup from "@/components/PhoneMockup";
import BeforeAfter from "@/components/BeforeAfter";
import { AFTER_IMAGE, BEFORE_IMAGE, LOOKS } from "@/lib/looks";
import { BagIcon, BrushIcon, CameraIcon, CheckIcon, DropIcon, LockIcon, SparkIcon, WandIcon } from "@/components/icons";

const MARQUEE = ["Soft Glam", "Siren Eyes", "Glazed Skin", "Y2K Frost", "Euphoria", "Red Carpet", "Bronzed Goddess", "Doll", "Latte Makeup", "Mob Wife", "Cherry Cola Lips"];

const SHADES = ["#f6d7c3", "#ecc0a1", "#dca681", "#c68a5e", "#a86c45", "#8a5232", "#6b3c22", "#4a2814"];

const VIBES = ["first date but soft", "90s supermodel", "Euphoria at brunch", "no-makeup makeup", "wedding guest glam"];

const FAQ = [
  {
    q: "What is Baddies?",
    a: "An AI makeup app. Take a selfie, try any look on your own face, then follow a step-by-step tutorial with shades matched to your skin.",
  },
  {
    q: "When does it launch?",
    a: "Soon. We're putting the final coat on it right now. Everyone on the waitlist gets an invite before the public launch, in waves, so the earlier you join, the sooner you're in.",
  },
  {
    q: "How much does it cost?",
    a: "Joining the waitlist is 100% free. We'll share pricing with the waitlist first, before launch.",
  },
  {
    q: "Will it work for my skin tone?",
    a: "That's the whole point. Baddies is designed for every skin tone and undertone, and the AI keeps your real skin, features and texture. It only adds makeup.",
  },
  {
    q: "What happens to my selfies?",
    a: "Your photos are only used to create your looks, and you stay in control of them. We'll never sell your photos or your email.",
  },
  {
    q: "What will you email me?",
    a: "Your invite, launch news and the occasional sneak peek. That's it. Unsubscribe anytime.",
  },
];

export default function Home() {
  return (
    <>
      <a href="#join" className="skip">
        Skip to the waitlist
      </a>

      <header className="nav">
        <div className="container nav-inner">
          <a href="#top" className="wordmark" aria-label="Baddies home">
            baddies<span aria-hidden="true">✦</span>
          </a>
          <nav aria-label="Sections" className="nav-links">
            <a href="#glow-up">Glow-up</a>
            <a href="#looks">Looks</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <a href="#join" className="btn btn-small btn-gloss">
            Join waitlist
          </a>
        </div>
      </header>

      <main id="top">
        {/* ---------------------------------------------------------------- Hero */}
        <section className="hero">
          <div className="hero-bg" aria-hidden="true" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">
                <span className="eyebrow-dot" /> AI makeup artist · Coming soon
              </p>
              <h1 className="display">
                Try any look
                <br />
                on <em>your</em> face.
              </h1>
              <p className="lede">
                Baddies is the AI makeup app that shows you exactly how a look will hit on <strong>you</strong>, then walks you
                through recreating it, step by step, shade-matched to your skin.
              </p>
              <div id="join" className="join-anchor">
                <WaitlistForm source="hero" />
              </div>
              <div className="proof">
                <div className="proof-faces" aria-hidden="true">
                  {LOOKS.slice(0, 5).map((look) => (
                    <Image key={look.slug} src={look.image} alt="" width={40} height={40} sizes="40px" />
                  ))}
                </div>
                <p>
                  <Suspense fallback={COUNT_FALLBACK}>
                    <WaitlistCount />
                  </Suspense>
                </p>
              </div>
            </div>
            <PhoneMockup />
          </div>
        </section>

        {/* ------------------------------------------------------------- Marquee */}
        <div className="marquee" aria-label="Looks you can try">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1 ? true : undefined}>
                {MARQUEE.map((name) => (
                  <li key={name}>
                    {name}
                    <span aria-hidden="true">✦</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        {/* ----------------------------------------------------- Before / after */}
        <section id="glow-up" className="section">
          <div className="container split">
            <div className="split-copy reveal">
              <p className="kicker">The glow-up, previewed</p>
              <h2 className="display h2">
                One selfie.
                <br />
                <em>Full glam.</em>
              </h2>
              <p className="body-lg">
                Snap a selfie and Baddies paints the look onto your actual face: your features, your skin, your texture. Not a
                filter that turns you into somebody else. Drag the slider and see for yourself.
              </p>
              <ul className="checks">
                <li>
                  <CheckIcon /> Keeps your face shape, features and real skin texture
                </li>
                <li>
                  <CheckIcon /> Only makeup that real products can recreate
                </li>
                <li>
                  <CheckIcon /> Every look turns into a tutorial you can follow
                </li>
              </ul>
            </div>
            <figure className="split-media reveal">
              <BeforeAfter before={BEFORE_IMAGE} after={AFTER_IMAGE} afterLabel="Bronze glam" />
              <figcaption className="caption">
                <SparkIcon width={14} height={14} /> Real AI glow-up, generated with Higgsfield AI
              </figcaption>
            </figure>
          </div>
        </section>

        {/* --------------------------------------------------------------- Looks */}
        <section id="looks" className="section section-looks">
          <div className="container">
            <div className="section-head reveal">
              <p className="kicker">The looks</p>
              <h2 className="display h2">
                Pick your <em>era.</em>
              </h2>
              <p className="body-lg">
                Start with a signature look or just describe a vibe, and see it on your face in seconds.
              </p>
            </div>
          </div>
          <div className="looks-scroller">
            <ul className="looks">
              {LOOKS.map((look) => (
                <li key={look.slug} className="look reveal">
                  <div className="look-img">
                    <Image src={look.image} alt={`${look.name} makeup look`} fill sizes="(max-width: 700px) 72vw, (max-width: 1100px) 40vw, 280px" placeholder="blur" />
                  </div>
                  <div className="look-body">
                    <h3>{look.name}</h3>
                    <p>{look.line}</p>
                    <div className="look-tags">
                      {look.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  </div>
                  <span className="look-try" aria-hidden="true">
                    Try on me ✦
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="container caption caption-center">
            <SparkIcon width={14} height={14} /> Every face on this page was created with Higgsfield AI
          </p>
        </section>

        {/* ------------------------------------------------------- How it works */}
        <section id="how" className="section">
          <div className="container">
            <div className="section-head reveal">
              <p className="kicker">How it works</p>
              <h2 className="display h2">
                Selfie to <em>slay</em> in three steps.
              </h2>
            </div>
            <ol className="steps">
              <li className="step reveal">
                <span className="step-num">01</span>
                <span className="step-icon">
                  <CameraIcon />
                </span>
                <h3>Snap a selfie</h3>
                <p>Natural light, no makeup needed. Baddies maps your features, skin tone and undertone in seconds.</p>
              </li>
              <li className="step reveal">
                <span className="step-num">02</span>
                <span className="step-icon">
                  <WandIcon />
                </span>
                <h3>Try every look</h3>
                <p>Swipe through looks or type any vibe. See each one on your own face before you touch a brush.</p>
              </li>
              <li className="step reveal">
                <span className="step-num">03</span>
                <span className="step-icon">
                  <BrushIcon />
                </span>
                <h3>Recreate it IRL</h3>
                <p>Follow a step-by-step tutorial with the exact shades for your skin, starting with what&apos;s already in your bag.</p>
              </li>
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------------------- Bento */}
        <section className="section section-tight">
          <div className="container">
            <div className="section-head reveal">
              <p className="kicker">Why you&apos;ll be obsessed</p>
              <h2 className="display h2">
                Like a pro MUA, <em>on call 24/7.</em>
              </h2>
            </div>
            <div className="bento">
              <article className="card card-vibe reveal">
                <span className="card-icon">
                  <WandIcon />
                </span>
                <h3>Describe any vibe</h3>
                <p>Type it how you&apos;d text your bestie. Baddies turns it into a look on your face.</p>
                <div className="vibe-input" aria-hidden="true">
                  <span>soft siren for a rooftop party</span>
                  <i className="caret" />
                </div>
                <div className="vibe-chips" aria-hidden="true">
                  {VIBES.map((v) => (
                    <span key={v}>{v}</span>
                  ))}
                </div>
              </article>

              <article className="card card-shade reveal">
                <span className="card-icon">
                  <DropIcon />
                </span>
                <h3>Shade match that actually matches</h3>
                <p>Foundation, concealer and lip shades picked for your undertone, across the brands you love.</p>
                <div className="shades" aria-hidden="true">
                  {SHADES.map((c, i) => (
                    <span key={c} style={{ background: c }} className={i === 3 ? "is-match" : undefined} />
                  ))}
                </div>
              </article>

              <article className="card card-steps reveal">
                <div className="card-steps-img">
                  <Image src={LOOKS[5].image} alt="" fill sizes="(max-width: 900px) 92vw, 380px" placeholder="blur" />
                </div>
                <div className="card-steps-body">
                  <span className="card-icon">
                    <BrushIcon />
                  </span>
                  <h3>Step-by-step, on your face</h3>
                  <p>Every look broken into simple steps, with placement guides drawn right on your selfie.</p>
                  <ol className="mini-steps" aria-hidden="true">
                    <li className="done">Prep &amp; prime</li>
                    <li className="done">Skin: two pumps, buff out</li>
                    <li className="now">Wing: start at the outer third</li>
                    <li>Line &amp; fill: classic red</li>
                  </ol>
                </div>
              </article>

              <article className="card card-stash reveal">
                <span className="card-icon">
                  <BagIcon />
                </span>
                <h3>Shop your stash first</h3>
                <p>Tell Baddies what&apos;s in your makeup bag and it builds looks around it. Missing something? Get the dupe, not just the splurge.</p>
              </article>

              <article className="card card-tones reveal">
                <div className="tones" aria-hidden="true">
                  {[LOOKS[0], LOOKS[4], LOOKS[2], LOOKS[6], LOOKS[5]].map((look) => (
                    <Image key={look.slug} src={look.image} alt="" width={72} height={72} sizes="72px" />
                  ))}
                </div>
                <h3>Every skin tone. Every undertone.</h3>
                <p>Designed for the full range from day one: deep, fair and everything in between.</p>
              </article>

              <article className="card card-private reveal">
                <span className="card-icon">
                  <LockIcon />
                </span>
                <h3>Your face stays yours</h3>
                <p>Your selfies are only used to create your looks. Never sold, never shared.</p>
              </article>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- Perks */}
        <section className="section section-tight">
          <div className="container">
            <div className="perks reveal">
              <div className="perks-head">
                <p className="kicker">Why join now</p>
                <h2 className="display h2">
                  Waitlist babes <em>get in first.</em>
                </h2>
              </div>
              <ul className="perks-list">
                <li>
                  <span>01</span>
                  <div>
                    <h3>First in line</h3>
                    <p>Invites go out to the waitlist before anyone else, in the order you joined.</p>
                  </div>
                </li>
                <li>
                  <span>02</span>
                  <div>
                    <h3>Shape the drops</h3>
                    <p>Vote on the looks and features we build next. Your feed, your rules.</p>
                  </div>
                </li>
                <li>
                  <span>03</span>
                  <div>
                    <h3>Bring the group chat</h3>
                    <p>Share your link and glow up together on launch day.</p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------------- FAQ */}
        <section id="faq" className="section section-tight">
          <div className="container faq-wrap">
            <div className="section-head reveal">
              <p className="kicker">FAQ</p>
              <h2 className="display h2">
                Questions? <em>We got you.</em>
              </h2>
            </div>
            <div className="faq reveal">
              {FAQ.map((item) => (
                <details key={item.q} name="faq">
                  <summary>
                    {item.q}
                    <span className="faq-plus" aria-hidden="true" />
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- Final CTA */}
        <section className="final">
          <div className="final-collage" aria-hidden="true">
            {LOOKS.map((look) => (
              <div key={look.slug} className="final-tile">
                <Image src={look.image} alt="" fill sizes="(max-width: 700px) 50vw, 25vw" />
              </div>
            ))}
          </div>
          <div className="container final-inner reveal">
            <p className="kicker">Don&apos;t gatekeep yourself</p>
            <h2 className="display h2 final-title">
              Your glow-up has
              <br />a <em>waitlist.</em>
            </h2>
            <p className="body-lg">Get your invite the second Baddies drops.</p>
            <WaitlistForm source="footer" id="join-footer" />
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <a href="#top" className="wordmark">
            baddies<span aria-hidden="true">✦</span>
          </a>
          <p>Every face on this site was generated with Higgsfield AI.</p>
          <p>© 2026 Baddies. All rights reserved.</p>
        </div>
      </footer>
    </>
  );
}
