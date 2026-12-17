import type { Metadata } from "next";
import ResetForm from "@/components/auth/forms/ResetForm";

export const metadata: Metadata = { title: "Choose a new password — Baddies" };

export default function Page() {
  return <ResetForm />;
}
