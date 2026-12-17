// Copies MediaPipe's WASM runtime into public/ so the app can serve it itself
// (no third-party CDN at runtime). Runs automatically after `npm install`.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const dest = join(root, "public", "mediapipe");

if (!existsSync(src)) {
  console.warn("[copy-mediapipe] @mediapipe/tasks-vision is not installed yet; skipping.");
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
for (const file of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  copyFileSync(join(src, file), join(dest, file));
}
console.log("[copy-mediapipe] WASM runtime copied to public/mediapipe");
