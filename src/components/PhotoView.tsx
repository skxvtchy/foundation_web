"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MakeupRenderer } from "@/lib/makeup/render";
import type { PaintHandlers } from "./FaceViewer3D";

interface Props {
  renderer: MakeupRenderer;
  brush: { active: boolean; size: number };
  paint: PaintHandlers;
  /** Face width in photo pixels, to size the brush cursor. */
  faceWidth: number;
}

/** The made-up photo, flat, with a draggable before/after divider. */
export default function PhotoView({ renderer, brush, paint, faceWidth }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(0.5);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [scale, setScale] = useState(1);
  const splitRef = useRef(split);
  const dragging = useRef<"split" | "paint" | null>(null);

  const draw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const src = renderer.output;
    if (c.width !== src.width || c.height !== src.height) {
      c.width = src.width;
      c.height = src.height;
    }
    const ctx = c.getContext("2d")!;
    const sx = Math.round(src.width * splitRef.current);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(renderer.base, 0, 0, sx, c.height, 0, 0, sx, c.height);
    ctx.drawImage(src, sx, 0, c.width - sx, c.height, sx, 0, c.width - sx, c.height);
  }, [renderer]);

  useEffect(() => {
    splitRef.current = brush.active ? 0 : split;
    draw();
  }, [split, brush.active, draw]);

  useEffect(() => renderer.subscribe(draw), [renderer, draw]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ro = new ResizeObserver(() => setScale(c.clientWidth / (c.width || 1)));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const toImage = (ev: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { u: (ev.clientX - rect.left) / rect.width, v: (ev.clientY - rect.top) / rect.height, rect };
  };

  const onDown = (ev: React.PointerEvent) => {
    const { u, v } = toImage(ev);
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    if (brush.active) {
      dragging.current = "paint";
      paint.begin(u, v);
    } else {
      dragging.current = "split";
      setSplit(Math.min(1, Math.max(0, u)));
    }
  };
  const onMove = (ev: React.PointerEvent) => {
    const { u, v, rect } = toImage(ev);
    if (brush.active) setCursor({ x: ev.clientX - rect.left, y: ev.clientY - rect.top });
    if (dragging.current === "paint") paint.move(u, v);
    else if (dragging.current === "split") setSplit(Math.min(1, Math.max(0, u)));
  };
  const onUp = () => {
    if (dragging.current === "paint") paint.end();
    dragging.current = null;
  };

  const showSplit = !brush.active;
  const cursorSize = brush.size * faceWidth * scale;

  return (
    <div className="photo-view">
      <div
        className={`photo-frame ${brush.active ? "painting" : "comparing"}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setCursor(null)}
      >
        <canvas ref={canvasRef} className="photo-canvas" />
        {showSplit && (
          <>
            <div className="split-line" style={{ left: `${split * 100}%` }}>
              <span className="split-knob" aria-hidden>
                ‹ ›
              </span>
            </div>
            <span className="split-label left">Before</span>
            <span className="split-label right">After</span>
          </>
        )}
        {brush.active && cursor && (
          <span
            className="brush-cursor"
            style={{ left: cursor.x, top: cursor.y, width: cursorSize, height: cursorSize }}
          />
        )}
      </div>
      {showSplit && (
        <input
          className="sr-only"
          type="range"
          min={0}
          max={100}
          value={Math.round(split * 100)}
          onChange={(e) => setSplit(Number(e.target.value) / 100)}
          aria-label="Before and after divider"
        />
      )}
    </div>
  );
}
