import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import "@/styles/skin.css";
import "@/styles/home.css";
import "@/styles/billing.css";
import { AuthProvider } from "@/components/auth/AuthProvider";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Baddies — AI Glow-up Studio",
  description:
    "See AI glow-ups on your own face, then get the real makeup products that recreate them. Find your foundation shade and try makeup on a 3D model of your face.",
};

export const viewport: Viewport = {
  themeColor: "#f6efe9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
