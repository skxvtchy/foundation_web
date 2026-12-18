"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { FaceScan } from "@/lib/face/capture";
import { fileToCanvas } from "@/lib/face/capture";
import { detectImage } from "@/lib/face/detector";
import { TYPES, productSource, type Layers, type Product, type ProductType } from "@/lib/makeup/catalog";
import type { SkinAnalysis } from "@/lib/makeup/color";
import {
  ensureFocusProducts,
  howToApply,
  recommendProducts,
  recommendationsToLayers,
  type Recommendation,
} from "@/lib/makeup/glowup";
import {
  FOCUS_AREAS,
  GLOWUP_STYLES,
  HAIR_STYLES,
  MAX_GLOWUPS_AT_ONCE,
  isFocusArea,
  type FocusArea,
  type GlowupStyle,
  type HairStyle,
} from "@/lib/glowup-styles";
import { useAuth } from "./auth/AuthProvider";
import Swatch from "./Swatch";
import ProductShop from "./home/ProductShop";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";
import { IconCheck, IconSparkle, IconUpload } from "./icons";
import UpgradeCard from "./billing/UpgradeCard";
import { fetchQuota, startCheckout, type Quota } from "@/lib/billing/client";
import { PLUS_GLOWUPS_PER_MONTH, PLUS_PRICE_LABEL } from "@/lib/plans";

interface Props {
  scan: FaceScan;
  skin: SkinAnalysis | null;
  products: Product[];
  onApplyAll: (layers: Layers) => void;
  onApplyOne: (type: ProductType, productId: string, intensity: number, style?: string) => void;
  appliedIds: Set<string>;
  /** Told whenever the recommended products change (null = none yet). */
  onRecs?: (recs: Recommendation[] | null) => void;
  /** Learn the recommended look step by step in the tutorial. */
  onStartTutorial?: (recs: Recommendation[]) => void;
}

interface Shot {
  key: string;
  label: string;
  /** "ai" glow-ups carry the look and hair they were made with. */
  source: "ai" | "photo";
  status: "working" | "ready" | "error";
  url?: string;
  canvas?: HTMLCanvasElement;
  error?: string;
}

const looks = Object.keys(GLOWUP_STYLES) as GlowupStyle[];
const hairs = Object.keys(HAIR_STYLES) as HairStyle[];
const areasAll = Object.keys(FOCUS_AREAS) as FocusArea[];

/**
 * AI glow-up: Higgsfield puts makeup looks (and optionally a new hairstyle)
 * on the user's own face, then each result turns into the real products
 * that recreate it, which can go straight onto the user's model.
 */
export default function GlowupPanel({ scan, skin, products, onApplyAll, onApplyOne, appliedIds, onRecs, onStartTutorial }: Props) {
  const auth = useAuth();
  const [picked, setPicked] = useState<GlowupStyle[]>(["baddie"]);
  const [hair, setHair] = useState<HairStyle>("keep");
  const [areas, setAreas] = useState<FocusArea[] | null>(null);
  const [consent, setConsent] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [showBefore, setShowBefore] = useState(false);
  /** Set when the server says the free glow-ups are used up. */
  const [upgrade, setUpgrade] = useState("");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [bareUrl] = useState(() => scan.image.toDataURL("image/jpeg", 0.9));
  const urls = useRef<string[]>([]);
  const onRecsRef = useRef(onRecs);
  useEffect(() => {
    onRecsRef.current = onRecs;
  });
  // Lift results up so the Tutorial tab can teach them, even after this panel closes.
  useEffect(() => {
    if (recs) onRecsRef.current?.(recs);
  }, [recs]);

  useEffect(() => {
    if (!auth.session) return;
    let live = true;
    fetchQuota(auth.session)
      .then((q) => live && setQuota(q))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [auth.session]);

  // Focus areas start from what the user told us during onboarding.
  const focus = areas ?? auth.profile.focusAreas.filter(isFocusArea);

  useEffect(() => {
    let live = true;
    fetch("/api/glowup")
      .then((r) => r.json())
      .then((j) => live && setAvailable(Boolean(j.available)))
      .catch(() => live && setAvailable(false));
    const created = urls.current;
    return () => {
      live = false;
      for (const u of created) URL.revokeObjectURL(u);
    };
  }, []);

  const keepUrl = (blob: Blob) => {
    const u = URL.createObjectURL(blob);
    urls.current.push(u);
    return u;
  };

  const toggle = <T,>(list: T[], v: T, max = Infinity) =>
    list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v];

  const analyze = async (shot: Shot) => {
    if (!shot.canvas) return;
    setSelected(shot.key);
    setRecs(null);
    setError("");
    setAnalyzing(true);
    try {
      const landmarks = await detectImage(shot.canvas);
      if (!landmarks) throw new Error("We couldn't find a face in that image. Try another.");
      let found = recommendProducts(
        { image: scan.image, landmarks: scan.landmarks },
        { image: shot.canvas, landmarks },
        products,
        skin,
      );
      found = ensureFocusProducts(found, focus.map((a) => FOCUS_AREAS[a]), products, skin);
      setRecs(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAnalyzing(false);
    }
  };

  const generateOne = async (style: GlowupStyle, photo: Blob, key: string) => {
    const form = new FormData();
    form.append("photo", photo, "face.jpg");
    form.append("style", style);
    form.append("hair", hair);
    for (const a of focus) form.append("area", a);
    const headers: Record<string, string> = {};
    if (auth.session) headers.Authorization = `Bearer ${auth.session.access_token}`;
    try {
      const res = await fetch("/api/glowup", { method: "POST", body: form, headers });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        if (res.status === 402 && j.code === "upgrade") {
          setUpgrade(j.error ?? "Upgrade to Baddies+ for more glow-ups.");
          if (j.quota) setQuota(j.quota);
        }
        throw new Error(j.error ?? "The glow-up couldn't be created.");
      }
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      const url = keepUrl(blob);
      setShots((all) => all.map((s) => (s.key === key ? { ...s, status: "ready", url, canvas } : s)));
      const done: Shot = { key, label: GLOWUP_STYLES[style].label, source: "ai", status: "ready", url, canvas };
      return done;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setShots((all) => all.map((s) => (s.key === key ? { ...s, status: "error", error: msg } : s)));
    }
  };

  const generate = async () => {
    setError("");
    const photo = await new Promise<Blob | null>((res) => scan.image.toBlob(res, "image/jpeg", 0.92));
    if (!photo) return setError("Your scan couldn't be prepared.");
    const stamp = Date.now().toString(36);
    const hairLabel = hair === "keep" ? "" : ` · ${HAIR_STYLES[hair].label}`;
    const batch: Shot[] = picked.map((style) => ({
      key: `${style}-${hair}-${stamp}`,
      label: `${GLOWUP_STYLES[style].label}${hairLabel}`,
      source: "ai",
      status: "working",
    }));
    setShots((all) => [...batch, ...all]);
    const results = await Promise.all(picked.map((style, i) => generateOne(style, photo, batch[i].key)));
    fetchQuota(auth.session).then(setQuota).catch(() => undefined);
    const first = results.find(Boolean);
    if (first && !recs) analyze(first);
  };

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const canvas = await fileToCanvas(file, 1600);
      const shot: Shot = {
        key: `photo-${Date.now().toString(36)}`,
        label: "Your photo",
        source: "photo",
        status: "ready",
        url: keepUrl(file),
        canvas,
      };
      setShots((all) => [shot, ...all]);
      await analyze(shot);
    } catch {
      setError("That photo couldn't be read.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const working = shots.some((s) => s.status === "working");
  const needsSignIn = auth.configured && !auth.loading && !auth.user;
  const current = shots.find((s) => s.key === selected);
  const allApplied = !!recs?.length && recs.every((r) => appliedIds.has(r.product.id));

  return (
    <div className="glowup">
      <p className="panel-intro">
        Pick your looks and the AI puts them on <em>your</em> face. Then get the real products that take you there.
      </p>

      <section className="glowup-card">
        <h3 className="panel-subhead flush">
          <IconSparkle width={15} height={15} /> Makeup looks
          <span className="pill-tag">Higgsfield AI</span>
        </h3>
        <p className="muted small">Choose up to {MAX_GLOWUPS_AT_ONCE}. You&rsquo;ll get one image of you in each.</p>
        <div className="chips" role="group" aria-label="Makeup looks">
          {looks.map((s) => (
            <button
              key={s}
              aria-pressed={picked.includes(s)}
              className={`chip ${picked.includes(s) ? "on" : ""}`}
              onClick={() => setPicked((p) => toggle(p, s, MAX_GLOWUPS_AT_ONCE))}
              title={GLOWUP_STYLES[s].blurb}
            >
              {GLOWUP_STYLES[s].label}
            </button>
          ))}
        </div>
        {picked.length === 1 && <p className="muted small">{GLOWUP_STYLES[picked[0]].blurb}</p>}

        <h4 className="mini-head">Hairstyle</h4>
        <div className="chips" role="radiogroup" aria-label="Hairstyle">
          {hairs.map((h) => (
            <button
              key={h}
              role="radio"
              aria-checked={hair === h}
              className={`chip ${hair === h ? "on" : ""}`}
              onClick={() => setHair(h)}
            >
              {HAIR_STYLES[h].label}
            </button>
          ))}
        </div>

        <h4 className="mini-head">Areas to focus on</h4>
        <div className="chips" role="group" aria-label="Areas to focus on">
          {areasAll.map((a) => (
            <button
              key={a}
              aria-pressed={focus.includes(a)}
              className={`chip ${focus.includes(a) ? "on" : ""}`}
              onClick={() => setAreas(toggle(focus, a))}
            >
              {FOCUS_AREAS[a].label}
            </button>
          ))}
        </div>
        <p className="muted small">Makeup and hair only. Your face shape, features and skin tone stay yours.</p>

        {needsSignIn ? (
          <Link className="btn btn-primary full" href="/login?next=/">
            Sign in to create glow-ups
          </Link>
        ) : (
          <>
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                Send my scan photo to Higgsfield AI to create my glow-ups. It&rsquo;s deleted from Higgsfield as soon
                as the images are made. Everything else stays on this device.
              </span>
            </label>
            {quota && !quota.plus && quota.remaining <= 0 ? (
              <>
                <button
                  className="btn btn-primary full"
                  disabled={upgrading}
                  onClick={async () => {
                    setUpgrading(true);
                    try {
                      await startCheckout(auth.session);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Checkout couldn't start. Please try again.");
                      setUpgrading(false);
                    }
                  }}
                >
                  <IconSparkle /> {upgrading ? "Opening checkout…" : `Subscribe to continue · ${PLUS_PRICE_LABEL}`}
                </button>
                <p className="muted small">
                  You&rsquo;ve used your free glow-ups. Baddies+ gives you up to {PLUS_GLOWUPS_PER_MONTH} a month and skin progress tracking.
                  Cancel any time.
                </p>
              </>
            ) : (
              <button
                className="btn btn-primary full"
                disabled={!consent || working || !picked.length || available === false}
                onClick={generate}
              >
                <IconSparkle />{" "}
                {working
                  ? "Creating your glow-ups…"
                  : `Create ${picked.length > 1 ? `${picked.length} glow-ups` : "my glow-up"}`}
              </button>
            )}
            {quota && (
              <p className="muted small">
                {quota.remaining} of {quota.limit} glow-ups left{quota.period === "month" ? " this month" : ""}.
                {!quota.plus && (
                  <>
                    {" "}
                    <Link href="/pricing">Get more with Baddies+</Link>
                  </>
                )}
              </p>
            )}
            {available === false && (
              <p className="muted small">AI glow-up isn&rsquo;t switched on for this site yet. You can still use a photo below.</p>
            )}
          </>
        )}
      </section>

      <section className="glowup-card">
        <h3 className="panel-subhead flush">Or use a photo</h3>
        <p className="muted small">
          A glow-up you already made, a photo of you with makeup on, or a look you love — we&rsquo;ll find the
          products.
        </p>
        <button className="btn btn-ghost full" disabled={analyzing} onClick={() => fileRef.current?.click()}>
          <IconUpload /> Choose a photo
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => fromPhoto(e.target.files?.[0])} data-testid="glowup-input" />
      </section>

      {shots.length > 0 && (
        <section className="glowup-result">
          <h3 className="panel-subhead">Your glow-ups</h3>
          <div className="shot-grid">
            {shots.map((s) => (
              <button
                key={s.key}
                className={`shot ${s.key === selected ? "on" : ""} ${s.status}`}
                disabled={s.status !== "ready"}
                onClick={() => analyze(s)}
                title={s.error ?? s.label}
              >
                {s.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local blob URLs
                  <img src={s.url} alt={s.label} />
                ) : (
                  <span className="shot-state">{s.status === "working" ? <span className="spinner sm" /> : "Couldn’t create"}</span>
                )}
                <span className="shot-label">{s.label}</span>
              </button>
            ))}
          </div>
          {upgrade && <UpgradeCard title="You've used your free glow-ups" body={upgrade} source="glowup_quota" />}
          {shots.filter((s) => s.status === "error").map((s) => (
            <p key={s.key} className="glowup-error" role="alert">
              {s.label}: {s.error}
            </p>
          ))}
        </section>
      )}

      {error && (
        <p className="glowup-error" role="alert">
          {error}
        </p>
      )}
      {analyzing && <p className="muted small center">Finding your products…</p>}

      {current?.url && recs && (
        <section className="glowup-result">
          <div
            className="glowup-compare"
            onPointerDown={() => setShowBefore(true)}
            onPointerUp={() => setShowBefore(false)}
            onPointerLeave={() => setShowBefore(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob/data URLs */}
            <img src={showBefore ? bareUrl : current.url} alt={showBefore ? "Your bare face" : current.label} />
            <span className="stage-pill top">{showBefore ? "Before" : current.label}</span>
            <span className="glowup-hint">Press and hold to compare</span>
          </div>

          <h3 className="panel-subhead">Your makeup steps</h3>
          {recs.length === 0 ? (
            <p className="empty">We couldn&rsquo;t see a clear makeup difference in that image. Try another.</p>
          ) : (
            <>
              <p className="muted small">Follow these steps in order to recreate this look.</p>
              {onStartTutorial && (
                <button className="btn btn-primary full" onClick={() => onStartTutorial(recs)} data-testid="glowup-tutorial">
                  <IconSparkle /> Learn this look step by step
                </button>
              )}
              <ol className="rec-list steps">
                {recs.map((r, i) => (
                  <li key={r.type}>
                    <span className="step-num" aria-hidden>
                      {i + 1}
                    </span>
                    <div className="rec-body">
                      <span className="rec-type">
                        Step {i + 1} · {TYPES[r.type].label}
                      </span>
                      <div className="rec-product">
                        <Swatch color={r.product.shade} finish={r.product.finish} label={r.product.name} size="sm" />
                        <div>
                          <strong>
                            {r.product.brand} {r.product.name}
                          </strong>
                          <span className="rec-line">{productSource(r.product)}</span>
                        </div>
                      </div>
                      <p className="rec-how">{howToApply(r.type, r.style)}</p>
                      <span className="rec-why">{r.why}</span>
                      <div className="rec-actions">
                        <ProductShop product={r.product} />
                        <button
                          className="btn btn-ghost sm"
                          onClick={() => onApplyOne(r.type, r.product.id, r.intensity, r.style)}
                          aria-label={`Try ${r.product.brand} ${r.product.name} on my photo`}
                        >
                          {appliedIds.has(r.product.id) ? (
                            <>
                              <IconCheck /> On my photo
                            </>
                          ) : (
                            "Try on my photo"
                          )}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
              <button className="btn btn-primary full" onClick={() => onApplyAll(recommendationsToLayers(recs))}>
                {allApplied ? (
                  <>
                    <IconCheck /> On your photo now
                  </>
                ) : (
                  "Put the whole look on my photo"
                )}
              </button>
              <p className="muted small">
                Shades are matched from the image and are close approximations of each product. Swatch in store to be
                sure. Hairstyles are for inspiration — there&rsquo;s no product match for hair.
              </p>
              <p className="disclosure">{AMAZON_DISCLOSURE}</p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
