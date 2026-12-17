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
import FaceViewer3D, { type PaintHandlers, type ViewerApi } from "./FaceViewer3D";
import PhotoView from "./PhotoView";
import LiveView from "./LiveView";
import ProductPanel from "./ProductPanel";
import LooksPanel from "./LooksPanel";
import KitPanel from "./KitPanel";
import ShadeMatch from "./ShadeMatch";
import GlowupPanel from "./GlowupPanel";
import SkinPanel from "./skin/SkinPanel";
import BrushPanel, { BRUSH_PRESETS, type BrushSettings } from "./BrushPanel";
import {
  IconBrush,
  IconCamera,
  IconClose,
  IconCompare,
  IconCube,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconImage,
  IconMesh,
  IconRedo,
  IconReset,
  IconScan,
  IconUndo,
  IconUpload,
} from "./icons";

type View = "3d" | "photo" | "live";
type Tab = Category | "skin" | "glowup" | "looks" | "kit";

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
  // Size the canvases up front so the 3D textures are allocated at the right size.
  const [renderer] = useState(() => {
    const r = new MakeupRenderer();
    r.setBase(scan.image, scan.image.width, scan.image.height, scan.landmarks);
    return r;
  });
  const [kit, setKit] = useState<Product[]>(() => loadKit());
  const [saved, setSaved] = useState<SavedLook[]>(() => loadLooks());
  const [hist, dispatch] = useReducer(historyReducer, { past: [], present: EMPTY_LOOK, future: [], at: 0 });
  const look = hist.present;
  const [view, setView] = useState<View>("3d");
  const [tab, setTab] = useState<Tab>("skin");
  const [focusType, setFocusType] = useState<ProductType | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [compare, setCompare] = useState(false);
  const [toast, setToast] = useState("");
  const viewerApi = useRef<ViewerApi | null>(null);
  const liveCanvas = useRef<HTMLCanvasElement | null>(null);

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
  const latest = useRef({ look, productMap });
  const frame = useRef(0);
  useEffect(() => {
    latest.current = { look, productMap };
  });

  const flush = useCallback(() => {
    frame.current = 0;
    const p = pending.current;
    const { look, productMap } = latest.current;
    if (p.base) renderer.setBase(scan.image, scan.image.width, scan.image.height, scan.landmarks);
    if (p.base || p.layers) renderer.renderLayers(look.layers, productMap);
    renderer.renderStrokes(look.strokes);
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
  }, [look.layers, productMap, schedule]);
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
    if (view === "3d") url = viewerApi.current?.snapshot() ?? "";
    else if (view === "photo") url = renderer.output.toDataURL("image/png");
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
    <div className="studio">
      <section className="stage" aria-label="Face model">
        <div className="stage-bar">
          <div className="segmented" role="tablist" aria-label="View">
            {(
              [
                ["3d", "3D model", IconCube],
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
            {view !== "live" && (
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
            {view === "3d" && (
              <>
                <button
                  className={`icon-btn light ${wireframe ? "on" : ""}`}
                  onClick={() => setWireframe((w) => !w)}
                  aria-pressed={wireframe}
                  title="Show face mesh"
                  aria-label="Show face mesh"
                >
                  <IconMesh />
                </button>
                <button
                  className="icon-btn light"
                  onClick={() => viewerApi.current?.resetView()}
                  title="Reset view"
                  aria-label="Reset view"
                >
                  <IconReset />
                </button>
              </>
            )}
            <button className="icon-btn light" onClick={download} title="Download image" aria-label="Download image">
              <IconDownload />
            </button>
          </div>
        </div>

        <div className="viewport">
          {view === "3d" && (
            <FaceViewer3D
              scan={scan}
              renderer={renderer}
              wireframe={wireframe}
              compare={compare}
              brush={{ active: brushOn, size: brush.size }}
              paint={paint}
              apiRef={viewerApi}
            />
          )}
          {view === "photo" && (
            <PhotoView
              renderer={renderer}
              brush={{ active: brushOn, size: brush.size }}
              paint={paint}
              faceWidth={renderer.points?.fw ?? scan.image.width * 0.6}
            />
          )}
          {view === "live" && (
            <LiveView layers={look.layers} products={productMap} compare={compare} canvasRef={liveCanvas} />
          )}

          {compare && view !== "photo" && <div className="stage-pill top">Before</div>}
          {view === "3d" && !brushOn && <div className="stage-hint">Drag to rotate · scroll or pinch to zoom</div>}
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
          {hasLayers ? (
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
          {skin && (
            <ShadeMatch
              skin={skin}
              appliedId={look.layers.foundation?.productId}
              onApply={(p) => applyProduct("foundation", p.id)}
            />
          )}
        </div>

        <div className="tabs" role="tablist" aria-label="Product categories">
          {[{ id: "skin" as const, label: "Skin" }, { id: "glowup" as const, label: "Glow-up" }, ...CATEGORIES, { id: "looks" as const, label: "Looks" }, { id: "kit" as const, label: "My kit" }].map((c) => (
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
          {tab === "skin" && <SkinPanel scan={scan} />}
          {tab === "glowup" && (
            <GlowupPanel
              scan={scan}
              skin={skin}
              products={products}
              appliedIds={appliedIds}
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
              hasLayers={hasLayers}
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
