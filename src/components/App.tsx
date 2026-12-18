"use client";

import { useCallback, useRef, useState } from "react";
import { captureFace, fileToCanvas, type FaceScan } from "@/lib/face/capture";
import { detectImage, loadDetector } from "@/lib/face/detector";
import Scanner from "./Scanner";
import Studio from "./Studio";
import AccountMenu from "./auth/AccountMenu";
import Link from "next/link";
import Landing from "./home/Landing";
import HomeFooter from "./home/HomeFooter";
import { IconClose, IconLock } from "./icons";
import { track } from "@/lib/analytics/track";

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

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy("Finding your face…");
    setError("");
    try {
      const canvas = await fileToCanvas(file);
      const landmarks = await detectImage(canvas);
      if (!landmarks) throw new Error("noface");
      const result = captureFace(canvas, canvas.width, canvas.height, landmarks, false);
      setScan(result);
      setStage("studio");
    } catch (err) {
      console.error(err);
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
          <span className="brand-sub">Skin · Makeup · Diary</span>
        </button>
        <div className="topbar-right">
          {stage !== "scan" && (
            <nav className="topbar-nav" aria-label="Main">
              <Link className="topbar-link" href="/diary" onClick={() => track("cta_clicked", { cta: "nav_diary" })}>
                Diary
              </Link>
              <Link className="topbar-link" href="/pricing" onClick={() => track("cta_clicked", { cta: "nav_pricing" })}>
                Pricing
              </Link>
            </nav>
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

      {stage === "home" && <Landing onScan={() => setStage("scan")} onUpload={pickFile} warmUp={warmUp} />}

      {stage === "scan" && (
        <main className="scan-stage">
          <Scanner
            onCapture={(s) => {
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
          <Studio key={scan.id} scan={scan} onRescan={() => setStage("scan")} onUpload={pickFile} />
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
