"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceScan } from "@/lib/face/capture";
import type { Layers, Product } from "@/lib/makeup/catalog";
import { MakeupRenderer } from "@/lib/makeup/render";

interface Props {
  scan: FaceScan;
  /** The studio renderer, already showing the makeup up to this step. */
  renderer: MakeupRenderer;
  /** Makeup before this step (the previous step's layers; empty = bare face). */
  before: Layers;
  products: Map<string, Product>;
  beforeLabel: string;
  afterLabel: string;
  /** Changes on every step; replays the reveal sweep. */
  stepKey: string;
  caption?: string;
}

/**
 * The user's own face during a tutorial: the previous step on the left, this
 * step on the right, with a draggable divider. Self-contained: it keeps its
 * own renderer for the "before" side.
 */
export default function TutorialStage({
  scan,
  renderer,
  before,
  products,
  beforeLabel,
  afterLabel,
  stepKey,
  caption,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [beforeRenderer] = useState(() => new MakeupRenderer());
  const [split, setSplit] = useState(0.5);
  const splitRef = useRef(split);
  const dragging = useRef(false);
  const anim = useRef(0);

  const draw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const after = renderer.output;
    const prev = beforeRenderer.output;
    if (!after.width || !prev.width) return;
    if (c.width !== after.width || c.height !== after.height) {
      c.width = after.width;
      c.height = after.height;
    }
    const ctx = c.getContext("2d")!;
    const sx = Math.round(c.width * splitRef.current);
    ctx.clearRect(0, 0, c.width, c.height);
    if (sx > 0) ctx.drawImage(prev, 0, 0, sx, c.height, 0, 0, sx, c.height);
    if (sx < c.width) ctx.drawImage(after, sx, 0, c.width - sx, c.height, sx, 0, c.width - sx, c.height);
  }, [renderer, beforeRenderer]);

  // The "before" side: the same photo with the previous step's makeup.
  useEffect(() => {
    beforeRenderer.setBase(scan.image, scan.image.width, scan.image.height, scan.landmarks);
  }, [beforeRenderer, scan]);
  useEffect(() => {
    beforeRenderer.renderLayers(before, products);
    beforeRenderer.renderStrokes([]);
    draw();
  }, [beforeRenderer, before, products, draw]);

  useEffect(() => renderer.subscribe(draw), [renderer, draw]);

  useEffect(() => {
    splitRef.current = split;
    draw();
  }, [split, draw]);

  // Each new step sweeps the divider from left to the middle, so the new
  // product "goes on" in front of you.
  useEffect(() => {
    cancelAnimationFrame(anim.current);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      anim.current = requestAnimationFrame(() => setSplit(0.5));
      return () => cancelAnimationFrame(anim.current);
    }
    const start = performance.now();
    const from = 0.96;
    const to = 0.5;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      setSplit(from + (to - from) * e);
      if (k < 1 && !dragging.current) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(anim.current);
  }, [stepKey]);

  const at = (ev: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
  };

  return (
    <div className="photo-view tutorial-stage" data-testid="tutorial-stage">
      <div
        className="photo-frame comparing"
        onPointerDown={(ev) => {
          cancelAnimationFrame(anim.current);
          dragging.current = true;
          (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
          setSplit(at(ev));
        }}
        onPointerMove={(ev) => dragging.current && setSplit(at(ev))}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <canvas ref={canvasRef} className="photo-canvas" data-testid="tutorial-canvas" />
        <div className="split-line" style={{ left: `${split * 100}%` }}>
          <span className="split-knob" aria-hidden>
            ‹ ›
          </span>
        </div>
        <span className="split-label left">{beforeLabel}</span>
        <span className="split-label right">{afterLabel}</span>
        {caption && <span className="tutorial-caption">{caption}</span>}
      </div>
      <input
        className="sr-only"
        type="range"
        min={0}
        max={100}
        value={Math.round(split * 100)}
        onChange={(e) => setSplit(Number(e.target.value) / 100)}
        aria-label="Compare before and after this step"
      />
    </div>
  );
}
