"use client";

import { useCallback, useRef, useState } from "react";
import { captureFace, fileToCanvas, type FaceScan } from "@/lib/face/capture";
import { track } from "@/lib/analytics/track";
import { detectImage, loadDetector } from "@/lib/face/detector";
import Scanner from "./Scanner";
import Studio from "./Studio";
import AccountMenu from "./auth/AccountMenu";
import Link from "next/link";
import Landing from "./home/Landing";
import HomeFooter from "./home/HomeFooter";
import { IconClose, IconLock } from "./icons";

type Stage = "home" | "scan" | "studio";

export default function App() {
  const [stage, setStage] = useState<Stage>("home");
  const [scan, setScan] = useState<FaceScan | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const warmUp = useCallback(() => {
    loadDetector().catch(() => undefined);
  }, []);

  const pickFile = useCallback(() => {
    setError("");
    fileRef.current?.click();
  }, []);

  const startScan = (from: "home" | "studio") => {
    track("scan_started", { from });
    setStage("scan");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy("Finding your face…");
    setError("");
    try {
      const canvas = await fileToCanvas(file);
      const landmarks = await detectImage(canvas);
      if (!landmarks) throw new Error("noface");
      const result = captureFace(canvas, canvas.width, canvas.height, landmarks, false);
      track("face_captured", { source: "photo" });
      setScan(result);
      setStage("studio");
    } catch (err) {
      console.error(err);
      track("face_capture_failed", { reason: err instanceof Error && err.message === "noface" ? "no_face" : "error" });
      setError(
        err instanceof Error && err.message === "noface"
          ? "We couldn't find a face in that photo. Try a clear, well-lit, front-facing picture."
          : "That photo couldn't be read, or the face tracker failed to load. Please try again.",
      );
      if (stage === "scan") setStage("home");
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className={`app stage-${stage}`}>
      <header className="topbar">
        <button className="brand" onClick={() => setStage(scan ? "studio" : "home")} aria-label="Baddies home">
          <span className="brand-mark" aria-hidden>
            B
          </span>
          <span className="brand-name">Baddies</span>
          <span className="brand-sub">Skin · Glow · Makeup</span>
        </button>
        <div className="topbar-right">
          {stage === "home" && (
            <Link className="topbar-link" href="/pricing">
              Pricing
            </Link>
          )}
          <span className="privacy-pill">
            <IconLock width={14} height={14} /> Your face stays on your device
          </span>
          <AccountMenu />
        </div>
      </header>

      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button className="icon-btn sm" onClick={() => setError("")} aria-label="Dismiss">
            <IconClose />
          </button>
        </div>
      )}

      {stage === "home" && <Landing onScan={() => startScan("home")} onUpload={pickFile} warmUp={warmUp} />}

      {stage === "scan" && (
        <main className="scan-stage">
          <Scanner
            onCapture={(s) => {
              track("face_captured", { source: "camera" });
              setScan(s);
              setStage("studio");
            }}
            onCancel={() => setStage(scan ? "studio" : "home")}
            onUpload={pickFile}
          />
        </main>
      )}

      {stage === "studio" && scan && (
        <main className="studio-stage">
          <Studio key={scan.id} scan={scan} onRescan={() => startScan("studio")} onUpload={pickFile} />
        </main>
      )}

      {stage === "home" && <HomeFooter />}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
        data-testid="photo-input"
      />

      {busy && (
        <div className="busy" role="status">
          <div className="spinner" />
          <p>{busy}</p>
        </div>
      )}
    </div>
  );
}
