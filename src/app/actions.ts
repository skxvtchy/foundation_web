"use server";

import { headers } from "next/headers";
import { clientIp, join } from "@/lib/join";

export type WaitlistState =
  | { status: "idle" }
  | { status: "error"; message: string; email: string }
  | { status: "joined"; position: number | null; already: boolean };

/** The site's waitlist forms. The HTTP API (POST /api/waitlist) shares the same logic. */
export async function joinWaitlist(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  const raw = formData.get("email");
  const typed = typeof raw === "string" ? raw.slice(0, 254) : "";
  const source = formData.get("source") === "footer" ? "footer" : "hero";

  const result = await join({ email: raw, company: formData.get("company"), source }, clientIp(await headers()));
  if (result.ok) return { status: "joined", position: result.position, already: result.already };
  return { status: "error", message: result.message, email: typed };
}
