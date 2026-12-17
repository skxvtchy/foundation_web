// Downloads the MediaPipe Face Landmarker model into public/models so the app
// can serve it locally. If the download fails, the app falls back to loading
// the same file from Google's CDN at runtime, so this step is optional.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "public", "models", "face_landmarker.task");

if (existsSync(dest) && statSync(dest).size > 1_000_000) process.exit(0);

try {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, buf);
  console.log(`[fetch-model] Saved face_landmarker.task (${(buf.length / 1e6).toFixed(1)} MB)`);
} catch (err) {
  console.warn(`[fetch-model] Could not download the model (${err.message}). The app will load it from Google's CDN instead.`);
}
