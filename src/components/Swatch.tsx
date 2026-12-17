import type { Finish } from "@/lib/makeup/catalog";

interface Props {
  color: string;
  finish: Finish;
  label: string;
  selected?: boolean;
  matched?: boolean;
  custom?: boolean;
  size?: "sm" | "md";
  onClick?: () => void;
}

/** A round product swatch whose surface hints at the finish (gloss, shimmer, metallic…). */
export default function Swatch({ color, finish, label, selected, matched, custom, size = "md", onClick }: Props) {
  return (
    <button
      type="button"
      className={`swatch swatch-${size} finish-${finish} ${selected ? "selected" : ""}`}
      style={{ "--swatch": color } as React.CSSProperties}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={selected}
    >
      <span className="swatch-fill" />
      {matched && <span className="swatch-badge" title="Matched to your skin" />}
      {custom && <span className="swatch-custom" aria-hidden />}
    </button>
  );
}
