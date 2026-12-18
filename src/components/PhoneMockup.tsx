import Image from "next/image";
import type { CSSProperties } from "react";
import { PHONE_LOOKS } from "@/lib/looks";

const SWATCHES = ["#f1cbb4", "#d9a27c", "#b9774f", "#c9506b", "#8e2f4a"];

/** The hero phone: AI looks cycling on a face, with the app's UI on top. */
export default function PhoneMockup() {
  return (
    <div className="phone-wrap">
      <div className="phone-glow" aria-hidden="true" />
      <div className="phone">
        <div className="phone-screen">
          {PHONE_LOOKS.map((look, i) => (
            <div className="phone-layer" key={look.name} style={{ "--i": i } as CSSProperties}>
              <Image
                src={look.image}
                alt={i === 0 ? "The Baddies app previewing an AI makeup look on a woman's face" : ""}
                fill
                sizes="(max-width: 960px) 72vw, 320px"
                placeholder="blur"
                preload={i === 0}
                loading={i === 0 ? "eager" : undefined}
                fetchPriority={i === 0 ? "high" : undefined}
              />
              <div className="phone-look">
                <span className="phone-look-name">{look.name}</span>
                <span className="phone-look-match">{look.match}% match for you</span>
              </div>
            </div>
          ))}
          <div className="phone-scan" aria-hidden="true" />
          <div className="phone-corners" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="phone-top" aria-hidden="true">
            <span className="phone-island" />
            <div className="phone-bar">
              <span className="phone-brand">baddies</span>
              <span className="phone-pill">✦ AI look</span>
            </div>
          </div>
          <div className="phone-bottom" aria-hidden="true">
            <div className="phone-swatches">
              {SWATCHES.map((c) => (
                <span key={c} style={{ background: c }} />
              ))}
            </div>
            <span className="phone-cta">Show me how</span>
          </div>
        </div>
      </div>

      <div className="float float-a glass" aria-hidden="true">
        <span className="float-dot" style={{ background: "#d9a27c" }} />
        <span>
          Undertone
          <b>Warm golden</b>
        </span>
      </div>
      <div className="float float-b glass" aria-hidden="true">
        <span className="float-step">3/7</span>
        <span>
          Next step
          <b>Flick the wing</b>
        </span>
      </div>
      <div className="float float-c glass" aria-hidden="true">
        <span className="float-heart">♥</span>
        <span>
          Saved to
          <b>Date night</b>
        </span>
      </div>
      <span className="sparkle s1" aria-hidden="true">✦</span>
      <span className="sparkle s2" aria-hidden="true">✦</span>
      <span className="sparkle s3" aria-hidden="true">✧</span>
    </div>
  );
}
