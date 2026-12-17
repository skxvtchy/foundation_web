import type { Metadata } from "next";
import SignupForm from "@/components/auth/forms/SignupForm";

export const metadata: Metadata = { title: "Create your account — Baddies" };

export default function Page() {
  return <SignupForm />;
}
