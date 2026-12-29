"use client";

import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { captureFace, type FaceScan } from "@/lib/face/capture";
import { track } from "@/lib/analytics/track";
import { detectFrame, loadDetector, prepareVideo } from "@/lib/face/detector";
import type { NormLandmark } from "@/lib/face/landmarks";
import { startCamera, stopStream, cameraErrorMessage } from "@/lib/camera";
import { IconClose, IconUpload } from "./icons";

interface Props {
  onCapture: (scan: FaceScan) => void;
  onCancel: () => void;
  onUpload: () => void;
}

type Phase = "loading" | "scanning" | "error";

const HOLD_SECONDS = 1.8;
const RING = 100;

/** Live camera face scan: guides the user into position, then captures automatically. */
export default function Scanner({ onCapture, onCancel, onUpload }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<SVGPathElement>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [hint, setHint] = useState("Position your face in the oval");
  const [percent, setPercent] = useState(0);
  const [hasFace, setHasFace] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const captureNow = useRef(false);
  const onCaptureRef = useRef(onCapture);

  useEffect(() => {
    onCaptureRef.current = onCapture;
  }, [onCapture]);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    const work = document.createElement("canvas");

    const run = async () => {
      let lm: FaceLandmarker;
      try {
        const [s, detector] = await Promise.all([startCamera(1280, 720), loadDetector()]);
        stream = s;
        lm = detector;
        await prepareVideo();
      } catch (err) {
        if (!cancelled) {
          track("camera_unavailable", { reason: err instanceof Error ? err.name : "unknown" });
          setError(cameraErrorMessage(err));
          setPhase("error");
        }
        return;
      }
      if (cancelled) {
        stopStream(stream);
        return;
      }
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      if (cancelled) return;
      setPhase("scanning");

      let progress = 0;
      let last = performance.now();
      let prevNose: { x: number; y: number } | null = null;
      let lastHint = "";
      let lastPct = -1;

      const loop = (now: number) => {
        if (cancelled) return;
        raf = requestAnimationFrame(loop);
        if (video.readyState < 2 || !video.videoWidth) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;

        const w = video.videoWidth;
        const h = video.videoHeight;
        if (work.width !== w || work.height !== h) {
          work.width = w;
          work.height = h;
        }
        work.getContext("2d")!.drawImage(video, 0, 0, w, h);
        const landmarks = detectFrame(lm, work);

        let message = "Position your face in the oval";
        let ok = false;
        if (landmarks) {
          const check = assess(landmarks, w, h, prevNose);
          prevNose = check.nose;
          message = check.message;
          ok = check.ok;
        } else {
          prevNose = null;
        }
        progress = ok ? Math.min(1, progress + dt / HOLD_SECONDS) : Math.max(0, progress - dt * 0.8);
        if (ok && progress < 1) message = "Hold still — scanning";

        drawOverlay(overlayRef.current, landmarks, w, h, ok, progress, now);
        if (ringRef.current) ringRef.current.style.strokeDashoffset = String(RING * (1 - progress));

        if (message !== lastHint) {
          lastHint = message;
          setHint(message);
          setHasFace(!!landmarks);
        }
        const pct = Math.round(progress * 100);
        if (pct !== lastPct) {
          lastPct = pct;
          setPercent(pct);
        }

        if (landmarks && (progress >= 1 || captureNow.current)) {
          cancelled = true;
          cancelAnimationFrame(raf);
          const scan = captureFace(work, w, h, landmarks, true);
          stopStream(stream);
          stream = null;
          onCaptureRef.current(scan);
        }
      };
      raf = requestAnimationFrame(loop);
    };
    run();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopStream(stream);
    };
  }, [attempt]);

  return (
    <div className="scanner">
      <div className="scanner-frame">
        <video ref={videoRef} className="scanner-video mirror" playsInline muted />
        <canvas ref={overlayRef} className="scanner-overlay mirror" />
        <svg className="scanner-guide" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <defs>
            <mask id="oval-hole">
              <rect width="100" height="100" fill="white" />
              <ellipse cx="50" cy="48" rx="21" ry="29" fill="black" />
            </mask>
          </defs>
          <rect width="100" height="100" fill="rgba(20,12,12,0.55)" mask="url(#oval-hole)" />
          <ellipse cx="50" cy="48" rx="21" ry="29" className="guide-oval" />
          <path
            ref={ringRef}
            d="M50 19 A21 29 0 1 1 50 77 A21 29 0 1 1 50 19"
            pathLength={RING}
            className="guide-progress"
            style={{ strokeDasharray: RING, strokeDashoffset: RING }}
          />
        </svg>

        {phase === "loading" && (
          <div className="scanner-state">
            <div className="spinner" />
            <p>Starting camera and face tracker…</p>
          </div>
        )}
        {phase === "error" && (
          <div className="scanner-state">
            <h3>Camera unavailable</h3>
            <p>{error}</p>
            <div className="row gap">
              <button className="btn btn-primary" onClick={onUpload}>
                <IconUpload /> Upload a photo
              </button>
              <button
                className="btn btn-ghost light"
                onClick={() => {
                  setPhase("loading");
                  setAttempt((a) => a + 1);
                }}
              >
                Try again
              </button>
            </div>
          </div>
        )}

        <button className="icon-btn scanner-close" onClick={onCancel} aria-label="Cancel scan">
          <IconClose />
        </button>
      </div>

      {phase === "scanning" && (
        <div className="scanner-hud">
          <div className="scanner-hint" aria-live="polite">
            <span className={`dot ${percent > 0 ? "on" : ""}`} />
            {hint}
            {percent > 0 && percent < 100 && <strong>{percent}%</strong>}
          </div>
          <div className="row gap">
            <button
              className="btn btn-ghost light"
              disabled={!hasFace}
              onClick={() => {
                captureNow.current = true;
              }}
            >
              Capture now
            </button>
            <button className="btn btn-ghost light" onClick={onUpload}>
              <IconUpload /> Upload instead
            </button>
          </div>
          <p className="scanner-tip">Even, front-facing light works best. Pull hair away from your face.</p>
        </div>
      )}
    </div>
  );
}

function assess(lm: NormLandmark[], w: number, h: number, prevNose: { x: number; y: number } | null) {
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < 468; i++) {
    const p = lm[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const faceH = maxY - minY;
  const cx = (minX + maxX) / 2 - 0.5;
  const cy = (minY + maxY) / 2 - 0.48;
  const nose = { x: lm[1].x * w, y: lm[1].y * h };
  const earR = lm[234];
  const earL = lm[454];
  const yaw = (lm[1].x - earR.x) / (earL.x - earR.x || 1) - 0.5;
  const faceWpx = Math.abs(earL.x - earR.x) * w;
  const moved = prevNose ? Math.hypot(nose.x - prevNose.x, nose.y - prevNose.y) / (faceWpx || 1) : 1;

  let message = "";
  if (faceH < 0.3) message = "Move a little closer";
  else if (faceH > 0.85) message = "Move back a little";
  else if (Math.abs(cx) > 0.12 || Math.abs(cy) > 0.14) message = "Center your face in the oval";
  else if (Math.abs(yaw) > 0.1) message = "Look straight at the camera";
  else if (moved > 0.025) message = "Hold still";
  return { ok: message === "", message: message || "Hold still — scanning", nose };
}

function drawOverlay(
  canvas: HTMLCanvasElement | null,
  lm: NormLandmark[] | null,
  w: number,
  h: number,
  ok: boolean,
  progress: number,
  now: number,
) {
  if (!canvas) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  if (!lm) return;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < 468; i++) {
    minY = Math.min(minY, lm[i].y);
    maxY = Math.max(maxY, lm[i].y);
  }
  const sweep = minY + ((now / 1400) % 1) * (maxY - minY);
  const r = Math.max(1.2, w / 700);
  for (let i = 0; i < 468; i++) {
    const p = lm[i];
    const near = Math.max(0, 1 - Math.abs(p.y - sweep) / 0.04);
    const alpha = 0.35 + near * 0.6 + progress * 0.2;
    ctx.fillStyle = ok ? `rgba(255,170,190,${alpha})` : `rgba(255,255,255,${alpha * 0.8})`;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, r * (1 + near * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
}
