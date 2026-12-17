import type { Metadata } from "next";
import LoginForm from "@/components/auth/forms/LoginForm";

export const metadata: Metadata = { title: "Sign in — Baddies" };

export default function Page() {
  return <LoginForm />;
}
