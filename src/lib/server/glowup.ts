import { FOCUS_AREAS, GLOWUP_STYLES, HAIR_STYLES, type FocusArea, type GlowupStyle, type HairStyle } from "../glowup-styles";

/**
 * Server-side glow-up generation with Higgsfield AI
 * (https://docs.higgsfield.ai), using the Qwen Image 3 edit model.
 *
 * The prompt asks for makeup only: the person's face shape, features, skin
 * tone and everything else must stay the same, so the result is something
 * real products can recreate.
 *
 * Privacy: the photo is uploaded to Higgsfield storage, the request asks for
 * the shortest retention Higgsfield allows (one hour), and once the result is
 * downloaded the request's files are deleted straight away.
 *
 * Configure in .env.local (git-ignored; see .env.example):
 *   HF_API_KEY_ID, HF_API_KEY_SECRET — from https://console.higgsfield.ai
 */

/** Overridable for staging or tests; defaults to production. */
const API = process.env.HF_API_BASE || "https://api.higgsfield.ai";
const MODEL = "alibaba/qwen-image-3/edit";
/** Seconds to keep request data after it finishes: Higgsfield's minimum. */
const RETENTION_SECONDS = 3600;
const TIMEOUT_MS = 150_000;

export interface GlowupOptions {
  style: GlowupStyle;
  hair: HairStyle;
  areas: FocusArea[];
}

export function glowupPrompt({ style, hair, areas }: GlowupOptions) {
  const hairPrompt = HAIR_STYLES[hair].prompt;
  const keep = hairPrompt
    ? "identical face shape, jaw, nose, eyes, eye colour, lips, skin tone, skin texture, hair colour, expression, pose, lighting, background, framing and camera angle"
    : "identical face shape, jaw, nose, eyes, eye colour, lips, skin tone, skin texture, hair, expression, pose, lighting, background, framing and camera angle";
  const parts = [
    "Apply makeup to the person in this photo.",
    `Keep them unmistakably the same person: ${keep}.`,
    "Do not slim, reshape, whiten or smooth the face beyond what makeup does; keep natural skin texture and pores visible.",
    "Only add makeup that real cosmetics can achieve, blended realistically, photographed, not illustrated.",
    GLOWUP_STYLES[style].prompt,
  ];
  if (areas.length) parts.push(`Focus areas: ${areas.map((a) => FOCUS_AREAS[a].prompt).join("; ")}.`);
  if (hairPrompt) parts.push(`Hair: restyle their own hair, in its natural colour and texture, into ${hairPrompt}.`);
  return parts.join(" ");
}

const NEGATIVE =
  "different person, changed face shape, changed skin tone, plastic skin, airbrushed, cartoon, illustration, 3d render, distorted features, extra makeup on teeth, makeup on eyeballs";

export class GlowupNotConfigured extends Error {}
/** A failure worth showing the user as-is (e.g. moderation). */
export class GlowupFailed extends Error {}
/** A problem with the site's Higgsfield account (key, credits): for the site owner, not the visitor. */
export class GlowupSetupError extends Error {}

export interface GlowupResult {
  bytes: ArrayBuffer;
  type: string;
}

/** Remove whitespace and wrapping quotes that easily sneak into .env files. */
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();

/**
 * The Authorization header for Higgsfield. Accepts either
 * HF_CREDENTIALS=key-id:key-secret (the SDK's format) or the pair
 * HF_API_KEY_ID + HF_API_KEY_SECRET; also copes with the whole
 * "id:secret" pasted into HF_API_KEY_ID.
 */
function credentials() {
  let id = clean(process.env.HF_API_KEY_ID);
  let secret = clean(process.env.HF_API_KEY_SECRET);
  const combined = clean(process.env.HF_CREDENTIALS) || (id.includes(":") && !secret ? id : "");
  if (combined) {
    const at = combined.indexOf(":");
    if (at > 0) {
      id = combined.slice(0, at).trim();
      secret = combined.slice(at + 1).trim();
    }
  }
  return id && secret ? `Key ${id}:${secret}` : null;
}

export function glowupConfigured() {
  return credentials() !== null;
}

export async function generateGlowup(photo: Blob, options: GlowupOptions): Promise<GlowupResult> {
  const auth = credentials();
  if (!auth) throw new GlowupNotConfigured("Add HF_CREDENTIALS=key-id:key-secret (or HF_API_KEY_ID and HF_API_KEY_SECRET) to .env.local to turn on AI glow-ups.");
  return callHiggsfield(auth, photo, glowupPrompt(options));
}

async function hf(path: string, auth: string, init: RequestInit = {}) {
  const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    ...init,
    headers: { Authorization: auth, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) {
    throw new GlowupSetupError(
      `Higgsfield rejected the API key (${res.status}). In .env.local use HF_CREDENTIALS=key-id:key-secret (ID first, then secret, from console.higgsfield.ai → API keys), then restart npm run dev. If it still fails, create a new key: the secret may have been copied incompletely.`,
    );
  }
  if (res.status === 402) {
    throw new GlowupSetupError("Not enough Higgsfield credits (402). Add credits at console.higgsfield.ai.");
  }
  return res;
}

async function callHiggsfield(auth: string, photo: Blob, prompt: string): Promise<GlowupResult> {
  // 1. Upload the photo to Higgsfield storage through a presigned URL.
  const contentType = photo.type || "image/jpeg";
  const up = await hf("/files/generate-upload-url", auth, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content_type: contentType }),
  });
  if (!up.ok) throw new Error(`Upload URL request failed (${up.status}): ${await up.text()}`);
  const upload = (await up.json()) as { public_url: string; upload_url: string; upload_headers?: Record<string, string> };
  // No Higgsfield credentials go to the storage URL.
  const put = await fetch(upload.upload_url, {
    method: "PUT",
    headers: upload.upload_headers ?? { "Content-Type": contentType },
    body: photo,
  });
  if (!put.ok) throw new Error(`Photo upload failed (${put.status}).`);

  // 2. Submit the edit.
  const submit = await hf(`/${MODEL}`, auth, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "Hf-Expires-After": String(RETENTION_SECONDS),
    },
    body: JSON.stringify({
      prompt,
      negative_prompt: NEGATIVE,
      image_urls: [upload.public_url],
      resolution: "1k",
      aspect_ratio: "1:1",
    }),
  });
  if (!submit.ok) {
    const detail = await submit.text();
    if ([404, 423, 503].includes(submit.status)) throw new GlowupFailed("The glow-up model isn't available right now. Please try again later.");
    if (submit.status === 422 || submit.status === 400) {
      throw new GlowupSetupError(`Higgsfield refused the request (${submit.status}): ${detail.slice(0, 400)}`);
    }
    throw new Error(`Submit failed (${submit.status}): ${detail.slice(0, 400)}`);
  }
  const job = (await submit.json()) as { request_id: string; status_url: string };

  try {
    // 3. Poll until it finishes: 2 s, backing off to 10 s, with jitter.
    const deadline = Date.now() + TIMEOUT_MS;
    let delay = 2000;
    for (;;) {
      await new Promise((r) => setTimeout(r, delay + Math.random() * 500));
      delay = Math.min(delay * 1.5, 10_000);
      const res = await hf(job.status_url, auth);
      if (res.status >= 500) continue;
      if (!res.ok) throw new Error(`Status check failed (${res.status}).`);
      const st = (await res.json()) as { status: string; images?: { url: string }[]; error?: unknown };
      if (st.status === "completed") {
        const url = st.images?.[0]?.url;
        if (!url) throw new Error("Higgsfield finished without an image.");
        // 4. Download the result now; its URL stops working when the request is deleted.
        const img = await fetch(url, { cache: "no-store" });
        if (!img.ok) throw new Error(`Downloading the result failed (${img.status}).`);
        return { bytes: await img.arrayBuffer(), type: img.headers.get("content-type") ?? "image/png" };
      }
      if (st.status === "nsfw") throw new GlowupFailed("Higgsfield's content filter declined this photo. Try a different photo.");
      if (st.status === "failed" || st.status === "canceled") throw new Error(`Generation ${st.status}: ${JSON.stringify(st.error ?? "")}`);
      if (Date.now() > deadline) throw new GlowupFailed("The glow-up is taking too long. Please try again.");
    }
  } finally {
    // 5. Delete the request's files (input photo and output) right away. Best effort.
    hf(`/requests/${job.request_id}`, auth, { method: "DELETE" }).catch(() => undefined);
  }
}
