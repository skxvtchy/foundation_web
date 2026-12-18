import type { StaticImageData } from "next/image";
import hero from "@/assets/looks/hero.jpg";
import before from "@/assets/looks/before.jpg";
import after from "@/assets/looks/after.jpg";
import softGlam from "@/assets/looks/soft-glam.jpg";
import sirenEyes from "@/assets/looks/siren-eyes.jpg";
import glazedSkin from "@/assets/looks/glazed-skin.jpg";
import y2kFrost from "@/assets/looks/y2k-frost.jpg";
import euphoria from "@/assets/looks/euphoria.jpg";
import redCarpet from "@/assets/looks/red-carpet.jpg";
import bronzed from "@/assets/looks/bronzed.jpg";
import doll from "@/assets/looks/doll.jpg";

/**
 * Every portrait on the site was generated with Higgsfield AI
 * (Soul 2.0 for the looks; the "after" is a Seedream 5.5 makeup edit of the
 * "before" photo, the same kind of glow-up the app makes from a selfie).
 */

export interface Look {
  slug: string;
  name: string;
  line: string;
  tags: string[];
  image: StaticImageData;
}

export const LOOKS: Look[] = [
  { slug: "soft-glam", name: "Soft Glam", line: "Blurred bronze, glossy nude. Expensive, effortless.", tags: ["bronze smoke", "nude gloss"], image: softGlam },
  { slug: "siren-eyes", name: "Siren Eyes", line: "Snatched liner, berry lip. Main-character energy.", tags: ["sharp wing", "berry lip"], image: sirenEyes },
  { slug: "glazed-skin", name: "Glazed", line: "Glass skin, lip oil, brushed-up brows.", tags: ["dewy", "clean girl"], image: glazedSkin },
  { slug: "y2k-frost", name: "Y2K Frost", line: "Icy shimmer, frosted gloss, butterfly clips.", tags: ["shimmer", "frost gloss"], image: y2kFrost },
  { slug: "euphoria", name: "Euphoria", line: "Neon liner, gems and glitter. For the plot.", tags: ["graphic liner", "gems"], image: euphoria },
  { slug: "red-carpet", name: "Red Carpet", line: "A crisp red lip and a wing that means business.", tags: ["red lip", "classic wing"], image: redCarpet },
  { slug: "bronzed", name: "Bronzed Goddess", line: "Sun-kissed everything, molten gold lids.", tags: ["bronzer", "gold lids"], image: bronzed },
  { slug: "doll", name: "Doll", line: "Strawberry blush, puppy liner, glitter tears.", tags: ["blush", "under-eye glitter"], image: doll },
];

export const HERO_IMAGE = hero;
export const BEFORE_IMAGE = before;
export const AFTER_IMAGE = after;

/** Looks that cycle on the phone in the hero. */
export const PHONE_LOOKS: { name: string; match: number; image: StaticImageData }[] = [
  { name: "Soft Siren", match: 98, image: hero },
  { name: "Siren Eyes", match: 96, image: sirenEyes },
  { name: "Glazed", match: 99, image: glazedSkin },
  { name: "Bronzed Goddess", match: 97, image: bronzed },
];
