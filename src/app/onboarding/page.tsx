import type { Metadata } from "next";
import Onboarding from "@/components/auth/forms/Onboarding";

export const metadata: Metadata = { title: "Welcome — Baddies" };

export default function Page() {
  return <Onboarding />;
}
