"use client";

import { type Product } from "@/lib/makeup/catalog";
import type { SkinAnalysis } from "@/lib/makeup/color";
import { IconCheck, IconSparkle } from "./icons";

interface Props {
  skin: SkinAnalysis;
  appliedId?: string;
  onApply: (p: Product) => void;
}

/** Shows the foundation shades closest to the scanned skin tone. */
export default function ShadeMatch({ skin, appliedId, onApply }: Props) {
  const [best, ...rest] = skin.byLine;
  return (
    <div className="shade-match" title="Estimated from your scan. Lighting changes how skin looks on camera, so try the close shades too.">
      <div className="shade-match-top">
        <span className="skin-chip" style={{ background: skin.skin }} aria-hidden />
        <div>
          <span className="eyebrow">
            <IconSparkle width={13} height={13} /> Your foundation match
          </span>
          <strong>
            {best.brand} {best.name}
          </strong>
          <span className="muted">
            {cap(skin.depth)} skin · {skin.undertone} undertone
          </span>
        </div>
        <button className={`btn sm ${appliedId === best.id ? "btn-ghost" : "btn-primary"}`} onClick={() => onApply(best)}>
          {appliedId === best.id ? (
            <>
              <IconCheck /> Applied
            </>
          ) : (
            "Try it"
          )}
        </button>
      </div>
      {rest.length > 0 && (
        <div className="shade-alts">
          <span className="muted">Your shade in other brands:</span>
          {rest.map((p) => (
            <button
              key={p.id}
              className={`alt ${appliedId === p.id ? "on" : ""}`}
              onClick={() => onApply(p)}
              title={`Try ${p.brand} ${p.line} in ${p.name}`}
            >
              <span style={{ background: p.shade }} />
              {p.brand} {p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
