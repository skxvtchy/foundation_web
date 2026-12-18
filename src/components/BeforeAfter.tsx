"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Drag to compare. On first view it does a little sweep so people notice it
 * can be dragged (skipped for reduced motion or once they touch it).
 */
export default function BeforeAfter({
  before,
  after,
  afterLabel,
}: {
  before: StaticImageData;
  after: StaticImageData;
  afterLabel: string;
}) {
  const [pos, setPos] = useState(50);
  const frame = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  useEffect(() => {
    const el = frame.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const duration = 2600;
        const tick = (now: number) => {
          if (touched.current) return;
          const t = Math.min(1, (now - start) / duration);
          // One smooth swing: 50 → 18 → 82 → 50.
          setPos(50 - Math.sin(t * Math.PI * 2) * 32);
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="ba" ref={frame} style={{ "--pos": `${pos}%` } as CSSProperties}>
      <Image src={after} alt={`The same woman after an AI glow-up: ${afterLabel}`} fill sizes="(max-width: 900px) 92vw, 480px" placeholder="blur" className="ba-img" />
      <div className="ba-before">
        <Image src={before} alt="A woman with a bare face, before the glow-up" fill sizes="(max-width: 900px) 92vw, 480px" placeholder="blur" className="ba-img" />
      </div>
      <span className="ba-tag ba-tag-before">Before</span>
      <span className="ba-tag ba-tag-after">After · {afterLabel}</span>
      <div className="ba-handle" aria-hidden="true">
        <span>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={pos}
        className="ba-range"
        aria-label="Drag to compare before and after"
        onPointerDown={() => (touched.current = true)}
        onKeyDown={() => (touched.current = true)}
        onChange={(e) => {
          touched.current = true;
          setPos(Number(e.target.value));
        }}
      />
    </div>
  );
}
