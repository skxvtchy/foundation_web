export type ProductType =
  | "foundation"
  | "concealer"
  | "contour"
  | "blush"
  | "highlighter"
  | "brows"
  | "eyeshadow"
  | "eyeliner"
  | "mascara"
  | "lipliner"
  | "lipstick"
  | "gloss";

export type Finish = "matte" | "satin" | "dewy" | "gloss" | "shimmer" | "metallic";

export interface Product {
  id: string;
  type: ProductType;
  /** Shade name, e.g. "Ruby Woo". */
  name: string;
  /** Brand, e.g. "MAC". Absent for products the user added. */
  brand?: string;
  /** Product line, e.g. "Retro Matte Lipstick". */
  line?: string;
  /** Hex colour, e.g. "#c0392b". */
  shade: string;
  finish: Finish;
  /** Foundation & concealer: skin undertone the shade is made for. */
  undertone?: "cool" | "neutral" | "warm";
  custom?: boolean;
}

export interface StyleOption {
  id: string;
  label: string;
}

export interface TypeInfo {
  type: ProductType;
  label: string;
  category: Category;
  blurb: string;
  defaultIntensity: number;
  styles?: StyleOption[];
  finishes: Finish[];
}

export type Category = "face" | "eyes" | "lips";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "face", label: "Face" },
  { id: "eyes", label: "Eyes" },
  { id: "lips", label: "Lips" },
];

/** Bottom-to-top order in which layers are painted. */
export const LAYER_ORDER: ProductType[] = [
  "foundation",
  "concealer",
  "contour",
  "blush",
  "highlighter",
  "brows",
  "eyeshadow",
  "eyeliner",
  "mascara",
  "lipstick",
  "lipliner",
  "gloss",
];

export const TYPES: Record<ProductType, TypeInfo> = {
  foundation: {
    type: "foundation",
    label: "Foundation",
    category: "face",
    blurb: "Evens tone and softens texture",
    defaultIntensity: 0.55,
    finishes: ["matte", "satin", "dewy"],
  },
  concealer: {
    type: "concealer",
    label: "Concealer",
    category: "face",
    blurb: "Brightens under the eyes",
    defaultIntensity: 0.55,
    finishes: ["matte", "satin"],
  },
  contour: {
    type: "contour",
    label: "Contour",
    category: "face",
    blurb: "Sculpts cheekbones, temples and jaw",
    defaultIntensity: 0.5,
    styles: [
      { id: "sculpt", label: "Sculpt" },
      { id: "soft", label: "Cheeks only" },
    ],
    finishes: ["matte", "satin"],
  },
  blush: {
    type: "blush",
    label: "Blush",
    category: "face",
    blurb: "A flush of colour on the cheeks",
    defaultIntensity: 0.5,
    styles: [
      { id: "apples", label: "Apples" },
      { id: "lifted", label: "Lifted" },
      { id: "draped", label: "Draped" },
    ],
    finishes: ["matte", "satin", "shimmer"],
  },
  highlighter: {
    type: "highlighter",
    label: "Highlighter",
    category: "face",
    blurb: "Light on the high points",
    defaultIntensity: 0.6,
    styles: [
      { id: "cheeks", label: "Cheekbones" },
      { id: "strobe", label: "Full strobe" },
    ],
    finishes: ["shimmer", "metallic", "satin"],
  },
  brows: {
    type: "brows",
    label: "Brows",
    category: "eyes",
    blurb: "Fills and defines the brows",
    defaultIntensity: 0.55,
    finishes: ["matte"],
  },
  eyeshadow: {
    type: "eyeshadow",
    label: "Eyeshadow",
    category: "eyes",
    blurb: "Colour across the lid",
    defaultIntensity: 0.6,
    styles: [
      { id: "lid", label: "Soft lid" },
      { id: "smoky", label: "Smoky" },
      { id: "extended", label: "Winged" },
    ],
    finishes: ["matte", "satin", "shimmer", "metallic"],
  },
  eyeliner: {
    type: "eyeliner",
    label: "Eyeliner",
    category: "eyes",
    blurb: "Defines the lash line",
    defaultIntensity: 0.85,
    styles: [
      { id: "tight", label: "Tightline" },
      { id: "classic", label: "Classic" },
      { id: "wing", label: "Winged" },
      { id: "cat", label: "Cat eye" },
    ],
    finishes: ["matte", "gloss"],
  },
  mascara: {
    type: "mascara",
    label: "Mascara",
    category: "eyes",
    blurb: "Lengthens and darkens lashes",
    defaultIntensity: 0.8,
    styles: [
      { id: "natural", label: "Natural" },
      { id: "volume", label: "Volume" },
      { id: "dramatic", label: "Dramatic" },
    ],
    finishes: ["matte"],
  },
  lipliner: {
    type: "lipliner",
    label: "Lip liner",
    category: "lips",
    blurb: "Defines and shapes the lip line",
    defaultIntensity: 0.55,
    finishes: ["matte"],
  },
  lipstick: {
    type: "lipstick",
    label: "Lipstick",
    category: "lips",
    blurb: "Colour for the lips",
    defaultIntensity: 0.75,
    finishes: ["matte", "satin", "gloss", "shimmer", "metallic"],
  },
  gloss: {
    type: "gloss",
    label: "Gloss",
    category: "lips",
    blurb: "A glassy top coat",
    defaultIntensity: 0.6,
    finishes: ["gloss", "shimmer"],
  },
};

/** Stable id for a product: survives reordering, so saved looks keep working. */
export const productId = (type: ProductType, line: string, shade: string) =>
  `${type}:${slug(line)}:${slug(shade)}`;

function slug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

interface LineDef {
  type: ProductType;
  brand: string;
  line: string;
  finish: Finish;
  /** [shade name, approximate hex, finish override?, undertone?] */
  shades: [string, string, Finish?, Product["undertone"]?][];
}

/*
 * Real products people can buy. Hex values are our best approximations of
 * each shade as it looks on skin (not official brand data), so the UI says so.
 */
const LINES: LineDef[] = [
  // ---- Foundation -----------------------------------------------------------
  {
    type: "foundation",
    brand: "Fenty Beauty",
    line: "Pro Filt'r Soft Matte Foundation",
    finish: "matte",
    shades: [
      ["110", "#f1d6c0"],
      ["150", "#e9c4a2"],
      ["185", "#e2b892"],
      ["220", "#d9ab86"],
      ["240", "#d1a074"],
      ["290", "#c08a63"],
      ["330", "#b07851"],
      ["360", "#a26a48"],
      ["385", "#94603f"],
      ["420", "#7e4f35"],
      ["445", "#6a412c"],
      ["470", "#573423"],
      ["498", "#3e271c"],
    ],
  },
  {
    type: "foundation",
    brand: "Estée Lauder",
    line: "Double Wear Stay-in-Place Foundation",
    finish: "matte",
    shades: [
      ["1C1 Cool Bone", "#f0d9c6", undefined, "cool"],
      ["1N1 Ivory Nude", "#eed3b8", undefined, "neutral"],
      ["1W2 Sand", "#e7c9a5", undefined, "warm"],
      ["2C0 Cool Vanilla", "#e6c6ad", undefined, "cool"],
      ["2W1 Dawn", "#dfba94", undefined, "warm"],
      ["3N1 Ivory Beige", "#d8b08b", undefined, "neutral"],
      ["3W1 Tawny", "#cfa278", undefined, "warm"],
      ["4N1 Shell Beige", "#c8996f", undefined, "neutral"],
      ["4W1 Honey Bronze", "#b98558", undefined, "warm"],
      ["5W1 Bronze", "#a87549", undefined, "warm"],
      ["6W1 Sandalwood", "#8e5d3b", undefined, "warm"],
      ["8N1 Espresso", "#4e3121", undefined, "neutral"],
    ],
  },
  {
    type: "foundation",
    brand: "Armani Beauty",
    line: "Luminous Silk Foundation",
    finish: "dewy",
    shades: [
      ["2", "#f0d8c5"],
      ["4", "#e6c3a3"],
      ["5.5", "#dcb28d"],
      ["7", "#c79a72"],
      ["9", "#a8754f"],
      ["11", "#7d5036"],
    ],
  },
  {
    type: "foundation",
    brand: "Maybelline",
    line: "Fit Me Matte + Poreless Foundation",
    finish: "matte",
    shades: [
      ["110 Porcelain", "#f0d8c4"],
      ["120 Classic Ivory", "#ecd0b2"],
      ["128 Warm Nude", "#e4c19c"],
      ["220 Natural Beige", "#d9b18a"],
      ["310 Sun Beige", "#c99a6c"],
      ["330 Toffee", "#b17f55"],
      ["355 Coconut", "#93623f"],
    ],
  },

  // ---- Concealer ------------------------------------------------------------
  {
    type: "concealer",
    brand: "NARS",
    line: "Radiant Creamy Concealer",
    finish: "satin",
    shades: [
      ["Chantilly", "#f3dccb"],
      ["Vanilla", "#efd2b5"],
      ["Custard", "#e7c19c"],
      ["Honey", "#d6a87b"],
      ["Ginger", "#c79265"],
      ["Caramel", "#b57e54"],
      ["Amande", "#9a6440"],
      ["Café", "#6f4630"],
    ],
  },
  {
    type: "concealer",
    brand: "Maybelline",
    line: "Instant Age Rewind Eraser Concealer",
    finish: "satin",
    shades: [
      ["110 Fair", "#f0d6c0"],
      ["120 Light", "#e9c9a7"],
      ["130 Medium", "#d9b18a"],
      ["140 Honey", "#c99a6c"],
    ],
  },

  // ---- Contour & bronzer ----------------------------------------------------
  {
    type: "contour",
    brand: "Benefit",
    line: "Hoola Matte Bronzer",
    finish: "matte",
    shades: [
      ["Hoola Lite", "#b48b6c"],
      ["Hoola", "#a07255"],
      ["Hoola Caramel", "#8a5c40"],
      ["Hoola Toasted", "#6b4330"],
    ],
  },
  {
    type: "contour",
    brand: "Charlotte Tilbury",
    line: "Hollywood Contour Wand",
    finish: "satin",
    shades: [
      ["Fair/Medium", "#9d7a65"],
      ["Medium/Dark", "#7a5644"],
    ],
  },

  // ---- Blush ----------------------------------------------------------------
  {
    type: "blush",
    brand: "NARS",
    line: "Blush",
    finish: "matte",
    shades: [
      ["Orgasm", "#e8968a", "shimmer"],
      ["Deep Throat", "#e7a3a2", "shimmer"],
      ["Sex Appeal", "#e7a58f", "satin"],
      ["Dolce Vita", "#c07a7c"],
      ["Exhibit A", "#d2463c"],
      ["Taj Mahal", "#d77a4c", "shimmer"],
    ],
  },
  {
    type: "blush",
    brand: "Rare Beauty",
    line: "Soft Pinch Liquid Blush",
    finish: "satin",
    shades: [
      ["Joy", "#e08a6e"],
      ["Hope", "#c98483"],
      ["Bliss", "#dc8e8d"],
    ],
  },
  {
    type: "blush",
    brand: "Clinique",
    line: "Cheek Pop",
    finish: "satin",
    shades: [
      ["Nude Pop", "#d9a090"],
      ["Peach Pop", "#f0a08a"],
      ["Ginger Pop", "#e5806a"],
      ["Pink Pop", "#ee8aa3"],
      ["Berry Pop", "#c8486e"],
      ["Plum Pop", "#a04a6a"],
    ],
  },

  // ---- Highlighter ----------------------------------------------------------
  {
    type: "highlighter",
    brand: "Becca",
    line: "Shimmering Skin Perfector",
    finish: "shimmer",
    shades: [
      ["Moonstone", "#f5e6d2"],
      ["Opal", "#f2d7c4"],
      ["Champagne Pop", "#f3d8b8"],
      ["Rose Gold", "#eab6a0"],
      ["Topaz", "#e1b37e"],
    ],
  },
  {
    type: "highlighter",
    brand: "Fenty Beauty",
    line: "Killawatt Freestyle Highlighter",
    finish: "metallic",
    shades: [["Trophy Wife", "#e6c06a"]],
  },

  // ---- Brows ----------------------------------------------------------------
  {
    type: "brows",
    brand: "Anastasia Beverly Hills",
    line: "Brow Wiz",
    finish: "matte",
    shades: [
      ["Blonde", "#a58a6a"],
      ["Taupe", "#7f6a5c"],
      ["Auburn", "#7b4a35"],
      ["Soft Brown", "#6a5141"],
      ["Medium Brown", "#5a4232"],
      ["Granite", "#4e4a48"],
      ["Dark Brown", "#44322a"],
      ["Chocolate", "#3b2a22"],
      ["Ebony", "#22191a"],
    ],
  },

  // ---- Eyeshadow ------------------------------------------------------------
  {
    type: "eyeshadow",
    brand: "Urban Decay",
    line: "Naked Eyeshadow Palette",
    finish: "shimmer",
    shades: [
      ["Virgin", "#f2dcc8"],
      ["Sin", "#d9b9a8"],
      ["Naked", "#b9917a", "matte"],
      ["Sidecar", "#a77c56"],
      ["Buck", "#8f6a4e", "matte"],
      ["Half Baked", "#b98a3e", "metallic"],
      ["Toasted", "#a0705f"],
      ["Smog", "#7c5537"],
      ["Darkhorse", "#5b4230"],
      ["Hustle", "#5a4446"],
      ["Gunmetal", "#5c5a5c", "metallic"],
      ["Creep", "#2b2626"],
    ],
  },
  {
    type: "eyeshadow",
    brand: "MAC",
    line: "Eye Shadow",
    finish: "satin",
    shades: [
      ["Satin Taupe", "#7e6d66", "shimmer"],
      ["Woodwinked", "#a37542", "metallic"],
      ["Cranberry", "#8b3a3f", "shimmer"],
      ["Carbon", "#1e1c1d", "matte"],
    ],
  },

  // ---- Eyeliner -------------------------------------------------------------
  {
    type: "eyeliner",
    brand: "Stila",
    line: "Stay All Day Waterproof Liquid Eye Liner",
    finish: "matte",
    shades: [["Intense Black", "#0f0e10"]],
  },
  {
    type: "eyeliner",
    brand: "KVD Beauty",
    line: "Tattoo Liner",
    finish: "matte",
    shades: [
      ["Trooper Black", "#0b0a0c"],
      ["Mad Max Brown", "#3b2519"],
    ],
  },
  {
    type: "eyeliner",
    brand: "Urban Decay",
    line: "24/7 Glide-On Eye Pencil",
    finish: "matte",
    shades: [["Perversion", "#111012"]],
  },

  // ---- Mascara --------------------------------------------------------------
  {
    type: "mascara",
    brand: "Maybelline",
    line: "Lash Sensational Mascara",
    finish: "matte",
    shades: [
      ["Very Black", "#0d0b0c"],
      ["Brownish Black", "#2a1d17"],
    ],
  },
  {
    type: "mascara",
    brand: "Too Faced",
    line: "Better Than Sex Mascara",
    finish: "matte",
    shades: [["Black", "#0b0a0b"]],
  },

  // ---- Lip liner ------------------------------------------------------------
  {
    type: "lipliner",
    brand: "MAC",
    line: "Lip Pencil",
    finish: "matte",
    shades: [
      ["Spice", "#a86c5c"],
      ["Whirl", "#8f5a55"],
      ["Soar", "#b36d78"],
      ["Chestnut", "#7a4a3a"],
      ["Cherry", "#a52a35"],
      ["Plum", "#6b2a3a"],
    ],
  },
  {
    type: "lipliner",
    brand: "Charlotte Tilbury",
    line: "Lip Cheat Lip Liner",
    finish: "matte",
    shades: [["Pillow Talk", "#b97c74"]],
  },

  // ---- Lipstick -------------------------------------------------------------
  {
    type: "lipstick",
    brand: "MAC",
    line: "Matte Lipstick",
    finish: "matte",
    shades: [
      ["Velvet Teddy", "#a97462"],
      ["Mehr", "#b26670"],
      ["Whirl", "#93605a"],
      ["Taupe", "#8d5143"],
      ["Chili", "#a1392a"],
      ["Lady Danger", "#d23a2e"],
      ["Ruby Woo", "#a5161f"],
      ["Russian Red", "#9c1b25"],
      ["Diva", "#6a1d29"],
    ],
  },
  {
    type: "lipstick",
    brand: "MAC",
    line: "Satin Lipstick",
    finish: "satin",
    shades: [
      ["Brave", "#b8807a"],
      ["Twig", "#9b6a63"],
    ],
  },
  {
    type: "lipstick",
    brand: "Charlotte Tilbury",
    line: "Matte Revolution Lipstick",
    finish: "matte",
    shades: [
      ["Pillow Talk", "#c08b80"],
      ["Walk of No Shame", "#a24852"],
    ],
  },
  {
    type: "lipstick",
    brand: "Dior",
    line: "Rouge Dior Lipstick",
    finish: "satin",
    shades: [["999", "#b0121f"]],
  },
  {
    type: "lipstick",
    brand: "Fenty Beauty",
    line: "Stunna Lip Paint",
    finish: "matte",
    shades: [["Uncensored", "#b31a21"]],
  },

  // ---- Gloss ----------------------------------------------------------------
  {
    type: "gloss",
    brand: "Fenty Beauty",
    line: "Gloss Bomb Universal Lip Luminizer",
    finish: "gloss",
    shades: [
      ["Glass Slipper", "#f8eeee"],
      ["Fenty Glow", "#d79a86"],
      ["Fu$$y", "#d9879a"],
      ["Diamond Milk", "#f0dcd6", "shimmer"],
    ],
  },
  {
    type: "gloss",
    brand: "NYX Professional Makeup",
    line: "Butter Gloss",
    finish: "gloss",
    shades: [["Crème Brûlée", "#c99780"]],
  },
  {
    type: "gloss",
    brand: "Dior",
    line: "Addict Lip Glow Oil",
    finish: "gloss",
    shades: [["001 Pink", "#e68aa3"]],
  },
];

export const DEFAULT_PRODUCTS: Product[] = LINES.flatMap((l) =>
  l.shades.map(([name, shade, finish, undertone]) => ({
    id: productId(l.type, l.line, name),
    type: l.type,
    name,
    brand: l.brand,
    line: l.line,
    shade,
    finish: finish ?? l.finish,
    undertone,
  })),
);

/** "Brand Line" for display, or "My kit" for the user's own products. */
export const productSource = (p: Product) => (p.brand ? `${p.brand} ${p.line ?? ""}`.trim() : "My kit");
/** "MAC Ruby Woo" style short name. */
export const productLabel = (p: Product) => (p.brand ? `${p.brand} ${p.name}` : p.name);

export interface AppliedProduct {
  productId: string;
  intensity: number;
  visible: boolean;
  style?: string;
}

export type Layers = Partial<Record<ProductType, AppliedProduct>>;

export interface Stroke {
  id: string;
  /** Points in normalised photo coordinates (0..1, y down). */
  points: [number, number][];
  /** Brush diameter as a fraction of face width. */
  size: number;
  softness: number;
  opacity: number;
  color: string;
  finish: Finish;
  erase: boolean;
}

export interface Look {
  layers: Layers;
  strokes: Stroke[];
}

export const EMPTY_LOOK: Look = { layers: {}, strokes: [] };

export interface LookPreset {
  id: string;
  name: string;
  description: string;
  /** Swatch colours shown on the look card. */
  palette: string[];
  /**
   * Product per type, by id. "match" picks the shade that suits the scanned
   * face: the matched foundation, a concealer a touch lighter, or the brow
   * pencil closest to the user's own brows.
   */
  items: Partial<Record<ProductType, { id: string; intensity: number; style?: string }>>;
}

const id = productId;
const MATCH = "match";

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: "everyday",
    name: "Everyday Fresh",
    description: "Even skin, brighter eyes, a healthy flush and a my-lips-but-better nude.",
    palette: ["#d9ab86", "#e08a6e", "#c08b80"],
    items: {
      foundation: { id: MATCH, intensity: 0.5 },
      concealer: { id: MATCH, intensity: 0.55 },
      blush: { id: id("blush", "Soft Pinch Liquid Blush", "Joy"), intensity: 0.4, style: "apples" },
      highlighter: { id: id("highlighter", "Shimmering Skin Perfector", "Champagne Pop"), intensity: 0.35, style: "cheeks" },
      brows: { id: MATCH, intensity: 0.4 },
      mascara: { id: id("mascara", "Lash Sensational Mascara", "Very Black"), intensity: 0.65, style: "natural" },
      lipstick: { id: id("lipstick", "Matte Revolution Lipstick", "Pillow Talk"), intensity: 0.45 },
      gloss: { id: id("gloss", "Gloss Bomb Universal Lip Luminizer", "Fenty Glow"), intensity: 0.35 },
    },
  },
  {
    id: "bare",
    name: "No-Makeup Makeup",
    description: "Skin, but better. A sheer base, groomed brows and clear gloss.",
    palette: ["#d9b18a", "#d9a090", "#f8eeee"],
    items: {
      foundation: { id: MATCH, intensity: 0.35 },
      concealer: { id: MATCH, intensity: 0.45 },
      blush: { id: id("blush", "Cheek Pop", "Nude Pop"), intensity: 0.3, style: "apples" },
      brows: { id: MATCH, intensity: 0.3 },
      mascara: { id: id("mascara", "Lash Sensational Mascara", "Brownish Black"), intensity: 0.5, style: "natural" },
      gloss: { id: id("gloss", "Gloss Bomb Universal Lip Luminizer", "Glass Slipper"), intensity: 0.45 },
    },
  },
  {
    id: "soft-glam",
    name: "Soft Glam",
    description: "Warm brown lids, sculpted cheeks, a soft liner and a rosy nude lip.",
    palette: ["#8f6a4e", "#e8968a", "#93605a"],
    items: {
      foundation: { id: MATCH, intensity: 0.55 },
      concealer: { id: MATCH, intensity: 0.55 },
      contour: { id: id("contour", "Hoola Matte Bronzer", "Hoola"), intensity: 0.45, style: "sculpt" },
      blush: { id: id("blush", "Blush", "Orgasm"), intensity: 0.45, style: "lifted" },
      highlighter: { id: id("highlighter", "Shimmering Skin Perfector", "Champagne Pop"), intensity: 0.5, style: "cheeks" },
      brows: { id: MATCH, intensity: 0.5 },
      eyeshadow: { id: id("eyeshadow", "Naked Eyeshadow Palette", "Buck"), intensity: 0.6, style: "lid" },
      eyeliner: { id: id("eyeliner", "Tattoo Liner", "Mad Max Brown"), intensity: 0.75, style: "classic" },
      mascara: { id: id("mascara", "Better Than Sex Mascara", "Black"), intensity: 0.85, style: "volume" },
      lipliner: { id: id("lipliner", "Lip Pencil", "Whirl"), intensity: 0.45 },
      lipstick: { id: id("lipstick", "Matte Lipstick", "Velvet Teddy"), intensity: 0.65 },
    },
  },
  {
    id: "red-carpet",
    name: "Red Carpet",
    description: "A cat-eye flick and MAC Ruby Woo. Timeless.",
    palette: ["#a5161f", "#0b0a0c", "#f3d8b8"],
    items: {
      foundation: { id: MATCH, intensity: 0.6 },
      concealer: { id: MATCH, intensity: 0.55 },
      contour: { id: id("contour", "Hoola Matte Bronzer", "Hoola Lite"), intensity: 0.35, style: "soft" },
      blush: { id: id("blush", "Blush", "Dolce Vita"), intensity: 0.25, style: "lifted" },
      highlighter: { id: id("highlighter", "Shimmering Skin Perfector", "Champagne Pop"), intensity: 0.45, style: "cheeks" },
      brows: { id: MATCH, intensity: 0.5 },
      eyeliner: { id: id("eyeliner", "Tattoo Liner", "Trooper Black"), intensity: 0.95, style: "cat" },
      mascara: { id: id("mascara", "Better Than Sex Mascara", "Black"), intensity: 0.9, style: "volume" },
      lipliner: { id: id("lipliner", "Lip Pencil", "Cherry"), intensity: 0.55 },
      lipstick: { id: id("lipstick", "Matte Lipstick", "Ruby Woo"), intensity: 0.9 },
    },
  },
  {
    id: "smoky",
    name: "After Dark",
    description: "A smoky Naked eye with a winged liner and a soft nude lip.",
    palette: ["#2b2626", "#5b4230", "#a97462"],
    items: {
      foundation: { id: MATCH, intensity: 0.55 },
      concealer: { id: MATCH, intensity: 0.5 },
      contour: { id: id("contour", "Hoola Matte Bronzer", "Hoola Caramel"), intensity: 0.4, style: "sculpt" },
      highlighter: { id: id("highlighter", "Shimmering Skin Perfector", "Moonstone"), intensity: 0.45, style: "cheeks" },
      brows: { id: MATCH, intensity: 0.55 },
      eyeshadow: { id: id("eyeshadow", "Naked Eyeshadow Palette", "Darkhorse"), intensity: 0.75, style: "smoky" },
      eyeliner: { id: id("eyeliner", "Stay All Day Waterproof Liquid Eye Liner", "Intense Black"), intensity: 0.95, style: "wing" },
      mascara: { id: id("mascara", "Better Than Sex Mascara", "Black"), intensity: 1, style: "dramatic" },
      lipstick: { id: id("lipstick", "Matte Lipstick", "Velvet Teddy"), intensity: 0.55 },
    },
  },
  {
    id: "sunkissed",
    name: "Sunkissed",
    description: "Golden lids, a bronzed glow, Trophy Wife highlight and a glossy lip.",
    palette: ["#b98a3e", "#d77a4c", "#d79a86"],
    items: {
      foundation: { id: MATCH, intensity: 0.4 },
      contour: { id: id("contour", "Hoola Matte Bronzer", "Hoola"), intensity: 0.45, style: "sculpt" },
      blush: { id: id("blush", "Blush", "Taj Mahal"), intensity: 0.4, style: "draped" },
      highlighter: { id: id("highlighter", "Killawatt Freestyle Highlighter", "Trophy Wife"), intensity: 0.5, style: "strobe" },
      eyeshadow: { id: id("eyeshadow", "Naked Eyeshadow Palette", "Half Baked"), intensity: 0.55, style: "lid" },
      mascara: { id: id("mascara", "Lash Sensational Mascara", "Brownish Black"), intensity: 0.75, style: "natural" },
      gloss: { id: id("gloss", "Gloss Bomb Universal Lip Luminizer", "Fenty Glow"), intensity: 0.65 },
    },
  },
  {
    id: "berry",
    name: "Berry Bold",
    description: "Cranberry lids and MAC Diva for a moody evening.",
    palette: ["#8b3a3f", "#6a1d29", "#c8486e"],
    items: {
      foundation: { id: MATCH, intensity: 0.55 },
      concealer: { id: MATCH, intensity: 0.5 },
      contour: { id: id("contour", "Hoola Matte Bronzer", "Hoola"), intensity: 0.35, style: "sculpt" },
      blush: { id: id("blush", "Cheek Pop", "Berry Pop"), intensity: 0.3, style: "lifted" },
      highlighter: { id: id("highlighter", "Shimmering Skin Perfector", "Rose Gold"), intensity: 0.4, style: "cheeks" },
      brows: { id: MATCH, intensity: 0.5 },
      eyeshadow: { id: id("eyeshadow", "Eye Shadow", "Cranberry"), intensity: 0.65, style: "extended" },
      eyeliner: { id: id("eyeliner", "Tattoo Liner", "Trooper Black"), intensity: 0.8, style: "classic" },
      mascara: { id: id("mascara", "Better Than Sex Mascara", "Black"), intensity: 0.9, style: "volume" },
      lipliner: { id: id("lipliner", "Lip Pencil", "Plum"), intensity: 0.55 },
      lipstick: { id: id("lipstick", "Matte Lipstick", "Diva"), intensity: 0.85 },
    },
  },
];

// Fail loudly in development if a preset names a product that doesn't exist.
if (process.env.NODE_ENV !== "production") {
  const ids = new Set(DEFAULT_PRODUCTS.map((p) => p.id));
  for (const look of LOOK_PRESETS)
    for (const item of Object.values(look.items))
      if (item && item.id !== MATCH && !ids.has(item.id)) console.error(`Look "${look.name}" names unknown product ${item.id}`);
}

