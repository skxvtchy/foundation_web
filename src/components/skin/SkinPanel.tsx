"use client";

import type { FaceScan } from "@/lib/face/capture";

/** Placeholder: replaced with the full skin analysis + routine panel. */
export default function SkinPanel({ scan }: { scan: FaceScan }) {
  return <p className="panel-intro">Skin analysis for scan {scan.id} is coming.</p>;
}
