import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import "@/styles/skin.css";
import "@/styles/home.css";
import "@/styles/billing.css";
import "@/styles/tutorial.css";
import "@/styles/diary.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import PageViewTracker from "@/components/analytics/PageViewTracker";
import SetupChecklist from "@/components/dev/SetupChecklist";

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
  title: "Baddies — Your skin, but thriving",
  description:
    "Scan your face for a skin report and a routine of real products, see AI glow-ups on your own face, and try real makeup shades on your own photo.",
};

export const viewport: Viewport = {
  themeColor: "#fdf4f2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <AuthProvider>
          <PageViewTracker />
          {children}
          <SetupChecklist />
        </AuthProvider>
      </body>
    </html>
  );
}
