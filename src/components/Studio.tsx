"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { FaceScan } from "@/lib/face/capture";
import {
  CATEGORIES,
  DEFAULT_PRODUCTS,
  EMPTY_LOOK,
  LAYER_ORDER,
  TYPES,
  type AppliedProduct,
  type Category,
  type Layers,
  type Look,
  type LookPreset,
  type Product,
  type ProductType,
  type Stroke,
  productLabel,
} from "@/lib/makeup/catalog";
import { analyzeSkin, closestTo, hexToRgb, rgbToLab } from "@/lib/makeup/color";
import { MakeupRenderer } from "@/lib/makeup/render";
import { loadKit, loadLooks, saveKit, saveLooks, type SavedLook } from "@/lib/storage";
import { recommendationsToLayers, type Recommendation } from "@/lib/makeup/glowup";
import { buildTutorial } from "@/lib/makeup/tutorial";
import { track } from "@/lib/analytics/track";
import TutorialStage from "./tutorial/TutorialStage";
import { TutorialPicker, TutorialPlayer, type TutorialRun } from "./tutorial/TutorialPanel";
import type { PaintHandlers } from "./paint";
import PhotoView from "./PhotoView";
import LiveView from "./LiveView";
import ProductPanel from "./ProductPanel";
import LooksPanel from "./LooksPanel";
import KitPanel from "./KitPanel";
import ShadeMatch from "./ShadeMatch";
import GlowupPanel from "./GlowupPanel";
import SkinPanel from "./skin/SkinPanel";
import Link from "next/link";
import { useAuth } from "./auth/AuthProvider";
import { LOOK_PRESETS } from "@/lib/makeup/catalog";
import BrushPanel, { BRUSH_PRESETS, type BrushSettings } from "./BrushPanel";
import {
  IconBrush,
  IconCamera,
  IconClose,
  IconCompare,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconImage,
  IconRedo,
  IconScan,
  IconUndo,
  IconUpload,
} from "./icons";

type View = "photo" | "live";
type Tab = Category | "skin" | "tutorial" | "glowup" | "looks" | "kit";

interface History {
  past: Look[];
  present: Look;
  future: Look[];
  key?: string;
  at: number;
}

type HistoryAction =
  | { type: "set"; look: Look; key?: string; at: number }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" };

/** Rapid changes with the same key (e.g. dragging a slider) collapse into one undo step. */
function historyReducer(h: History, action: HistoryAction): History {
  switch (action.type) {
    case "set": {
      const coalesce = action.key && action.key === h.key && action.at - h.at < 900;
      return {
        past: coalesce ? h.past : [...h.past, h.present].slice(-60),
        present: action.look,
        future: [],
        key: action.key,
        at: action.at,
      };
    }
    case "undo":
      if (!h.past.length) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], at: 0 };
    case "redo":
      if (!h.future.length) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), at: 0 };
    case "reset":
      return { past: [], present: EMPTY_LOOK, future: [], at: 0 };
  }
}

interface Props {
  scan: FaceScan;
  onRescan: () => void;
  onUpload: () => void;
}

export default function Studio({ scan, onRescan, onUpload }: Props) {
  const auth = useAuth();
  const [renderer] = useState(() => {
    const r = new MakeupRenderer();
    r.setBase(scan.image, scan.image.width, scan.image.height, scan.landmarks);
    return r;
  });
  const [kit, setKit] = useState<Product[]>(() => loadKit());
  const [saved, setSaved] = useState<SavedLook[]>(() => loadLooks());
  const [hist, dispatch] = useReducer(historyReducer, { past: [], present: EMPTY_LOOK, future: [], at: 0 });
  const look = hist.present;
  const [view, setView] = useState<View>("photo");
  const [tab, setTab] = useState<Tab>("skin");
  const [focusType, setFocusType] = useState<ProductType | null>(null);
  const [compare, setCompare] = useState(false);
  const [toast, setToast] = useState("");
  const liveCanvas = useRef<HTMLCanvasElement | null>(null);
  /** The look being taught, its layers, and the current step (steps.length = finish card). */
  const [tutorial, setTutorial] = useState<(TutorialRun & { layers: Layers }) | null>(null);
  const [tutorialStep, setTutorialStep] = useState(0);
  /** Latest AI glow-up recommendations, so the tutorial can teach them. */
  const [glowupRecs, setGlowupRecs] = useState<Recommendation[] | null>(null);

  const products = useMemo(() => [...DEFAULT_PRODUCTS, ...kit], [kit]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const skin = useMemo(
    () =>
      analyzeSkin(
        scan.image,
        scan.landmarks,
        DEFAULT_PRODUCTS.filter((p) => p.type === "foundation"),
      ),
    [scan],
  );
  const tutorialSteps = useMemo(
    () => (tutorial ? buildTutorial(tutorial.layers, productMap) : []),
    [tutorial, productMap],
  );
  const tutorialOn = tab === "tutorial" && !!tutorial;
  const tutorialIdx = Math.min(tutorialStep, tutorialSteps.length);
  /** While a tutorial runs, the photo shows only the makeup up to the current step. */
  const tutorialLayers: Layers | null = !tutorialOn
    ? null
    : tutorialIdx < tutorialSteps.length
      ? tutorialSteps[tutorialIdx].cumulativeLayers
      : tutorial!.layers;
  const tutorialBefore: Layers =
    tutorialOn && tutorialIdx > 0
      ? tutorialIdx < tutorialSteps.length
        ? tutorialSteps[tutorialIdx - 1].cumulativeLayers
        : {}
      : {};

  const matchedIds = useMemo(() => new Set(skin?.matches.slice(0, 1).map((p) => p.id) ?? []), [skin]);

  const [brush, setBrush] = useState<BrushSettings>(() => ({
    active: false,
    type: "blush",
    productId: DEFAULT_PRODUCTS.find((p) => p.type === "blush")!.id,
    erase: false,
    ...BRUSH_PRESETS.blush!,
  }));

  // ---- Rendering (coalesced to one render per animation frame) ----------
  const pending = useRef({ base: true, layers: true, strokes: true });
  const latest = useRef({ look, productMap, tutorialLayers });
  const frame = useRef(0);
  useEffect(() => {
    latest.current = { look, productMap, tutorialLayers };
  });

  const flush = useCallback(() => {
    frame.current = 0;
    const p = pending.current;
    const { look, productMap, tutorialLayers } = latest.current;
    if (p.base) renderer.setBase(scan.image, scan.image.width, scan.image.height, scan.landmarks);
    // A running tutorial overrides the look (without touching undo history).
    if (p.base || p.layers) renderer.renderLayers(tutorialLayers ?? look.layers, productMap);
    renderer.renderStrokes(tutorialLayers ? [] : look.strokes);
    pending.current = { base: false, layers: false, strokes: false };
  }, [renderer, scan]);

  const schedule = useCallback(
    (what: Partial<typeof pending.current>) => {
      Object.assign(pending.current, what);
      if (!frame.current) frame.current = requestAnimationFrame(flush);
    },
    [flush],
  );

  useEffect(() => {
    schedule({ base: true });
  }, [scan, schedule]);
  useEffect(() => {
    schedule({ layers: true });
  }, [look.layers, productMap, tutorialLayers, schedule]);
  useEffect(() => {
    schedule({ strokes: true });
  }, [look.strokes, schedule]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      // A remount (e.g. React strict mode) must redo everything.
      pending.current = { base: true, layers: true, strokes: true };
    },
    [],
  );

  // ---- Look editing ------------------------------------------------------
  const setLayers = useCallback(
    (layers: Layers, key?: string) =>
      dispatch({ type: "set", look: { ...latest.current.look, layers }, key, at: performance.now() }),
    [],
  );

  const applyProduct = useCallback(
    (type: ProductType, productId: string) => {
      const prev = latest.current.look.layers[type];
      const info = TYPES[type];
      setLayers({
        ...latest.current.look.layers,
        [type]: {
          productId,
          intensity: prev?.intensity ?? info.defaultIntensity,
          visible: true,
          style: prev?.style ?? info.styles?.[0].id,
        },
      });
    },
    [setLayers],
  );

  const updateLayer = useCallback(
    (type: ProductType, patch: Partial<AppliedProduct>) => {
      const layers = latest.current.look.layers;
      const cur = layers[type];
      if (!cur) return;
      setLayers({ ...layers, [type]: { ...cur, ...patch } }, `${type}:${Object.keys(patch).join(",")}`);
    },
    [setLayers],
  );

  const removeLayer = useCallback(
    (type: ProductType) => {
      const next = { ...latest.current.look.layers };
      delete next[type];
      setLayers(next);
    },
    [setLayers],
  );

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? "" : t)), 2200);
  }, []);

  const resolvePreset = useCallback(
    (preset: LookPreset): Layers => {
      const layers: Layers = {};
      const foundation = skin?.matches[0] ?? products.find((p) => p.type === "foundation")!;
      for (const [t, item] of Object.entries(preset.items)) {
        const type = t as ProductType;
        const ofType = products.filter((p) => p.type === type && !p.custom);
        let product: Product | undefined;
        if (item!.id === "match") {
          if (type === "foundation") product = foundation;
          else if (type === "brows") {
            // The brow pencil closest to the user's own brows, a touch lighter
            // than the darkest hairs so it fills in rather than draws on.
            product = skin?.brow
              ? closestTo({ ...skin.brow, L: skin.brow.L + 4 }, ofType)
              : ofType.find((p) => p.name === "Soft Brown");
          } else {
            // A concealer a touch lighter than the matched foundation.
            const target = rgbToLab(hexToRgb(foundation.shade));
            product = closestTo({ ...target, L: target.L + 4 }, ofType);
          }
        } else {
          product = products.find((p) => p.id === item!.id);
        }
        if (!product) continue;
        layers[type] = {
          productId: product.id,
          intensity: item!.intensity,
          visible: true,
          style: item!.style ?? TYPES[type].styles?.[0].id,
        };
      }
      return layers;
    },
    [products, skin],
  );

  // ---- Tutorial ------------------------------------------------------------
  const startTutorial = useCallback((run: TutorialRun, layers: Layers) => {
    setTutorial({ ...run, layers });
    setTutorialStep(0);
    setTab("tutorial");
    setView("photo");
    setBrush((b) => ({ ...b, active: false }));
    track("tutorial_started", { look: run.id, source: run.source });
  }, []);
  const startPresetTutorial = useCallback(
    (preset: LookPreset, source: TutorialRun["source"]) =>
      startTutorial({ id: preset.id, name: preset.name, source }, resolvePreset(preset)),
    [startTutorial, resolvePreset],
  );
  const startGlowupTutorial = useCallback(
    (recs: Recommendation[]) =>
      startTutorial({ id: "glowup", name: "My glow-up look", source: "glowup" }, recommendationsToLayers(recs)),
    [startTutorial],
  );

  // ---- Look previews: every ready-made look rendered on the user's own photo ----
  const [previews, setPreviews] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const r = new MakeupRenderer();
    const size = 420;
    r.setBase(scan.image, size, size, scan.landmarks);
    // Crop to the face so the makeup is visible in a small card.
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    for (const l of scan.landmarks.slice(0, 468)) {
      minX = Math.min(minX, l.x); maxX = Math.max(maxX, l.x);
      minY = Math.min(minY, l.y); maxY = Math.max(maxY, l.y);
    }
    const w = (maxX - minX) * 1.12;
    const h = (maxY - minY) * 1.08;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const crop = { x: (cx - w / 2) * size, y: (cy - h / 2) * size, w: w * size, h: h * size };
    const thumb = document.createElement("canvas");
    thumb.width = 240;
    thumb.height = Math.round((240 * crop.h) / crop.w);
    const tc = thumb.getContext("2d")!;
    let i = 0;
    const next = () => {
      if (cancelled || i >= LOOK_PRESETS.length) return;
      const preset = LOOK_PRESETS[i++];
      r.renderLayers(resolvePreset(preset), productMap);
      r.renderStrokes([]);
      tc.drawImage(r.output, crop.x, crop.y, crop.w, crop.h, 0, 0, thumb.width, thumb.height);
      const url = thumb.toDataURL("image/jpeg", 0.85);
      setPreviews((p) => ({ ...p, [preset.id]: url }));
      // Yield between looks so the studio stays responsive.
      window.setTimeout(next, 16);
    };
    const start = window.setTimeout(next, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
    };
  }, [scan, resolvePreset, productMap]);

  // ---- Painting ----------------------------------------------------------
  const activeStroke = useRef<Stroke | null>(null);
  const previewFrame = useRef(0);
  const brushRef = useRef(brush);
  useEffect(() => {
    brushRef.current = brush;
  });

  const paint: PaintHandlers = useMemo(
    () => ({
      begin: (u, v) => {
        const b = brushRef.current;
        const product = latest.current.productMap.get(b.productId);
        activeStroke.current = {
          id: `s${Date.now().toString(36)}`,
          points: [[u, v]],
          size: b.size,
          softness: b.softness,
          opacity: b.opacity,
          color: product?.shade ?? "#c0392b",
          finish: product?.finish ?? "matte",
          erase: b.erase,
        };
        renderer.previewStroke(activeStroke.current);
      },
      move: (u, v) => {
        const s = activeStroke.current;
        if (!s) return;
        const [lu, lv] = s.points[s.points.length - 1];
        const fwNorm = (renderer.points?.fw ?? 400) / scan.image.width;
        if (Math.hypot(u - lu, v - lv) < Math.max(0.0015, s.size * fwNorm * 0.12)) return;
        s.points.push([u, v]);
        if (!previewFrame.current) {
          previewFrame.current = requestAnimationFrame(() => {
            previewFrame.current = 0;
            if (activeStroke.current) renderer.previewStroke(activeStroke.current);
          });
        }
      },
      end: () => {
        const s = activeStroke.current;
        activeStroke.current = null;
        if (!s) return;
        const cur = latest.current.look;
        dispatch({ type: "set", look: { ...cur, strokes: [...cur.strokes, s] }, at: performance.now() });
      },
    }),
    [renderer, scan],
  );

  // ---- Keyboard shortcuts --------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, select, textarea")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ type: "redo" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- Persistence ---------------------------------------------------------
  useEffect(() => saveKit(kit), [kit]);
  useEffect(() => saveLooks(saved), [saved]);

  const download = () => {
    let url = "";
    if (view === "photo") url = renderer.output.toDataURL("image/png");
    else url = liveCanvas.current?.toDataURL("image/png") ?? "";
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `baddies-look-${view}.png`;
    a.click();
    flashToast("Image saved");
  };

  const appliedTypes = LAYER_ORDER.filter((t) => look.layers[t]);
  const appliedIds = new Set(appliedTypes.map((t) => look.layers[t]!.productId));
  const hasLayers = appliedTypes.length > 0;
  const brushOn = brush.active && view !== "live";

  return (
    <div className={`studio ${tutorialOn ? "tutorial-on" : ""}`}>
      <section className="stage" aria-label="Your face">
        <div className="stage-bar">
          <div className="segmented" role="tablist" aria-label="View">
            {(
              [
                ["photo", "Photo", IconImage],
                ["live", "Live", IconCamera],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={view === id}
                className={view === id ? "on" : ""}
                onClick={() => setView(id)}
              >
                <Icon /> <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="tools">
            <button
              className="icon-btn light"
              onClick={() => dispatch({ type: "undo" })}
              disabled={!hist.past.length}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <IconUndo />
            </button>
            <button
              className="icon-btn light"
              onClick={() => dispatch({ type: "redo" })}
              disabled={!hist.future.length}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              <IconRedo />
            </button>
            <span className="divider" />
            {view !== "live" && !tutorialOn && (
              <button
                className={`icon-btn light ${brush.active ? "on" : ""}`}
                onClick={() => setBrush((b) => ({ ...b, active: !b.active }))}
                aria-pressed={brush.active}
                title="Brush: paint makeup by hand"
                aria-label="Brush"
              >
                <IconBrush />
              </button>
            )}
            {view !== "photo" && (
              <button
                className={`icon-btn light ${compare ? "on" : ""}`}
                onClick={() => setCompare((c) => !c)}
                aria-pressed={compare}
                title="Before / after"
                aria-label="Before and after"
              >
                <IconCompare />
              </button>
            )}
            <button className="icon-btn light" onClick={download} title="Download image" aria-label="Download image">
              <IconDownload />
            </button>
          </div>
        </div>

        <div className="viewport">
          {view === "photo" && tutorialOn && (
            <TutorialStage
              scan={scan}
              renderer={renderer}
              before={tutorialBefore}
              products={productMap}
              stepKey={`${tutorial!.id}:${tutorialIdx}`}
              beforeLabel={
                tutorialIdx >= tutorialSteps.length || tutorialIdx <= 1 ? "Before" : `Step ${tutorialIdx - 1}`
              }
              afterLabel={
                tutorialIdx >= tutorialSteps.length
                  ? "Full look"
                  : tutorialSteps[tutorialIdx]?.kind === "makeup"
                    ? `Step ${tutorialIdx}`
                    : "Prep"
              }
              caption={
                tutorialIdx >= tutorialSteps.length
                  ? `${tutorial!.name} · done!`
                  : tutorialSteps[tutorialIdx]?.title
              }
            />
          )}
          {view === "photo" && !tutorialOn && (
            <PhotoView
              renderer={renderer}
              brush={{ active: brushOn, size: brush.size }}
              paint={paint}
              faceWidth={renderer.points?.fw ?? scan.image.width * 0.6}
            />
          )}
          {view === "live" && (
            <LiveView layers={tutorialLayers ?? look.layers} products={productMap} compare={compare} canvasRef={liveCanvas} />
          )}

          {compare && view !== "photo" && <div className="stage-pill top">Before</div>}
          {view === "live" && look.strokes.length > 0 && (
            <div className="stage-hint">Brush strokes stay on your scan; products apply live.</div>
          )}

          {brushOn && (
            <BrushPanel
              brush={brush}
              products={products}
              strokeCount={look.strokes.length}
              onChange={(patch) => setBrush((b) => ({ ...b, ...patch }))}
              onClear={() =>
                dispatch({ type: "set", look: { ...look, strokes: [] }, at: performance.now() })
              }
              onDone={() => setBrush((b) => ({ ...b, active: false }))}
            />
          )}
        </div>

        <div className="applied" aria-label="Applied products">
          {tutorialOn ? (
            tutorialLayers && Object.keys(tutorialLayers).length ? (
              LAYER_ORDER.filter((t) => tutorialLayers[t]).map((t) => {
                const p = productMap.get(tutorialLayers[t]!.productId);
                return (
                  <div key={t} className="applied-chip">
                    <span className="applied-main">
                      <span className="dot" style={{ background: p?.shade }} />
                      <span className="applied-type">{TYPES[t].label}</span>
                      <span className="applied-name">{p ? productLabel(p) : ""}</span>
                    </span>
                  </div>
                );
              })
            ) : (
              <p className="applied-empty">Bare face. Your makeup will build up here, one step at a time.</p>
            )
          ) : hasLayers ? (
            appliedTypes.map((t) => {
              const a = look.layers[t]!;
              const p = productMap.get(a.productId);
              return (
                <div key={t} className={`applied-chip ${a.visible ? "" : "hidden"}`}>
                  <button
                    className="applied-main"
                    onClick={() => {
                      setTab(TYPES[t].category);
                      setFocusType(t);
                    }}
                    title={`Edit ${TYPES[t].label}`}
                  >
                    <span className="dot" style={{ background: p?.shade }} />
                    <span className="applied-type">{TYPES[t].label}</span>
                    <span className="applied-name">{p ? productLabel(p) : ""}</span>
                  </button>
                  <button
                    className="applied-icon"
                    onClick={() => updateLayer(t, { visible: !a.visible })}
                    aria-label={a.visible ? `Hide ${TYPES[t].label}` : `Show ${TYPES[t].label}`}
                  >
                    {a.visible ? <IconEye width={14} height={14} /> : <IconEyeOff width={14} height={14} />}
                  </button>
                  <button
                    className="applied-icon"
                    onClick={() => removeLayer(t)}
                    aria-label={`Remove ${TYPES[t].label}`}
                  >
                    <IconClose width={14} height={14} />
                  </button>
                </div>
              );
            })
          ) : (
            <p className="applied-empty">No makeup yet — pick a shade or a look to start.</p>
          )}
        </div>
      </section>

      <aside className="panel" aria-label="Makeup">
        <div className="panel-top">
          <div className="scan-actions">
            <button className="btn btn-ghost sm" onClick={onRescan}>
              <IconScan /> Rescan
            </button>
            <button className="btn btn-ghost sm" onClick={onUpload}>
              <IconUpload /> New photo
            </button>
          </div>
          {tab !== "tutorial" && auth.configured && !auth.loading && !auth.user && (
            <div className="join-card">
              <div>
                <strong>Save your skin report</strong>
                <span>Free account: 3 AI glow-ups, your routine and progress, saved.</span>
              </div>
              <Link className="btn btn-primary sm" href="/signup">
                Sign up free
              </Link>
            </div>
          )}
          {skin && tab !== "tutorial" && (
            <ShadeMatch
              skin={skin}
              appliedId={look.layers.foundation?.productId}
              onApply={(p) => applyProduct("foundation", p.id)}
            />
          )}
        </div>

        <div className="tabs" role="tablist" aria-label="Product categories">
          {[{ id: "skin" as const, label: "Skin" }, { id: "tutorial" as const, label: "Tutorial" }, { id: "glowup" as const, label: "Glow-up" }, ...CATEGORIES, { id: "looks" as const, label: "Looks" }, { id: "kit" as const, label: "My kit" }].map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={tab === c.id}
              className={tab === c.id ? "on" : ""}
              onClick={() => {
                setTab(c.id);
                setFocusType(null);
              }}
            >
              {c.label}
              {(c.id === "face" || c.id === "eyes" || c.id === "lips") && (
                <CountBadge n={appliedTypes.filter((t) => TYPES[t].category === c.id).length} />
              )}
            </button>
          ))}
        </div>

        <div className="panel-body">
          {tab === "skin" && <SkinPanel scan={scan} onStartTutorial={() => setTab("tutorial")} />}
          {tab === "tutorial" &&
            (tutorial ? (
              <TutorialPlayer
                run={tutorial}
                steps={tutorialSteps}
                index={tutorialIdx}
                onIndex={(i) => setTutorialStep(Math.max(0, Math.min(tutorialSteps.length, i)))}
                onExit={() => setTutorial(null)}
                onOpenSkin={() => setTab("skin")}
                onApplyWhole={() => {
                  setLayers(tutorial.layers);
                  setTutorial(null);
                  flashToast(`${tutorial.name} is on. Tweak any product you like.`);
                }}
                onSave={() =>
                  setSaved((s) => [
                    { id: `look-${Date.now().toString(36)}`, name: tutorial.name, layers: tutorial.layers, createdAt: Date.now() },
                    ...s,
                  ])
                }
              />
            ) : (
              <TutorialPicker
                previews={previews}
                glowupCount={glowupRecs?.length ?? 0}
                onPick={(preset) => startPresetTutorial(preset, "tutorial_tab")}
                onPickGlowup={() => glowupRecs && startGlowupTutorial(glowupRecs)}
                onOpenGlowup={() => setTab("glowup")}
              />
            ))}
          {tab === "glowup" && (
            <GlowupPanel
              scan={scan}
              skin={skin}
              products={products}
              appliedIds={appliedIds}
              onRecs={setGlowupRecs}
              onStartTutorial={startGlowupTutorial}
              onApplyAll={(layers) => {
                setLayers(layers);
                flashToast("Glow-up look applied");
              }}
              onApplyOne={(type, productId, intensity, style) =>
                setLayers({
                  ...latest.current.look.layers,
                  [type]: { productId, intensity, visible: true, style },
                })
              }
            />
          )}
          {(tab === "face" || tab === "eyes" || tab === "lips") && (
            <ProductPanel
              category={tab}
              products={products}
              layers={look.layers}
              matchedIds={matchedIds}
              focusType={focusType}
              onApply={applyProduct}
              onUpdate={updateLayer}
              onRemove={removeLayer}
            />
          )}
          {tab === "looks" && (
            <LooksPanel
              saved={saved}
              previews={previews}
              hasLayers={hasLayers}
              onTutorial={(preset) => (preset ? startPresetTutorial(preset, "looks") : setTab("tutorial"))}
              onPreset={(preset) => {
                setLayers(resolvePreset(preset));
                flashToast(`${preset.name} applied`);
              }}
              onApplySaved={(l) => {
                const layers: Layers = {};
                for (const [t, a] of Object.entries(l.layers)) {
                  if (a && productMap.has(a.productId)) layers[t as ProductType] = a;
                }
                setLayers(layers);
                flashToast(`${l.name} applied`);
              }}
              onDeleteSaved={(id) => setSaved((s) => s.filter((l) => l.id !== id))}
              onSave={(name) => {
                setSaved((s) => [{ id: `look-${Date.now().toString(36)}`, name, layers: look.layers, createdAt: Date.now() }, ...s]);
                flashToast("Look saved");
              }}
              onClear={() => setLayers({})}
            />
          )}
          {tab === "kit" && (
            <KitPanel
              kit={kit}
              onAdd={(p, apply) => {
                setKit((k) => [...k, p]);
                if (apply) {
                  // The product map updates on the next render; apply after it.
                  window.setTimeout(() => applyProduct(p.type, p.id), 0);
                  flashToast(`${p.name} applied`);
                } else flashToast(`${p.name} added to your kit`);
              }}
              onDelete={(id) => {
                setKit((k) => k.filter((p) => p.id !== id));
                const layers = { ...look.layers };
                let changed = false;
                for (const t of LAYER_ORDER) {
                  if (layers[t]?.productId === id) {
                    delete layers[t];
                    changed = true;
                  }
                }
                if (changed) setLayers(layers);
              }}
              onApply={(p) => {
                applyProduct(p.type, p.id);
                flashToast(`${p.name} applied`);
              }}
            />
          )}
        </div>
      </aside>

      <div className={`toast ${toast ? "show" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}

function CountBadge({ n }: { n: number }) {
  return n > 0 ? <span className="count">{n}</span> : null;
}
