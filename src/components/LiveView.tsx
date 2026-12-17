"use client";

import { useEffect, useRef, useState } from "react";
import type { Layers, Product } from "@/lib/makeup/catalog";
import { MakeupRenderer } from "@/lib/makeup/render";
import { detectFrame, loadDetector, prepareVideo } from "@/lib/face/detector";
import type { NormLandmark } from "@/lib/face/landmarks";
import { cameraErrorMessage, startCamera, stopStream } from "@/lib/camera";

interface Props {
  layers: Layers;
  products: Map<string, Product>;
  compare: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

/** Real-time try-on: the current look applied to the live camera feed. */
export default function LiveView({ layers, products, compare, canvasRef }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const look = useRef({ layers, products, compare });
  const [status, setStatus] = useState<"loading" | "live" | "noface" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    look.current = { layers, products, compare };
  });

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    const renderer = new MakeupRenderer();
    let smooth: NormLandmark[] | null = null;
    let lastStatus = "";

    (async () => {
      try {
        const [s, lm] = await Promise.all([startCamera(960, 540), loadDetector()]);
        stream = s;
        await prepareVideo();
        if (cancelled) return stopStream(stream);
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play().catch(() => undefined);

        const loop = () => {
          if (cancelled) return;
          raf = requestAnimationFrame(loop);
          const canvas = canvasRef.current;
          if (!canvas || video.readyState < 2 || !video.videoWidth) return;
          const w = video.videoWidth;
          const h = video.videoHeight;
          const found = detectFrame(lm, video);
          if (found) {
            // Light smoothing to calm jitter without lagging behind.
            smooth = smooth
              ? found.map((p, i) => ({
                  x: smooth![i].x * 0.4 + p.x * 0.6,
                  y: smooth![i].y * 0.4 + p.y * 0.6,
                  z: smooth![i].z * 0.4 + p.z * 0.6,
                }))
              : found;
          } else smooth = null;

          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ctx = canvas.getContext("2d")!;
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          if (smooth && !look.current.compare) {
            renderer.setBase(video, w, h, smooth);
            renderer.render(look.current.layers, look.current.products, []);
            ctx.drawImage(renderer.output, 0, 0);
          } else {
            ctx.drawImage(video, 0, 0, w, h);
          }
          ctx.restore();

          const next = smooth ? "live" : "noface";
          if (next !== lastStatus) {
            lastStatus = next;
            setStatus(next);
          }
        };
        raf = requestAnimationFrame(loop);
      } catch (err) {
        if (!cancelled) {
          setError(cameraErrorMessage(err));
          setStatus("error");
        }
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopStream(stream);
    };
  }, [canvasRef]);

  return (
    <div className="live-view">
      <video ref={videoRef} className="hidden-video" playsInline muted />
      <canvas ref={canvasRef} className="live-canvas" />
      {status === "loading" && (
        <div className="stage-message">
          <div className="spinner" />
          <p>Starting live try-on…</p>
        </div>
      )}
      {status === "noface" && <div className="stage-pill">Looking for your face…</div>}
      {status === "error" && (
        <div className="stage-message">
          <h3>Camera unavailable</h3>
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
