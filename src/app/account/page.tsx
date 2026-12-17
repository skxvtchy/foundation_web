import type { Metadata } from "next";
import AccountView from "@/components/billing/AccountView";

export const metadata: Metadata = { title: "Your account — Baddies", robots: { index: false } };

export default function Page() {
  return <AccountView />;
}
