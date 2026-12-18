"use server";

import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { addToWaitlist, normalizeEmail, WaitlistUnavailable, type Source } from "@/lib/waitlist";
import { allow } from "@/lib/rate-limit";

export type WaitlistState =
  | { status: "idle" }
  | { status: "error"; message: string; email: string }
  | { status: "joined"; position: number | null; already: boolean };

export async function joinWaitlist(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  const raw = formData.get("email");
  const typed = typeof raw === "string" ? raw.slice(0, 254) : "";

  // Honeypot: people never see this field, bots fill it in. Pretend it worked.
  if (formData.get("company")) return { status: "joined", position: null, already: false };

  const email = normalizeEmail(raw);
  if (!email) return { status: "error", message: "That email doesn't look quite right. Mind checking it?", email: typed };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  if (!allow(ip)) return { status: "error", message: "Too many tries. Give it a minute and try again.", email: typed };

  const source: Source = formData.get("source") === "footer" ? "footer" : "hero";

  try {
    const { position, already } = await addToWaitlist(email, source);
    revalidateTag("waitlist", "max");
    return { status: "joined", position, already };
  } catch (error) {
    console.error("[waitlist]", error);
    const message =
      error instanceof WaitlistUnavailable
        ? "The waitlist opens very soon. Check back in a bit!"
        : "Something went wrong on our side. Please try again.";
    return { status: "error", message, email: typed };
  }
}
