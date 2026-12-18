"use client";

import { useEffect, useRef } from "react";
import {
  TYPES,
  type AppliedProduct,
  type Category,
  type Layers,
  type Product,
  type ProductType,
  productSource,
} from "@/lib/makeup/catalog";
import Swatch from "./Swatch";
import ProductShop from "./home/ProductShop";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";
import { IconClose, IconEye, IconEyeOff } from "./icons";

interface Props {
  category: Category;
  products: Product[];
  layers: Layers;
  matchedIds: Set<string>;
  focusType: ProductType | null;
  onApply: (type: ProductType, productId: string) => void;
  onUpdate: (type: ProductType, patch: Partial<AppliedProduct>) => void;
  onRemove: (type: ProductType) => void;
}

/** All product types of one category, each with its shades and controls. */
export default function ProductPanel({
  category,
  products,
  layers,
  matchedIds,
  focusType,
  onApply,
  onUpdate,
  onRemove,
}: Props) {
  const types = Object.values(TYPES).filter((t) => t.category === category);
  const refs = useRef(new Map<ProductType, HTMLElement>());

  useEffect(() => {
    if (!focusType) return;
    const el = refs.current.get(focusType);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el?.classList.add("flash");
    const t = setTimeout(() => el?.classList.remove("flash"), 900);
    return () => clearTimeout(t);
  }, [focusType]);

  return (
    <div className="type-list">
      <p className="panel-note">
        Real products from real brands. On-screen colours are close approximations — lighting and screens vary, so
        swatch in store before you buy.
        <span className="disclosure"> {AMAZON_DISCLOSURE}</span>
      </p>
      {types.map((info) => {
        const applied = layers[info.type];
        const shades = products.filter((p) => p.type === info.type);
        const current = applied ? shades.find((p) => p.id === applied.productId) : undefined;
        return (
          <section
            key={info.type}
            className={`type-section ${applied ? "is-applied" : ""}`}
            ref={(el) => {
              if (el) refs.current.set(info.type, el);
            }}
          >
            <header className="type-head">
              <div>
                <h3>{info.label}</h3>
                <p>{current ? `${productSource(current)} — ${current.name} · ${current.finish}` : info.blurb}</p>
              </div>
              {applied && (
                <div className="type-actions">
                  {current && <ProductShop product={current} compact />}
                  <button
                    className="icon-btn sm"
                    onClick={() => onUpdate(info.type, { visible: !applied.visible })}
                    aria-label={applied.visible ? `Hide ${info.label}` : `Show ${info.label}`}
                    title={applied.visible ? "Hide" : "Show"}
                  >
                    {applied.visible ? <IconEye /> : <IconEyeOff />}
                  </button>
                  <button
                    className="icon-btn sm"
                    onClick={() => onRemove(info.type)}
                    aria-label={`Remove ${info.label}`}
                    title="Remove"
                  >
                    <IconClose />
                  </button>
                </div>
              )}
            </header>

            {groupByLine(shades).map(([source, group]) => (
              <div key={source} className="line-group">
                <span className="line-name">{source}</span>
                <div className="swatches" role="group" aria-label={`${source} shades`}>
                  {group.map((p) => (
                    <Swatch
                      key={p.id}
                      color={p.shade}
                      finish={p.finish}
                      label={`${productSource(p)} — ${p.name} (${p.finish})`}
                      selected={applied?.productId === p.id}
                      matched={matchedIds.has(p.id)}
                      custom={p.custom}
                      onClick={() => (applied?.productId === p.id ? onRemove(info.type) : onApply(info.type, p.id))}
                    />
                  ))}
                </div>
              </div>
            ))}

            {applied && (
              <div className="type-controls">
                <label className="slider">
                  <span>Intensity</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(applied.intensity * 100)}
                    onChange={(e) => onUpdate(info.type, { intensity: Number(e.target.value) / 100 })}
                    style={{ "--fill": `${Math.round(applied.intensity * 100)}%` } as React.CSSProperties}
                  />
                  <output>{Math.round(applied.intensity * 100)}</output>
                </label>
                {info.styles && (
                  <div className="chips" role="radiogroup" aria-label={`${info.label} style`}>
                    {info.styles.map((s) => (
                      <button
                        key={s.id}
                        role="radio"
                        aria-checked={(applied.style ?? info.styles![0].id) === s.id}
                        className={`chip ${(applied.style ?? info.styles![0].id) === s.id ? "on" : ""}`}
                        onClick={() => onUpdate(info.type, { style: s.id })}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Products grouped by "Brand Line", in catalog order. */
function groupByLine(products: Product[]): [string, Product[]][] {
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const key = productSource(p);
    const g = groups.get(key);
    if (g) g.push(p);
    else groups.set(key, [p]);
  }
  return [...groups];
}
