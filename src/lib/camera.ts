/** Start the front-facing camera. */
export async function startCamera(width: number, height: number): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new Error("insecure");
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("unsupported");
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: "user", width: { ideal: width }, height: { ideal: height } },
  });
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? (err as DOMException).name || err.message : "";
  const message = err instanceof Error ? err.message : "";
  if (message === "insecure") return "The camera needs a secure (https or localhost) connection.";
  if (message === "unsupported") return "This browser can't access a camera.";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera access was blocked. Allow it in your browser's site settings, or upload a photo instead.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device.";
  if (name === "NotReadableError") return "The camera is in use by another app. Close it and try again.";
  return "We couldn't start the face tracker. Check your connection and try again.";
}
