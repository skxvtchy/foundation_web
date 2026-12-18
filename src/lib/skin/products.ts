/**
 * Skincare catalog: well-known products that are easy to find on Amazon.
 *
 * No prices or ratings (they change and we don't make them up). `tier` is a
 * rough price band only, used to flag a budget pick: 1 = drugstore,
 * 2 = mid, 3 = splurge.
 */

export type Step =
  | "cleanser"
  | "toner"
  | "serum"
  | "treatment"
  | "exfoliant"
  | "eye"
  | "moisturizer"
  | "sunscreen"
  | "mask";

export type Concern =
  | "redness"
  | "blemishes"
  | "shine"
  | "texture"
  | "unevenTone"
  | "dullness"
  | "darkCircles"
  | "dryness"
  | "sensitivity";

export type SkinType = "dry" | "oily" | "combination" | "normal" | "sensitive";

/** Strong actives that shouldn't be layered together on the same night. */
export type Active = "retinoid" | "bha" | "aha" | "bpo" | "vitc" | "azelaic" | "niacinamide";

export interface SkinProduct {
  id: string;
  brand: string;
  name: string;
  step: Step;
  ingredients: string[];
  concerns: Concern[];
  /** Skin types it suits; empty = all. */
  types: SkinType[];
  when: "am" | "pm" | "both";
  tier: 1 | 2 | 3;
  active?: Active;
  /** Amazon search query (brand + exact product name). */
  query: string;
  /** Short usage note shown with the product, if any. */
  note?: string;
}

type Def = Omit<SkinProduct, "query" | "id"> & { query?: string };

const ALL: SkinType[] = [];

const defs: Def[] = [
  // --- Cleansers -----------------------------------------------------------
  { brand: "CeraVe", name: "Hydrating Facial Cleanser", step: "cleanser", ingredients: ["Ceramides", "Hyaluronic acid"], concerns: ["dryness", "sensitivity"], types: ["dry", "normal", "sensitive"], when: "both", tier: 1 },
  { brand: "CeraVe", name: "Foaming Facial Cleanser", step: "cleanser", ingredients: ["Niacinamide", "Ceramides"], concerns: ["shine", "blemishes"], types: ["oily", "combination", "normal"], when: "both", tier: 1 },
  { brand: "La Roche-Posay", name: "Toleriane Hydrating Gentle Cleanser", step: "cleanser", ingredients: ["Ceramide-3", "Niacinamide", "Prebiotic thermal water"], concerns: ["dryness", "sensitivity", "redness"], types: ["dry", "normal", "sensitive"], when: "both", tier: 2 },
  { brand: "Cetaphil", name: "Gentle Skin Cleanser", step: "cleanser", ingredients: ["Glycerin", "Niacinamide", "Panthenol"], concerns: ["dryness", "sensitivity"], types: ["dry", "normal", "sensitive"], when: "both", tier: 1 },
  { brand: "Vanicream", name: "Gentle Facial Cleanser", step: "cleanser", ingredients: ["Glycerin", "Fragrance-free"], concerns: ["sensitivity", "redness"], types: ["sensitive", "dry", "normal"], when: "both", tier: 1 },
  { brand: "COSRX", name: "Low pH Good Morning Gel Cleanser", step: "cleanser", ingredients: ["Tea tree oil", "BHA (low)"], concerns: ["shine", "blemishes"], types: ["oily", "combination", "normal"], when: "both", tier: 1 },
  { brand: "La Roche-Posay", name: "Effaclar Medicated Gel Cleanser", step: "cleanser", ingredients: ["Salicylic acid 2%"], concerns: ["blemishes", "shine"], types: ["oily", "combination"], when: "pm", tier: 2, active: "bha", note: "Medicated: use it instead of a BHA leave-on, not with one." },
  { brand: "CeraVe", name: "Acne Foaming Cream Cleanser", step: "cleanser", ingredients: ["Benzoyl peroxide 4%", "Ceramides"], concerns: ["blemishes"], types: ["oily", "combination", "normal"], when: "pm", tier: 1, active: "bpo", note: "Benzoyl peroxide can bleach towels and pillowcases — use white ones." },

  // --- Toners & essences ---------------------------------------------------
  { brand: "COSRX", name: "Advanced Snail 96 Mucin Power Essence", step: "toner", ingredients: ["Snail secretion filtrate 96%"], concerns: ["dryness", "dullness", "texture"], types: ALL, when: "both", tier: 1 },
  { brand: "Dear, Klairs", name: "Supple Preparation Facial Toner", step: "toner", ingredients: ["Hyaluronic acid", "Centella", "Beta-glucan"], concerns: ["dryness", "sensitivity", "redness"], types: ALL, when: "both", tier: 2 },

  // --- Serums --------------------------------------------------------------
  { brand: "The Ordinary", name: "Niacinamide 10% + Zinc 1%", step: "serum", ingredients: ["Niacinamide 10%", "Zinc PCA"], concerns: ["shine", "blemishes", "redness", "unevenTone", "texture"], types: ["oily", "combination", "normal"], when: "both", tier: 1, active: "niacinamide" },
  { brand: "Paula's Choice", name: "10% Niacinamide Booster", step: "serum", ingredients: ["Niacinamide 10%", "Vitamin C (low)"], concerns: ["shine", "unevenTone", "texture"], types: ["oily", "combination", "normal"], when: "both", tier: 3, active: "niacinamide" },
  { brand: "The Ordinary", name: "Hyaluronic Acid 2% + B5", step: "serum", ingredients: ["Hyaluronic acid", "Vitamin B5"], concerns: ["dryness", "dullness"], types: ALL, when: "both", tier: 1 },
  { brand: "The Inkey List", name: "Hyaluronic Acid Serum", step: "serum", ingredients: ["Hyaluronic acid", "Matrixyl 3000"], concerns: ["dryness", "dullness"], types: ALL, when: "both", tier: 1 },
  { brand: "TruSkin", name: "Vitamin C Serum", step: "serum", ingredients: ["Vitamin C", "Vitamin E", "Hyaluronic acid"], concerns: ["dullness", "unevenTone"], types: ["normal", "oily", "combination", "dry"], when: "am", tier: 1, active: "vitc", note: "Keep the cap on and out of sunlight; it darkens as it oxidises." },
  { brand: "La Roche-Posay", name: "Pure Vitamin C10 Serum", step: "serum", ingredients: ["Vitamin C 10%", "Salicylic acid", "Neurosensine"], concerns: ["dullness", "unevenTone", "texture"], types: ["normal", "oily", "combination", "dry"], when: "am", tier: 3, active: "vitc" },
  { brand: "Good Molecules", name: "Discoloration Correcting Serum", step: "serum", ingredients: ["Tranexamic acid", "Niacinamide"], concerns: ["unevenTone"], types: ALL, when: "both", tier: 1 },
  { brand: "The Ordinary", name: "Alpha Arbutin 2% + HA", step: "serum", ingredients: ["Alpha arbutin 2%", "Hyaluronic acid"], concerns: ["unevenTone"], types: ALL, when: "both", tier: 1 },

  // --- Treatments ----------------------------------------------------------
  { brand: "The Ordinary", name: "Azelaic Acid Suspension 10%", step: "treatment", ingredients: ["Azelaic acid 10%"], concerns: ["redness", "unevenTone", "blemishes", "sensitivity"], types: ALL, when: "both", tier: 1, active: "azelaic", note: "A mild tingle the first week is normal; stop if it burns." },
  { brand: "Differin", name: "Adapalene Gel 0.1% Acne Treatment", step: "treatment", ingredients: ["Adapalene 0.1% (retinoid)"], concerns: ["blemishes", "texture", "unevenTone"], types: ["oily", "combination", "normal"], when: "pm", tier: 1, active: "retinoid", note: "Pea-size for the whole face. Retinoids aren't for pregnancy or breastfeeding." },
  { brand: "CeraVe", name: "Resurfacing Retinol Serum", step: "treatment", ingredients: ["Encapsulated retinol", "Niacinamide", "Ceramides"], concerns: ["texture", "unevenTone", "blemishes"], types: ["normal", "combination", "oily", "dry"], when: "pm", tier: 1, active: "retinoid", note: "Retinoids aren't for pregnancy or breastfeeding." },
  { brand: "The Ordinary", name: "Retinol 0.5% in Squalane", step: "treatment", ingredients: ["Retinol 0.5%", "Squalane"], concerns: ["texture", "unevenTone"], types: ["normal", "dry", "combination"], when: "pm", tier: 1, active: "retinoid", note: "Retinoids aren't for pregnancy or breastfeeding." },
  { brand: "La Roche-Posay", name: "Effaclar Duo Acne Spot Treatment", step: "treatment", ingredients: ["Benzoyl peroxide 5.5%"], concerns: ["blemishes"], types: ["oily", "combination", "normal"], when: "pm", tier: 2, active: "bpo", note: "Dab on spots only. Can bleach fabric." },
  { brand: "Hero Cosmetics", name: "Mighty Patch Original", step: "treatment", ingredients: ["Hydrocolloid"], concerns: ["blemishes"], types: ALL, when: "pm", tier: 1, query: "Mighty Patch Original pimple patch", note: "Stick on a whitehead overnight. No picking!" },

  // --- Exfoliants ----------------------------------------------------------
  { brand: "Paula's Choice", name: "Skin Perfecting 2% BHA Liquid Exfoliant", step: "exfoliant", ingredients: ["Salicylic acid 2%"], concerns: ["shine", "blemishes", "texture"], types: ["oily", "combination", "normal"], when: "pm", tier: 3, active: "bha" },
  { brand: "COSRX", name: "BHA Blackhead Power Liquid", step: "exfoliant", ingredients: ["Betaine salicylate 4%", "Willow bark water"], concerns: ["shine", "blemishes", "texture"], types: ["oily", "combination", "normal"], when: "pm", tier: 1, active: "bha" },
  { brand: "The Ordinary", name: "Glycolic Acid 7% Exfoliating Toner", step: "exfoliant", ingredients: ["Glycolic acid 7%"], concerns: ["dullness", "texture", "unevenTone"], types: ["normal", "oily", "combination"], when: "pm", tier: 1, active: "aha" },
  { brand: "The Ordinary", name: "Lactic Acid 10% + HA", step: "exfoliant", ingredients: ["Lactic acid 10%", "Hyaluronic acid"], concerns: ["dullness", "texture", "dryness"], types: ["normal", "dry", "combination"], when: "pm", tier: 1, active: "aha" },

  // --- Eye -----------------------------------------------------------------
  { brand: "CeraVe", name: "Eye Repair Cream", step: "eye", ingredients: ["Ceramides", "Niacinamide", "Marine & botanical complex"], concerns: ["darkCircles", "dryness"], types: ALL, when: "both", tier: 1 },
  { brand: "The Inkey List", name: "Caffeine Eye Cream", step: "eye", ingredients: ["Caffeine", "Matrixyl 3000"], concerns: ["darkCircles"], types: ALL, when: "am", tier: 1 },
  { brand: "The Ordinary", name: "Caffeine Solution 5% + EGCG", step: "eye", ingredients: ["Caffeine 5%", "EGCG"], concerns: ["darkCircles"], types: ALL, when: "am", tier: 1 },

  // --- Moisturizers --------------------------------------------------------
  { brand: "CeraVe", name: "Moisturizing Cream", step: "moisturizer", ingredients: ["Ceramides", "Hyaluronic acid", "Petrolatum"], concerns: ["dryness", "sensitivity"], types: ["dry", "sensitive", "normal"], when: "both", tier: 1 },
  { brand: "CeraVe", name: "PM Facial Moisturizing Lotion", step: "moisturizer", ingredients: ["Niacinamide", "Ceramides", "Hyaluronic acid"], concerns: ["redness", "shine", "blemishes"], types: ["oily", "combination", "normal", "sensitive"], when: "pm", tier: 1 },
  { brand: "Neutrogena", name: "Hydro Boost Water Gel", step: "moisturizer", ingredients: ["Hyaluronic acid"], concerns: ["shine", "dullness", "dryness"], types: ["oily", "combination", "normal"], when: "both", tier: 1 },
  { brand: "La Roche-Posay", name: "Toleriane Double Repair Face Moisturizer", step: "moisturizer", ingredients: ["Ceramide-3", "Niacinamide", "Glycerin"], concerns: ["sensitivity", "redness", "dryness"], types: ALL, when: "both", tier: 2 },
  { brand: "Vanicream", name: "Moisturizing Skin Cream", step: "moisturizer", ingredients: ["Petrolatum", "Fragrance-free"], concerns: ["dryness", "sensitivity"], types: ["dry", "sensitive"], when: "both", tier: 1 },
  { brand: "Clinique", name: "Dramatically Different Moisturizing Gel", step: "moisturizer", ingredients: ["Hyaluronic acid", "Cucumber"], concerns: ["shine"], types: ["oily", "combination"], when: "both", tier: 3 },
  { brand: "First Aid Beauty", name: "Ultra Repair Cream", step: "moisturizer", ingredients: ["Colloidal oatmeal", "Shea butter", "Ceramides"], concerns: ["dryness", "redness", "sensitivity"], types: ["dry", "sensitive", "normal"], when: "both", tier: 2 },

  // --- Sunscreen -----------------------------------------------------------
  { brand: "La Roche-Posay", name: "Anthelios Melt-in Milk Sunscreen SPF 60", step: "sunscreen", ingredients: ["Broad-spectrum SPF 60"], concerns: ["unevenTone", "sensitivity"], types: ["dry", "normal", "sensitive"], when: "am", tier: 2 },
  { brand: "EltaMD", name: "UV Clear SPF 46", step: "sunscreen", ingredients: ["Zinc oxide", "Niacinamide"], concerns: ["redness", "blemishes", "sensitivity", "shine"], types: ALL, when: "am", tier: 3 },
  { brand: "Supergoop!", name: "Unseen Sunscreen SPF 40", step: "sunscreen", ingredients: ["Invisible gel", "Broad-spectrum SPF 40"], concerns: ["shine", "unevenTone"], types: ["oily", "combination", "normal"], when: "am", tier: 3, note: "Clear on every skin tone — no white cast." },
  { brand: "CeraVe", name: "AM Facial Moisturizing Lotion SPF 30", step: "sunscreen", ingredients: ["Ceramides", "Niacinamide", "SPF 30"], concerns: ["dryness"], types: ["dry", "normal", "sensitive", "combination"], when: "am", tier: 1 },
  { brand: "Neutrogena", name: "Ultra Sheer Dry-Touch Sunscreen SPF 55", step: "sunscreen", ingredients: ["Broad-spectrum SPF 55"], concerns: ["shine"], types: ["oily", "combination", "normal"], when: "am", tier: 1 },
  { brand: "Black Girl Sunscreen", name: "SPF 30", step: "sunscreen", ingredients: ["Avocado", "Jojoba", "Cacao"], concerns: ["dryness", "unevenTone"], types: ["dry", "normal", "combination"], when: "am", tier: 1, query: "Black Girl Sunscreen SPF 30", note: "Made to leave no white cast on deeper skin." },

  // --- Masks & occlusives --------------------------------------------------
  { brand: "Laneige", name: "Water Sleeping Mask", step: "mask", ingredients: ["Hyaluronic acid", "Squalane", "Probiotic-derived complex"], concerns: ["dryness", "dullness"], types: ALL, when: "pm", tier: 2 },
  { brand: "Aquaphor", name: "Healing Ointment", step: "mask", ingredients: ["Petrolatum", "Panthenol", "Glycerin"], concerns: ["dryness", "sensitivity"], types: ["dry", "sensitive", "normal"], when: "pm", tier: 1, note: "A thin layer as the last step = \"slugging\". Skip on active nights if you're breakout-prone." },
  { brand: "Aztec Secret", name: "Indian Healing Clay", step: "mask", ingredients: ["Bentonite clay"], concerns: ["shine", "blemishes"], types: ["oily", "combination"], when: "pm", tier: 1, note: "Mix with water, 10 minutes max, then moisturize." },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const SKIN_PRODUCTS: SkinProduct[] = defs.map((d) => ({
  ...d,
  id: slug(`${d.brand}-${d.name}`),
  query: d.query ?? `${d.brand} ${d.name}`,
}));

export const productById = (id: string) => SKIN_PRODUCTS.find((p) => p.id === id);

export const productLabel = (p: SkinProduct) => `${p.brand} ${p.name}`;
