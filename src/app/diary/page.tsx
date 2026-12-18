import type { Metadata } from "next";
import DiaryView from "@/components/diary/DiaryView";

export const metadata: Metadata = {
  title: "Skin Diary — Baddies",
  description: "A private skin diary: log how your skin feels, tick off your routine, and spot what helps your glow.",
};

export default function Page() {
  return <DiaryView />;
}
