import type { Metadata } from "next";
import ForgotForm from "@/components/auth/forms/ForgotForm";

export const metadata: Metadata = { title: "Reset your password — Baddies" };

export default function Page() {
  return <ForgotForm />;
}
