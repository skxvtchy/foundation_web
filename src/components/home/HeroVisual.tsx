import { IconCheck } from "../icons";

/**
 * Hero illustration for the landing page: a step-by-step tutorial card on an
 * abstract face, a skin-score ring and a skin-diary page. Pure CSS + SVG, no
 * photos or 3D, purely decorative (the copy beside it says the same thing).
 */

const TUTORIAL = [
  { n: 1, title: "Prep", product: "Hydrating primer", swatch: "#f4e4dc", state: "done" },
  { n: 2, title: "Foundation", product: "Fenty Beauty 290", swatch: "#c79066", state: "done" },
  { n: 3, title: "Blush", product: "Rare Beauty Joy", swatch: "#e0857a", state: "now" },
  { n: 4, title: "Lips", product: "MAC Velvet Teddy", swatch: "#a8625a", state: "next" },
] as const;

const WEEK = ["#f7d4dc", "#f7d4dc", "#fde2b8", "#cfe6e1", "#cfe6e1", "#cfe6e1", "#e9dcfa"];

function FaceGuide() {
  return (
    <svg className="hv-face" viewBox="0 0 120 150" aria-hidden>
      <defs>
        <radialGradient id="hv-skin" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#f0c7a8" />
          <stop offset="100%" stopColor="#d9a07c" />
        </radialGradient>
        <radialGradient id="hv-blush">
          <stop offset="0%" stopColor="#e0857a" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#e0857a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* hair */}
      <path d="M14 78 C10 30 36 10 60 10 C86 10 110 30 106 80 L106 140 L92 140 L92 70 C80 50 40 50 28 70 L28 140 L14 140 Z" fill="#4a2a20" />
      {/* face + neck */}
      <rect x="49" y="112" width="22" height="30" rx="8" fill="#d39a78" />
      <ellipse cx="60" cy="74" rx="33" ry="42" fill="url(#hv-skin)" />
      {/* brows */}
      <path d="M38 60 Q46 55 54 59" stroke="#4a2a20" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M66 59 Q74 55 82 60" stroke="#4a2a20" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* closed eyes */}
      <path d="M40 70 Q46 74 52 70" stroke="#3a2019" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M68 70 Q74 74 80 70" stroke="#3a2019" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* nose + lips */}
      <path d="M60 76 Q57 88 61 90" stroke="#b97a5a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M51 100 Q60 96 69 100 Q60 107 51 100 Z" fill="#b86a62" />
      {/* blush placement */}
      <ellipse className="hv-blush" cx="40" cy="86" rx="11" ry="8" fill="url(#hv-blush)" />
      <ellipse className="hv-blush" cx="80" cy="86" rx="11" ry="8" fill="url(#hv-blush)" />
      <ellipse className="hv-target" cx="80" cy="84" rx="15" ry="11" />
      <path className="hv-arrow" d="M96 76 L104 66" />
    </svg>
  );
}

export default function HeroVisual() {
  const score = 78;
  const C = 2 * Math.PI * 34;

  return (
    <div className="lp-hero-visual hv" aria-hidden>
      <span className="lp-sparkle s1" />
      <span className="lp-sparkle s2" />

      {/* Tutorial */}
      <div className="hv-card hv-tutorial">
        <div className="hv-tut-head">
          <span className="lp-card-label">Your tutorial · Soft glam</span>
          <span className="hv-step-count">Step 3 of 4</span>
        </div>
        <div className="hv-progress">
          <i style={{ width: "62%" }} />
        </div>
        <div className="hv-tut-body">
          <div className="hv-face-wrap">
            <FaceGuide />
            <span className="hv-face-tag">Apply here</span>
          </div>
          <ol className="hv-steps">
            {TUTORIAL.map((s) => (
              <li key={s.n} className={`hv-step is-${s.state}`}>
                <span className="hv-step-n">{s.state === "done" ? <IconCheck width={12} height={12} /> : s.n}</span>
                <span className="hv-swatch" style={{ background: s.swatch }} />
                <span className="hv-step-text">
                  <strong>
                    Step {s.n} · {s.title}
                  </strong>
                  <small>{s.product}</small>
                </span>
                {s.state === "now" && <span className="hv-shop">Shop</span>}
              </li>
            ))}
          </ol>
        </div>
        <p className="hv-tip">Smile, dab on the apples of your cheeks, then blend up toward your temples.</p>
      </div>

      {/* Skin score */}
      <div className="hv-card hv-score">
        <span className="lp-card-label">Skin check</span>
        <div className="hv-ring">
          <svg viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="34" className="hv-ring-track" />
            <circle
              cx="40"
              cy="40"
              r="34"
              className="hv-ring-fill"
              strokeDasharray={`${(score / 100) * C} ${C}`}
              transform="rotate(-90 40 40)"
            />
          </svg>
          <span>
            <b>{score}</b>
            <small>glow</small>
          </span>
        </div>
        <ul className="hv-bars">
          <li>
            Hydration <i style={{ ["--v" as string]: "72%" }} />
          </li>
          <li>
            Calm <i style={{ ["--v" as string]: "84%" }} />
          </li>
          <li>
            Even tone <i style={{ ["--v" as string]: "66%" }} />
          </li>
        </ul>
      </div>

      {/* Diary */}
      <div className="hv-card hv-diary">
        <span className="lp-card-label">Skin diary</span>
        <strong className="hv-date">Tuesday</strong>
        <div className="hv-chips">
          <span>Calm</span>
          <span>Hydrated</span>
          <span>8h sleep</span>
        </div>
        <p className="hv-note">Less redness since switching to the gentle cleanser.</p>
        <div className="hv-week">
          {WEEK.map((c, i) => (
            <i key={i} style={{ background: c }} />
          ))}
        </div>
      </div>
    </div>
  );
}
