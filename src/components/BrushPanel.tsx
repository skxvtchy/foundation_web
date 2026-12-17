"use client";

import { TYPES, type Product, type ProductType } from "@/lib/makeup/catalog";
import Swatch from "./Swatch";
import { IconBrush, IconEraser, IconTrash } from "./icons";

export interface BrushSettings {
  active: boolean;
  type: ProductType;
  productId: string;
  size: number;
  softness: number;
  opacity: number;
  erase: boolean;
}

export const BRUSH_TYPES: ProductType[] = ["blush", "contour", "highlighter", "eyeshadow", "eyeliner", "lipstick"];

/** Sensible starting brushes per product (size is a fraction of face width). */
export const BRUSH_PRESETS: Partial<Record<ProductType, Pick<BrushSettings, "size" | "softness" | "opacity">>> = {
  blush: { size: 0.14, softness: 0.95, opacity: 0.35 },
  contour: { size: 0.08, softness: 0.95, opacity: 0.35 },
  highlighter: { size: 0.06, softness: 0.85, opacity: 0.5 },
  eyeshadow: { size: 0.05, softness: 0.75, opacity: 0.5 },
  eyeliner: { size: 0.012, softness: 0.15, opacity: 0.9 },
  lipstick: { size: 0.035, softness: 0.35, opacity: 0.65 },
};

interface Props {
  brush: BrushSettings;
  products: Product[];
  strokeCount: number;
  onChange: (patch: Partial<BrushSettings>) => void;
  onClear: () => void;
  onDone: () => void;
}

export default function BrushPanel({ brush, products, strokeCount, onChange, onClear, onDone }: Props) {
  const shades = products.filter((p) => p.type === brush.type);
  return (
    <div className="brush-panel" role="dialog" aria-label="Brush">
      <div className="brush-head">
        <strong>
          <IconBrush /> Paint on your face
        </strong>
        <button className="btn btn-primary sm" onClick={onDone}>
          Done
        </button>
      </div>
      <div className="chips">
        {BRUSH_TYPES.map((t) => (
          <button
            key={t}
            className={`chip ${brush.type === t && !brush.erase ? "on" : ""}`}
            onClick={() => {
              const first = products.find((p) => p.type === t);
              onChange({ type: t, erase: false, productId: first?.id ?? "", ...BRUSH_PRESETS[t] });
            }}
          >
            {TYPES[t].label}
          </button>
        ))}
        <button
          className={`chip ${brush.erase ? "on" : ""}`}
          onClick={() => onChange({ erase: !brush.erase })}
          aria-pressed={brush.erase}
        >
          <IconEraser width={14} height={14} /> Eraser
        </button>
      </div>
      {!brush.erase && (
        <div className="swatches tight">
          {shades.map((p) => (
            <Swatch
              key={p.id}
              size="sm"
              color={p.shade}
              finish={p.finish}
              label={p.name}
              selected={brush.productId === p.id}
              onClick={() => onChange({ productId: p.id })}
            />
          ))}
        </div>
      )}
      <div className="brush-sliders">
        <Range label="Size" value={brush.size} min={0.008} max={0.25} onChange={(size) => onChange({ size })} />
        <Range label="Softness" value={brush.softness} min={0} max={1} onChange={(softness) => onChange({ softness })} />
        {!brush.erase && (
          <Range label="Opacity" value={brush.opacity} min={0.05} max={1} onChange={(opacity) => onChange({ opacity })} />
        )}
      </div>
      <button className="btn btn-ghost sm" onClick={onClear} disabled={strokeCount === 0}>
        <IconTrash /> Clear {strokeCount > 0 ? `${strokeCount} ` : ""}stroke{strokeCount === 1 ? "" : "s"}
      </button>
    </div>
  );
}

function Range({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={1000}
        value={Math.round(((value - min) / (max - min)) * 1000)}
        onChange={(e) => onChange(min + (Number(e.target.value) / 1000) * (max - min))}
        style={{ "--fill": `${pct}%` } as React.CSSProperties}
      />
    </label>
  );
}
