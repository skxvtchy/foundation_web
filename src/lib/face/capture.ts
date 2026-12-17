import type { NormLandmark } from "./landmarks";

/** A captured face: a cropped, square photo plus landmarks normalised to it. */
export interface FaceScan {
  id: string;
  image: HTMLCanvasElement;
  landmarks: NormLandmark[];
  /** Was the photo flipped horizontally (selfie view)? */
  mirrored: boolean;
  createdAt: number;
}

const MAX_SIZE = 1024;
const MIN_SIZE = 640;

/**
 * Crop a frame around the detected face so the face fills most of the texture.
 * Landmarks are re-expressed in the crop's normalised coordinates.
 */
export function captureFace(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  landmarks: NormLandmark[],
  mirror: boolean,
): FaceScan {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const l of landmarks.slice(0, 468)) {
    minX = Math.min(minX, l.x * srcWidth);
    maxX = Math.max(maxX, l.x * srcWidth);
    minY = Math.min(minY, l.y * srcHeight);
    maxY = Math.max(maxY, l.y * srcHeight);
  }
  const faceW = maxX - minX;
  const faceH = maxY - minY;
  const side = Math.max(faceW, faceH) * 1.45;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2 - faceH * 0.04;
  const crop = { x: cx - side / 2, y: cy - side / 2, size: side };

  const size = Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, side)));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#2a2220";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.save();
  if (mirror) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, 0, 0, size, size);
  ctx.restore();

  const mapped = landmarks.map((l) => {
    let x = (l.x * srcWidth - crop.x) / crop.size;
    if (mirror) x = 1 - x;
    return { x, y: (l.y * srcHeight - crop.y) / crop.size, z: (l.z * srcWidth) / crop.size };
  });

  return {
    id: `scan-${Date.now().toString(36)}`,
    image: canvas,
    landmarks: mapped,
    mirrored: mirror,
    createdAt: Date.now(),
  };
}

/** Load a user-chosen image file onto a canvas (capped to a sensible size). */
export async function fileToCanvas(file: File, maxSide = 2048): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}
