import type { Metadata } from "next";
import PricingView from "@/components/billing/PricingView";

export const metadata: Metadata = {
  title: "Pricing — Baddies",
  description: "Baddies is free to start. Baddies+ adds more AI glow-ups, every look and skin progress tracking. Cancel any time.",
};

export default function Page() {
  return <PricingView />;
}
