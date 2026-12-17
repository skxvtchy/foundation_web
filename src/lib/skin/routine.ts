/**
 * Builds a simple AM/PM routine from the skin check, skin type and focus areas.
 *
 * Rules (the boring, dermatologist-approved kind):
 * - SPF every morning, no exceptions.
 * - One strong active at a time, introduced slowly. A retinoid is PM only and
 *   never on the same night as an acid exfoliant (we only ever pick one).
 * - Dry or sensitive skin gets a gentle cleanser and ceramide moisturizer;
 *   sensitive skin skips retinoids, acids and vitamin C to start.
 * - Niacinamide or azelaic acid for redness and oil, BHA for blemishes and
 *   shine, vitamin C in the morning for dullness and uneven tone.
 */
import type { MetricKey } from "./analyze";
import { SKIN_PRODUCTS, type Active, type Concern, type SkinProduct, type SkinType, type Step } from "./products";

export interface RoutineStep {
  step: Step;
  /** Short title like "Cleanse". */
  title: string;
  product: SkinProduct;
  /** Why it's in your routine, one friendly line. */
  why: string;
  /** How often to use it. */
  howOften: string;
  /** Other good picks; one may be flagged as the budget pick. */
  alternatives: { product: SkinProduct; budget: boolean }[];
  /** Extra care note (e.g. pregnancy caution for retinoids). */
  caution?: string;
}

export interface Routine {
  am: RoutineStep[];
  pm: RoutineStep[];
  skinType: SkinType;
  /** Concerns the routine targets, most important first. */
  targets: Concern[];
  tips: string[];
  disclaimer: string;
}

export interface RoutineInput {
  scores: Record<MetricKey, number>;
  skinType: SkinType;
  /** Onboarding focus areas (darkCircles, redness, unevenTone, blemishes, shine, dullness…). */
  focusAreas?: string[];
}

export const CONCERN_LABEL: Record<Concern, string> = {
  redness: "Redness",
  blemishes: "Breakouts",
  shine: "Oil & shine",
  texture: "Texture",
  unevenTone: "Uneven tone",
  dullness: "Dullness",
  darkCircles: "Dark circles",
  dryness: "Dryness",
  sensitivity: "Sensitivity",
};

const METRIC_CONCERN: Record<MetricKey, Concern> = {
  evenness: "unevenTone",
  redness: "redness",
  shine: "shine",
  texture: "texture",
  underEye: "darkCircles",
  glow: "dullness",
};

const STEP_TITLE: Record<Step, string> = {
  cleanser: "Cleanse",
  toner: "Hydrate",
  serum: "Serum",
  treatment: "Treat",
  exfoliant: "Exfoliate",
  eye: "Eyes",
  moisturizer: "Moisturize",
  sunscreen: "Protect",
  mask: "Weekly treat",
};

/** How much each concern matters for this person (0–100ish). */
export function concernNeeds(input: RoutineInput): Record<Concern, number> {
  const need = {} as Record<Concern, number>;
  for (const c of Object.keys(CONCERN_LABEL) as Concern[]) need[c] = 0;
  for (const [m, c] of Object.entries(METRIC_CONCERN) as [MetricKey, Concern][]) need[c] = Math.max(0, 100 - input.scores[m]);
  // We can't see individual breakouts reliably in a photo; texture is the nearest clue.
  need.blemishes = need.texture * 0.6;
  for (const f of input.focusAreas ?? []) if (f in need) need[f as Concern] += 25;
  const t = input.skinType;
  if (t === "dry") need.dryness += 45;
  if (t === "sensitive") {
    need.sensitivity += 50;
    need.redness += 5;
  }
  if (t === "oily") need.shine += 12;
  if (t === "combination") need.shine += 6;
  return need;
}

const suits = (p: SkinProduct, t: SkinType) => p.types.length === 0 || p.types.includes(t);
const timeOk = (p: SkinProduct, time: "am" | "pm") => p.when === "both" || p.when === time;

function rank(products: SkinProduct[], need: Record<Concern, number>): SkinProduct[] {
  const score = (p: SkinProduct) => p.concerns.reduce((s, c) => s + need[c], 0) / Math.sqrt(p.concerns.length) + (p.tier === 1 ? 4 : 0);
  return products.slice().sort((a, b) => score(b) - score(a));
}

function pick(
  step: Step,
  time: "am" | "pm",
  t: SkinType,
  need: Record<Concern, number>,
  filter: (p: SkinProduct) => boolean = () => true,
): { product: SkinProduct; alternatives: RoutineStep["alternatives"] } | null {
  let pool = SKIN_PRODUCTS.filter((p) => p.step === step && timeOk(p, time) && filter(p));
  const fitting = pool.filter((p) => suits(p, t));
  if (fitting.length) pool = fitting;
  if (!pool.length) return null;
  const [product, ...rest] = rank(pool, need);
  const alts = rest.slice(0, 3);
  // Make sure there's a budget option when the main pick isn't one.
  if (product.tier > 1 && !alts.some((p) => p.tier === 1)) {
    const cheap = rest.find((p) => p.tier === 1);
    if (cheap) alts.splice(alts.length >= 3 ? 2 : alts.length, 1, cheap);
  }
  const cheapest = Math.min(...alts.map((a) => a.tier));
  let flagged = false;
  return {
    product,
    alternatives: alts.map((a) => {
      const budget = !flagged && a.tier === 1 && a.tier === cheapest && product.tier > 1;
      if (budget) flagged = true;
      return { product: a, budget };
    }),
  };
}

const PREGNANCY = "Retinoids aren't recommended if you're pregnant, trying to be, or breastfeeding — check with your doctor first.";

/** The one PM active, chosen for the most important concern. */
function chooseActive(t: SkinType, need: Record<Concern, number>): { active: Active; concern: Concern } | null {
  const sensitive = t === "sensitive";
  const candidates: Concern[] = ["blemishes", "shine", "texture", "unevenTone", "redness", "dullness"];
  const ranked = candidates.filter((c) => need[c] >= 18).sort((a, b) => need[b] - need[a]);
  const top = ranked[0];
  if (!top) return null;
  const map: Record<string, Active> = sensitive
    ? { blemishes: "azelaic", shine: "azelaic", texture: "azelaic", unevenTone: "azelaic", redness: "azelaic", dullness: "azelaic" }
    : {
        blemishes: "retinoid",
        shine: t === "dry" ? "azelaic" : "bha",
        texture: t === "dry" ? "aha" : "retinoid",
        unevenTone: "azelaic",
        redness: "azelaic",
        dullness: "aha",
      };
  return { active: map[top], concern: top };
}

const ACTIVE_HOW: Record<Active, string> = {
  retinoid: "2 nights a week for 2 weeks, then every other night if your skin's happy",
  bha: "2–3 nights a week to start",
  aha: "2 nights a week to start",
  bpo: "Every other night to start",
  azelaic: "Every other night for 2 weeks, then nightly",
  vitc: "Every morning",
  niacinamide: "Every morning",
};

const ACTIVE_WHY: Record<Active, (c: Concern) => string> = {
  retinoid: (c) =>
    c === "blemishes"
      ? "The gold standard for clearing and preventing breakouts — it keeps pores from clogging."
      : "Speeds up skin renewal so texture smooths out and marks fade.",
  bha: () => "Salicylic acid gets inside pores to clear oil and blackheads.",
  aha: () => "A gentle acid that lifts dull, dry surface cells for brighter, smoother skin.",
  bpo: () => "Kills the bacteria behind breakouts.",
  azelaic: (c) =>
    c === "redness" ? "Calms redness and bumps, and is gentle enough for reactive skin." : "Fades marks and evens tone, gently.",
  vitc: () => "An antioxidant that brightens and evens tone, and boosts your SPF's protection.",
  niacinamide: () => "Balances oil, calms redness and tightens the look of pores.",
};

/** Build the routine. Pure and deterministic, so it's easy to test. */
export function buildRoutine(input: RoutineInput): Routine {
  const t = input.skinType;
  const need = concernNeeds(input);
  const sensitive = t === "sensitive";
  const dryish = t === "dry" || sensitive;
  const pmActive = chooseActive(t, need);

  const targets = (Object.keys(need) as Concern[])
    .filter((c) => need[c] >= 18)
    .sort((a, b) => need[b] - need[a])
    .slice(0, 3);

  const noActive = (p: SkinProduct) => !p.active;
  const am: RoutineStep[] = [];
  const pm: RoutineStep[] = [];
  const add = (list: RoutineStep[], step: Step, chosen: ReturnType<typeof pick>, why: string, howOften: string, caution?: string) => {
    if (chosen) list.push({ step, title: STEP_TITLE[step], ...chosen, why, howOften, caution: caution ?? chosen.product.note });
  };

  // --- AM ---------------------------------------------------------------------
  add(
    am,
    "cleanser",
    pick("cleanser", "am", t, need, noActive),
    dryish ? "A gentle, creamy wash that cleans without stripping your barrier." : "Clears overnight oil so the rest of your routine sinks in.",
    dryish ? "Every morning (or just rinse with water if your skin feels tight)" : "Every morning",
  );

  const wantsVitC = !sensitive && (need.dullness >= 18 || need.unevenTone >= 18) && need.dullness + need.unevenTone >= need.shine + need.redness;
  const wantsNiacinamide = !sensitive && (need.shine >= 18 || need.redness >= 18 || need.blemishes >= 18) && t !== "dry";
  if (wantsVitC) {
    add(am, "serum", pick("serum", "am", t, need, (p) => p.active === "vitc"), ACTIVE_WHY.vitc("dullness"), "Every morning (every other morning for the first week)");
  } else if (wantsNiacinamide) {
    add(am, "serum", pick("serum", "am", t, need, (p) => p.active === "niacinamide"), ACTIVE_WHY.niacinamide("shine"), "Every morning");
  } else if (dryish) {
    add(am, "serum", pick("serum", "am", t, need, (p) => !p.active && p.concerns.includes("dryness")), "Hyaluronic acid pulls water into your skin. Apply on damp skin.", "Every morning");
  }

  // One eye cream is plenty: caffeine in the morning, or a richer cream at night for dry skin.
  const eyeAm = need.darkCircles >= 30 && !dryish;
  const eyePm = need.darkCircles >= 30 && dryish;
  if (eyeAm) {
    add(am, "eye", pick("eye", "am", t, need), "Caffeine helps de-puff and brighten under-eyes a little. Tap on with your ring finger.", "Every morning");
  }

  add(
    am,
    "moisturizer",
    pick("moisturizer", "am", t, need),
    t === "oily" || t === "combination"
      ? "Even oily skin needs water — a light gel keeps it balanced so it makes less oil."
      : "Locks in hydration and supports your skin barrier.",
    "Every morning",
  );

  add(
    am,
    "sunscreen",
    pick("sunscreen", "am", t, need),
    "The #1 glow-up step: it prevents dark marks, redness and early lines. Two finger-lengths for face and neck.",
    "Every single morning, even when it's cloudy. Reapply if you're outside.",
  );

  // --- PM ---------------------------------------------------------------------
  add(
    pm,
    "cleanser",
    pick("cleanser", "pm", t, need, noActive),
    "Washes off sunscreen, makeup and the day. Double-cleanse with a balm first if you wore heavy makeup.",
    "Every night",
  );

  if (dryish) {
    add(pm, "toner", pick("toner", "pm", t, need), "A watery hydrating layer that soothes and preps skin.", "Every night");
  }

  if (pmActive) {
    const step: Step = pmActive.active === "bha" || pmActive.active === "aha" ? "exfoliant" : "treatment";
    const chosen = pick(step, "pm", t, need, (p) => p.active === pmActive.active);
    add(
      pm,
      step,
      chosen,
      ACTIVE_WHY[pmActive.active](pmActive.concern),
      `${ACTIVE_HOW[pmActive.active]}. On off nights, just cleanse and moisturize.`,
      pmActive.active === "retinoid"
        ? `${PREGNANCY} Don't use it on the same night as an acid exfoliant.`
        : pmActive.active === "bha" || pmActive.active === "aha"
          ? "Don't layer with a retinoid on the same night. Your SPF matters even more now."
          : chosen?.product.note,
    );
  }

  if (eyePm) {
    add(pm, "eye", pick("eye", "pm", t, need), "Ceramides keep the thin under-eye skin cushioned overnight.", "Every night");
  }

  add(
    pm,
    "moisturizer",
    pick("moisturizer", "pm", t, need),
    dryish ? "Ceramides repair your barrier while you sleep." : "Keeps skin comfy, especially on nights you use an active.",
    "Every night",
  );

  if (pm.length < 6) {
    const oily = t === "oily" || (t === "combination" && need.shine >= 25);
    const mask = pick("mask", "pm", t, need, (p) =>
      oily ? p.concerns.includes("shine") : dryish || need.dryness + need.dullness > 30 ? p.concerns.includes("dryness") : p.concerns.includes("dullness"),
    );
    add(
      pm,
      "mask",
      mask,
      oily ? "A clay mask soaks up oil and leaves pores looking cleaner." : "An overnight hydration boost — you wake up plump and glowy.",
      "1–2 times a week, on a night without your active",
    );
  }

  const tips = [
    "Patch test anything new on your jaw for 2–3 days first.",
    "Add one new product at a time, about every 2 weeks, so you know what's working.",
    "Give it 4–6 weeks — skin renews slowly, and early tingling usually settles.",
    "Stinging, peeling or burning? Pause the active, go back to cleanser + moisturizer + SPF, then restart slower.",
    "See a dermatologist for painful or persistent acne, sudden changes, a mole that changes, or anything you're worried about.",
  ];
  if (pmActive?.active === "retinoid") tips.splice(3, 0, PREGNANCY);

  return {
    am,
    pm,
    skinType: t,
    targets,
    tips,
    disclaimer:
      "This is friendly guidance from a photo, not medical advice. Your skin is unique — if something doesn't feel right, a dermatologist is your best friend.",
  };
}
