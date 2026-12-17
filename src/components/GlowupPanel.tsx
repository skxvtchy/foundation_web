"use client";

import { useEffect, useRef, useState } from "react";
import type { FaceScan } from "@/lib/face/capture";
import { fileToCanvas } from "@/lib/face/capture";
import { detectImage } from "@/lib/face/detector";
import { TYPES, productSource, type Layers, type Product, type ProductType } from "@/lib/makeup/catalog";
import type { SkinAnalysis } from "@/lib/makeup/color";
import { recommendProducts, recommendationsToLayers, type Recommendation } from "@/lib/makeup/glowup";
import { GLOWUP_STYLES, type GlowupStyle } from "@/lib/glowup-styles";
import Swatch from "./Swatch";
import { IconCheck, IconSparkle, IconUpload } from "./icons";

interface Props {
  scan: FaceScan;
  skin: SkinAnalysis | null;
  products: Product[];
  onApplyAll: (layers: Layers) => void;
  onApplyOne: (type: ProductType, productId: string, intensity: number, style?: string) => void;
  appliedIds: Set<string>;
}

type Status = "idle" | "generating" | "analyzing" | "done" | "error";

/**
 * AI glow-up: generate a made-up version of the user's own face with
 * Higgsfield (or use any "after" photo), then list the real products that
 * recreate it and put them on the user's model.
 */
export default function GlowupPanel({ scan, skin, products, onApplyAll, onApplyOne, appliedIds }: Props) {
  const [style, setStyle] = useState<GlowupStyle>("natural");
  const [consent, setConsent] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [afterUrl, setAfterUrl] = useState("");
  const [source, setSource] = useState<"ai" | "photo">("ai");
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [showBefore, setShowBefore] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [bareUrl] = useState(() => scan.image.toDataURL("image/jpeg", 0.9));

  useEffect(() => {
    let live = true;
    fetch("/api/glowup")
      .then((r) => r.json())
      .then((j) => live && setAvailable(Boolean(j.available)))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => () => {
    if (afterUrl.startsWith("blob:")) URL.revokeObjectURL(afterUrl);
  }, [afterUrl]);

  const analyze = async (canvas: HTMLCanvasElement, url: string, from: "ai" | "photo") => {
    setStatus("analyzing");
    const landmarks = await detectImage(canvas);
    if (!landmarks) {
      throw new Error(
        from === "ai"
          ? "We couldn't find the face in the glow-up. Please try again."
          : "We couldn't find a face in that photo. Try a clear, front-facing one.",
      );
    }
    const found = recommendProducts({ image: scan.image, landmarks: scan.landmarks }, { image: canvas, landmarks }, products, skin);
    setAfterUrl(url);
    setSource(from);
    setRecs(found);
    setStatus("done");
  };

  const generate = async () => {
    setError("");
    setStatus("generating");
    try {
      const blob = await new Promise<Blob | null>((res) => scan.image.toBlob(res, "image/jpeg", 0.92));
      if (!blob) throw new Error("Your scan couldn't be prepared.");
      const form = new FormData();
      form.append("photo", blob, "face.jpg");
      form.append("style", style);
      const res = await fetch("/api/glowup", { method: "POST", body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "The glow-up couldn't be created.");
      }
      const out = await res.blob();
      const url = URL.createObjectURL(out);
      const bitmap = await createImageBitmap(out);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      await analyze(canvas, url, "ai");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("error");
    }
  };

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const canvas = await fileToCanvas(file, 1600);
      await analyze(canvas, URL.createObjectURL(file), "photo");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That photo couldn't be read.");
      setStatus("error");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const busy = status === "generating" || status === "analyzing";
  const allApplied = recs.length > 0 && recs.every((r) => appliedIds.has(r.product.id));

  return (
    <div className="glowup">
      <p className="panel-intro">
        See your glow-up, then get the real products that take you there — and try them on your own face.
      </p>

      <section className="glowup-card">
        <h3 className="panel-subhead flush">
          <IconSparkle width={15} height={15} /> AI glow-up
          <span className="pill-tag">Higgsfield AI</span>
        </h3>
        <div className="chips" role="radiogroup" aria-label="Glow-up style">
          {(Object.keys(GLOWUP_STYLES) as GlowupStyle[]).map((s) => (
            <button
              key={s}
              role="radio"
              aria-checked={style === s}
              className={`chip ${style === s ? "on" : ""}`}
              onClick={() => setStyle(s)}
              title={GLOWUP_STYLES[s].blurb}
            >
              {GLOWUP_STYLES[s].label}
            </button>
          ))}
        </div>
        <p className="muted small">{GLOWUP_STYLES[style].blurb} Makeup only — your features stay yours.</p>
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Send my scan photo to Higgsfield AI to create my glow-up. It&rsquo;s used only for this and isn&rsquo;t
            stored by Foundation. Everything else stays on this device.
          </span>
        </label>
        <button className="btn btn-primary full" disabled={!consent || busy || available === false} onClick={generate}>
          <IconSparkle /> {status === "generating" ? "Creating your glow-up…" : "Create my glow-up"}
        </button>
        {available === false && (
          <p className="muted small">AI glow-up isn&rsquo;t switched on for this site yet. You can still use a photo below.</p>
        )}
      </section>

      <section className="glowup-card">
        <h3 className="panel-subhead flush">Or use a photo</h3>
        <p className="muted small">
          A glow-up you already made, a photo of you with makeup on, or a look you love — we&rsquo;ll find the
          products.
        </p>
        <button className="btn btn-ghost full" disabled={busy} onClick={() => fileRef.current?.click()}>
          <IconUpload /> Choose a photo
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => fromPhoto(e.target.files?.[0])} data-testid="glowup-input" />
      </section>

      {status === "analyzing" && <p className="muted small center">Finding your products…</p>}
      {error && (
        <p className="glowup-error" role="alert">
          {error}
        </p>
      )}

      {status === "done" && (
        <section className="glowup-result">
          <div
            className="glowup-compare"
            onPointerDown={() => setShowBefore(true)}
            onPointerUp={() => setShowBefore(false)}
            onPointerLeave={() => setShowBefore(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob/data URLs */}
            <img src={showBefore ? bareUrl : afterUrl} alt={showBefore ? "Your bare face" : "Your glow-up"} />
            <span className="stage-pill top">{showBefore ? "Before" : source === "ai" ? "Your glow-up" : "Your photo"}</span>
            <span className="glowup-hint">Press and hold to compare</span>
          </div>

          <h3 className="panel-subhead">Products to get there</h3>
          {recs.length === 0 ? (
            <p className="empty">We couldn&rsquo;t see a clear makeup difference in that photo. Try one with more visible makeup.</p>
          ) : (
            <>
              <ol className="rec-list">
                {recs.map((r) => (
                  <li key={r.type}>
                    <Swatch color={r.product.shade} finish={r.product.finish} label={r.product.name} size="sm" />
                    <div className="rec-body">
                      <span className="rec-type">{TYPES[r.type].label}</span>
                      <strong>
                        {r.product.brand} {r.product.name}
                      </strong>
                      <span className="rec-line">{productSource(r.product)}</span>
                      <span className="rec-why">{r.why}</span>
                    </div>
                    <button
                      className={`btn sm ${appliedIds.has(r.product.id) ? "btn-ghost" : "btn-primary"}`}
                      onClick={() => onApplyOne(r.type, r.product.id, r.intensity, r.style)}
                    >
                      {appliedIds.has(r.product.id) ? <IconCheck /> : "Try"}
                    </button>
                  </li>
                ))}
              </ol>
              <button className="btn btn-primary full" onClick={() => onApplyAll(recommendationsToLayers(recs))}>
                {allApplied ? (
                  <>
                    <IconCheck /> On your face now
                  </>
                ) : (
                  "Put the whole look on my face"
                )}
              </button>
              <p className="muted small">
                Shades are matched from the photo and are close approximations of each product. Swatch in store to be
                sure.
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
