import type { Metadata } from "next";
import Callback from "@/components/auth/forms/Callback";

export const metadata: Metadata = { title: "Signing in — Baddies" };

export default function Page() {
  return <Callback />;
}
