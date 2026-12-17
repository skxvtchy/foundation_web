import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { NormLandmark } from "./landmarks";

/**
 * Face landmark detection with MediaPipe Face Landmarker (478 points).
 *
 * The WASM runtime is copied into /public/mediapipe by `npm install`
 * (scripts/copy-mediapipe.mjs). The model is served from /public/models when
 * `npm run fetch-model` has downloaded it, and from Google's CDN otherwise.
 * Everything runs in the browser: images never leave the device.
 */

const WASM_PATH = "/mediapipe";
const LOCAL_MODEL = "/models/face_landmarker.task";
const REMOTE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

type Mode = "IMAGE" | "VIDEO";

let instance: Promise<FaceLandmarker> | null = null;
let currentMode: Mode = "VIDEO";
let lastVideoTs = 0;

let logFilterInstalled = false;
/**
 * MediaPipe's WASM prints an informational "Created TensorFlow Lite XNNPACK
 * delegate" line through console.error, which dev tools then flag as an error.
 * Drop exactly that line and pass everything else through.
 */
function quietMediaPipeInfo() {
  if (logFilterInstalled) return;
  logFilterInstalled = true;
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].startsWith("INFO: Created TensorFlow Lite")) return;
    original(...args);
  };
}

async function resolveModel(): Promise<string> {
  try {
    const res = await fetch(LOCAL_MODEL, { method: "HEAD" });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && !type.includes("text/html")) return LOCAL_MODEL;
  } catch {
    // fall through to the CDN copy
  }
  return REMOTE_MODEL;
}

async function create(): Promise<FaceLandmarker> {
  quietMediaPipeInfo();
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const [fileset, modelAssetPath] = await Promise.all([
    FilesetResolver.forVisionTasks(WASM_PATH),
    resolveModel(),
  ]);
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath, delegate },
    runningMode: currentMode,
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await FaceLandmarker.createFromOptions(fileset, options("GPU"));
  } catch (err) {
    console.warn("GPU delegate unavailable, using CPU", err);
    return FaceLandmarker.createFromOptions(fileset, options("CPU"));
  }
}

/** Load (once) and return the landmarker. Safe to call early to warm up. */
export function loadDetector(): Promise<FaceLandmarker> {
  if (!instance) {
    instance = create().catch((err) => {
      instance = null;
      throw err;
    });
  }
  return instance;
}

async function ensureMode(mode: Mode) {
  const lm = await loadDetector();
  if (currentMode !== mode) {
    currentMode = mode;
    await lm.setOptions({ runningMode: mode });
  }
  return lm;
}

/** Detect a face in a still image. Returns null when no face is found. */
export async function detectImage(source: TexImageSource): Promise<NormLandmark[] | null> {
  const lm = await ensureMode("IMAGE");
  const result = lm.detect(source as HTMLCanvasElement);
  return result.faceLandmarks[0]?.map(({ x, y, z }) => ({ x, y, z })) ?? null;
}

/** Prepare the detector for per-frame video use. */
export async function prepareVideo() {
  await ensureMode("VIDEO");
}

/**
 * Detect a face in the current video frame (synchronous; call prepareVideo first).
 * Timestamps must increase, so they are forced to be monotonic here.
 */
export function detectFrame(
  lm: FaceLandmarker,
  source: HTMLVideoElement | HTMLCanvasElement,
): NormLandmark[] | null {
  let ts = performance.now();
  if (ts <= lastVideoTs) ts = lastVideoTs + 1;
  lastVideoTs = ts;
  const result = lm.detectForVideo(source, ts);
  return result.faceLandmarks[0]?.map(({ x, y, z }) => ({ x, y, z })) ?? null;
}
