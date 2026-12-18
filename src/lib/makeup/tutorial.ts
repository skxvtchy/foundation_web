import { LAYER_ORDER, TYPES, type AppliedProduct, type Layers, type Product, type ProductType } from "./catalog";
import { howToApply } from "./glowup";

/** Skincare prep before any makeup. No product layer; links to the Skin tab. */
export interface PrepStep {
  kind: "prep";
  title: string;
  how: string;
  tip: string;
  /** Always empty: prep is skincare, nothing is painted. */
  cumulativeLayers: Layers;
}

export interface MakeupStep {
  kind: "makeup";
  /** 1-based makeup step number (prep doesn't count). */
  number: number;
  type: ProductType;
  product: Product;
  applied: AppliedProduct;
  /** "Step 3 · Blush" */
  title: string;
  how: string;
  tip: string;
  /** Every makeup layer up to and including this step. */
  cumulativeLayers: Layers;
}

export type TutorialStep = PrepStep | MakeupStep;

/** One short pro tip per product type. */
export const TIPS: Record<ProductType, string> = {
  foundation: "Less is more. A thin layer looks like skin, and you can always add a second one where you need it.",
  concealer: "Use a shade a touch lighter than your foundation under the eyes, and the exact match on spots.",
  contour: "Blend until you can't tell where it starts. If you can see a line, keep blending.",
  blush: "Tap off the excess on the back of your hand before it touches your cheek.",
  highlighter: "Tap, don't swipe. A little goes a long way, especially in daylight.",
  brows: "Step back from the mirror: brows are sisters, not twins.",
  eyeshadow: "Tap off excess before it goes on your lid so it doesn't fall onto your cheeks.",
  eyeliner: "Rest your elbow on the table for a steady hand, and work in short strokes.",
  mascara: "Wiggle at the roots, then sweep. Hold the wand upright for your lower lashes.",
  lipliner: "Match your liner to your lipstick or your natural lip colour, never darker than both.",
  lipstick: "Blot on a tissue and apply a second coat. It lasts twice as long.",
  gloss: "Keep it to the centre of your lips for a fuller-looking pout.",
};

/**
 * The order you'd actually put the products on. Same as the paint order
 * (LAYER_ORDER) except lip liner goes on before lipstick.
 */
export const TUTORIAL_ORDER: ProductType[] = (() => {
  const order: ProductType[] = LAYER_ORDER.filter((t) => t !== "lipliner");
  order.splice(order.indexOf("lipstick"), 0, "lipliner");
  return order;
})();

export const PREP_STEP: PrepStep = {
  kind: "prep",
  title: "Prep · Skincare first",
  how: "Wash your face with a gentle cleanser and pat it dry. Smooth on a moisturiser and give it a minute to sink in. In the daytime, finish with SPF 30 or higher. Makeup goes on smoother and lasts longer on happy, hydrated skin.",
  tip: "Wait 2 minutes after SPF before foundation so it doesn't pill.",
  cumulativeLayers: {},
};

/**
 * Turn a look into ordered, plain-language tutorial steps. Layers that are
 * hidden, empty or whose product isn't known are left out.
 */
export function buildTutorial(
  layers: Layers,
  productMap: Map<string, Product>,
  { prep = true }: { prep?: boolean } = {},
): TutorialStep[] {
  const steps: TutorialStep[] = prep ? [PREP_STEP] : [];
  const cumulative: Layers = {};
  let n = 0;
  for (const type of TUTORIAL_ORDER) {
    const applied = layers[type];
    if (!applied || !applied.visible || applied.intensity <= 0) continue;
    const product = productMap.get(applied.productId);
    if (!product) continue;
    cumulative[type] = applied;
    n += 1;
    steps.push({
      kind: "makeup",
      number: n,
      type,
      product,
      applied,
      title: `Step ${n} · ${TYPES[type].label}`,
      how: howToApply(type, applied.style),
      tip: TIPS[type],
      cumulativeLayers: { ...cumulative },
    });
  }
  return steps;
}

/** Number of makeup (non-prep) steps. */
export const makeupStepCount = (steps: TutorialStep[]) => steps.filter((s) => s.kind === "makeup").length;
