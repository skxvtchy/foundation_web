"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { captureFace, fileToCanvas, type FaceScan } from "@/lib/face/capture";
import { detectImage, loadDetector } from "@/lib/face/detector";
import Scanner from "./Scanner";
import Studio from "./Studio";
import AccountMenu from "./auth/AccountMenu";
import { IconClose, IconCube, IconLock, IconScan, IconSparkle, IconUpload } from "./icons";

const HeroFace = dynamic(() => import("./HeroFace"), { ssr: false });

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
          <span className="brand-sub">AI glow-up studio</span>
        </button>
        <div className="topbar-right">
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

      {stage === "home" && (
        <main className="home">
          <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">
                <IconSparkle width={14} height={14} /> Scan · Glow up · Shop the look
              </span>
              <h1>
                Your glow-up,
                <br />
                <em>on your own face.</em>
              </h1>
              <p className="lede">
                Scan your face and see yourself in full-glam, clean-girl, smoky or red-lip looks — with
                new hairstyles too. Then get the real products that recreate each look, matched to your
                skin, and try them on your own 3D face model.
              </p>
              <div className="cta-row">
                <button
                  className="btn btn-primary lg"
                  onClick={() => setStage("scan")}
                  onPointerEnter={warmUp}
                  onFocus={warmUp}
                >
                  <IconScan /> Scan my face
                </button>
                <button className="btn btn-ghost lg" onClick={pickFile} onPointerEnter={warmUp}>
                  <IconUpload /> Upload a photo
                </button>
              </div>
              <p className="privacy">
                <IconLock width={15} height={15} /> Everything runs in your browser. Your face is never
                uploaded.
              </p>
            </div>
            <div className="hero-visual">
              <HeroFace />
              <div className="float-card fc-1">
                <span className="fc-swatch" style={{ background: "#d1a074" }} />
                <div>
                  <strong>Fenty Beauty 240</strong>
                  <span>Your foundation match</span>
                </div>
              </div>
              <div className="float-card fc-2">
                <span className="fc-swatch" style={{ background: "#a5161f" }} />
                <div>
                  <strong>MAC Ruby Woo</strong>
                  <span>Retro matte lipstick</span>
                </div>
              </div>
              <div className="float-card fc-3">
                <IconCube width={16} height={16} />
                <div>
                  <strong>468-point face mesh</strong>
                  <span>Built from your scan</span>
                </div>
              </div>
            </div>
          </section>

          <section className="steps" aria-label="How it works">
            {[
              {
                n: "01",
                title: "Scan",
                body: "Look into your camera for two seconds. We track 478 points across your face — or start from a selfie.",
              },
              {
                n: "02",
                title: "Model",
                body: "Your scan becomes a smooth 3D model you can rotate, zoom and light, with your true skin tone.",
              },
              {
                n: "03",
                title: "Makeup",
                body: "Try 150+ real shades from brands like Fenty, MAC, NARS and Maybelline. It blends into your skin like the real thing.",
              },
            ].map((s) => (
              <article key={s.n} className="step">
                <span className="step-n">{s.n}</span>
                <h2>{s.title}</h2>
                <p>{s.body}</p>
              </article>
            ))}
          </section>
        </main>
      )}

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

      {stage === "home" && (
        <footer className="footer">
          <span>Baddies — your AI glow-up studio.</span>
          <span>Face tracking by MediaPipe · 3D by three.js · Built with Next.js</span>
        </footer>
      )}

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
