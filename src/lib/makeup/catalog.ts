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
  name: string;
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

let seq = 0;
const p = (
  type: ProductType,
  name: string,
  shade: string,
  finish: Finish,
  undertone?: Product["undertone"],
): Product => ({ id: `${type}-${++seq}`, type, name, shade, finish, undertone });

export const DEFAULT_PRODUCTS: Product[] = [
  // Foundation — numbered from fair to deep, letter = undertone.
  p("foundation", "100 Porcelain", "#f3dccb", "satin", "cool"),
  p("foundation", "110 Ivory", "#efd5bb", "satin", "neutral"),
  p("foundation", "120 Shell", "#ebcfae", "satin", "warm"),
  p("foundation", "200 Rose Beige", "#e0b9a0", "satin", "cool"),
  p("foundation", "210 Natural", "#d9b08c", "satin", "neutral"),
  p("foundation", "220 Golden Sand", "#d6a97b", "satin", "warm"),
  p("foundation", "300 Honey", "#c48f64", "satin", "warm"),
  p("foundation", "310 Caramel", "#b67e58", "satin", "neutral"),
  p("foundation", "320 Toffee", "#a86e4c", "satin", "warm"),
  p("foundation", "400 Chestnut", "#8c5a3d", "satin", "neutral"),
  p("foundation", "410 Mahogany", "#734630", "satin", "cool"),
  p("foundation", "420 Espresso", "#5a3624", "satin", "warm"),
  p("foundation", "430 Ebony", "#45291d", "satin", "neutral"),

  p("concealer", "C1 Light", "#f2d8c2", "satin", "neutral"),
  p("concealer", "C2 Light Peach", "#efcca8", "satin", "warm"),
  p("concealer", "C3 Medium", "#dcb08a", "satin", "neutral"),
  p("concealer", "C4 Tan Peach", "#c99868", "satin", "warm"),
  p("concealer", "C5 Deep", "#a5714c", "satin", "neutral"),
  p("concealer", "C6 Rich", "#7a4e35", "satin", "warm"),

  p("contour", "Fawn", "#a7846c", "matte"),
  p("contour", "Taupe", "#8a6f5f", "matte"),
  p("contour", "Cocoa", "#6e4c3a", "matte"),
  p("contour", "Deep Umber", "#4b3024", "matte"),

  p("blush", "Peach Fuzz", "#f2a08a", "matte"),
  p("blush", "Coral Reef", "#f27e6f", "satin"),
  p("blush", "Rose Petal", "#e48a9a", "satin"),
  p("blush", "Baby Pink", "#f4a7b9", "matte"),
  p("blush", "Mauve Mood", "#c07a8a", "matte"),
  p("blush", "Berry Flush", "#b04a6a", "satin"),
  p("blush", "Terracotta", "#c46a4e", "matte"),
  p("blush", "Plum Wine", "#8e3f5a", "matte"),
  p("blush", "Golden Apricot", "#f0a070", "shimmer"),

  p("highlighter", "Champagne", "#f7e3c6", "shimmer"),
  p("highlighter", "Pearl", "#fbf1f0", "shimmer"),
  p("highlighter", "Rose Gold", "#f4c2b0", "metallic"),
  p("highlighter", "Gold Leaf", "#e9c27d", "metallic"),
  p("highlighter", "Bronze Glow", "#c9935e", "shimmer"),

  p("brows", "Blonde", "#a8865f", "matte"),
  p("brows", "Taupe", "#7a6352", "matte"),
  p("brows", "Soft Brown", "#5e4434", "matte"),
  p("brows", "Chocolate", "#3f2a20", "matte"),
  p("brows", "Ebony", "#1f1714", "matte"),
  p("brows", "Auburn", "#7a3f2a", "matte"),

  p("eyeshadow", "Champagne", "#ead2b5", "shimmer"),
  p("eyeshadow", "Sand", "#c9a888", "matte"),
  p("eyeshadow", "Taupe", "#8f7566", "satin"),
  p("eyeshadow", "Bronze", "#9a6234", "metallic"),
  p("eyeshadow", "Copper", "#b5643a", "metallic"),
  p("eyeshadow", "Rose Gold", "#d49a86", "shimmer"),
  p("eyeshadow", "Mauve", "#9a6a7d", "matte"),
  p("eyeshadow", "Plum", "#6b3550", "satin"),
  p("eyeshadow", "Burgundy", "#6e2230", "matte"),
  p("eyeshadow", "Smoky Charcoal", "#3a3438", "matte"),
  p("eyeshadow", "Midnight Navy", "#26304f", "shimmer"),
  p("eyeshadow", "Emerald", "#1f5a46", "metallic"),

  p("eyeliner", "Jet Black", "#111012", "matte"),
  p("eyeliner", "Espresso", "#3b2519", "matte"),
  p("eyeliner", "Navy", "#1c2550", "matte"),
  p("eyeliner", "Plum", "#4a1f3a", "matte"),
  p("eyeliner", "Forest", "#173d2e", "matte"),
  p("eyeliner", "Vinyl Black", "#0b0a0c", "gloss"),

  p("mascara", "Blackest Black", "#0d0b0c", "matte"),
  p("mascara", "Brown Black", "#2a1d17", "matte"),
  p("mascara", "Navy", "#1b2246", "matte"),

  p("lipliner", "Nude", "#a86f5f", "matte"),
  p("lipliner", "Rosewood", "#8f4a4f", "matte"),
  p("lipliner", "Red", "#9c1f26", "matte"),
  p("lipliner", "Berry", "#6c2140", "matte"),
  p("lipliner", "Cocoa", "#5d3329", "matte"),

  p("lipstick", "Bare Nude", "#c08877", "satin"),
  p("lipstick", "Rosewood", "#a8545e", "satin"),
  p("lipstick", "Classic Red", "#b3121f", "matte"),
  p("lipstick", "Cherry", "#c8102e", "gloss"),
  p("lipstick", "Coral Crush", "#e0604a", "satin"),
  p("lipstick", "Petal Pink", "#e0899a", "satin"),
  p("lipstick", "Fuchsia", "#c2185b", "matte"),
  p("lipstick", "Berry", "#7d1f45", "satin"),
  p("lipstick", "Brick", "#923a2a", "matte"),
  p("lipstick", "Mauve", "#9a6070", "matte"),
  p("lipstick", "Plum", "#5e1f3a", "matte"),
  p("lipstick", "Toffee", "#8b5440", "satin"),
  p("lipstick", "Rose Gold", "#c98a7a", "metallic"),
  p("lipstick", "Deep Wine", "#4a1424", "satin"),

  p("gloss", "Crystal Clear", "#fff7f4", "gloss"),
  p("gloss", "Pink Glaze", "#f3a3b5", "gloss"),
  p("gloss", "Peach Glaze", "#f6b394", "gloss"),
  p("gloss", "Stardust", "#f2d8cf", "shimmer"),
];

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
  /** Product names per type; "match" means the user's matched foundation. */
  items: Partial<Record<ProductType, { name: string; intensity: number; style?: string }>>;
}

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: "bare",
    name: "Barely There",
    description: "Skin, but better. Sheer base, groomed brows, a nude lip.",
    palette: ["#d9b08c", "#f2a08a", "#c08877"],
    items: {
      foundation: { name: "match", intensity: 0.4 },
      concealer: { name: "match", intensity: 0.45 },
      brows: { name: "Soft Brown", intensity: 0.4 },
      mascara: { name: "Brown Black", intensity: 0.55, style: "natural" },
      blush: { name: "Peach Fuzz", intensity: 0.35, style: "apples" },
      lipstick: { name: "Bare Nude", intensity: 0.45 },
      gloss: { name: "Crystal Clear", intensity: 0.35 },
    },
  },
  {
    id: "soft-glam",
    name: "Soft Glam",
    description: "Warm taupe lids, sculpted cheeks and a rosewood lip.",
    palette: ["#8f7566", "#e48a9a", "#a8545e"],
    items: {
      foundation: { name: "match", intensity: 0.55 },
      concealer: { name: "match", intensity: 0.5 },
      contour: { name: "Taupe", intensity: 0.45, style: "sculpt" },
      blush: { name: "Rose Petal", intensity: 0.45, style: "lifted" },
      highlighter: { name: "Champagne", intensity: 0.55, style: "cheeks" },
      brows: { name: "Soft Brown", intensity: 0.5 },
      eyeshadow: { name: "Taupe", intensity: 0.65, style: "lid" },
      eyeliner: { name: "Espresso", intensity: 0.75, style: "classic" },
      mascara: { name: "Blackest Black", intensity: 0.85, style: "volume" },
      lipliner: { name: "Rosewood", intensity: 0.45 },
      lipstick: { name: "Rosewood", intensity: 0.7 },
    },
  },
  {
    id: "smoky",
    name: "After Dark",
    description: "Charcoal smoky eye with a winged liner and a soft nude lip.",
    palette: ["#3a3438", "#111012", "#c08877"],
    items: {
      foundation: { name: "match", intensity: 0.55 },
      contour: { name: "Cocoa", intensity: 0.45, style: "sculpt" },
      highlighter: { name: "Pearl", intensity: 0.5, style: "cheeks" },
      brows: { name: "Chocolate", intensity: 0.55 },
      eyeshadow: { name: "Smoky Charcoal", intensity: 0.8, style: "smoky" },
      eyeliner: { name: "Jet Black", intensity: 0.95, style: "wing" },
      mascara: { name: "Blackest Black", intensity: 1, style: "dramatic" },
      lipstick: { name: "Bare Nude", intensity: 0.6 },
    },
  },
  {
    id: "red-carpet",
    name: "Red Carpet",
    description: "A cat-eye flick and a classic matte red. Timeless.",
    palette: ["#b3121f", "#111012", "#f7e3c6"],
    items: {
      foundation: { name: "match", intensity: 0.6 },
      concealer: { name: "match", intensity: 0.5 },
      contour: { name: "Taupe", intensity: 0.35, style: "soft" },
      blush: { name: "Rose Petal", intensity: 0.25, style: "lifted" },
      highlighter: { name: "Champagne", intensity: 0.5, style: "cheeks" },
      brows: { name: "Chocolate", intensity: 0.5 },
      eyeliner: { name: "Jet Black", intensity: 0.95, style: "cat" },
      mascara: { name: "Blackest Black", intensity: 0.9, style: "volume" },
      lipliner: { name: "Red", intensity: 0.6 },
      lipstick: { name: "Classic Red", intensity: 0.92 },
    },
  },
  {
    id: "sunkissed",
    name: "Sunkissed",
    description: "Bronze shimmer lids, terracotta cheeks, gold highlight, glossy coral lip.",
    palette: ["#9a6234", "#c46a4e", "#e0604a"],
    items: {
      foundation: { name: "match", intensity: 0.4 },
      contour: { name: "Fawn", intensity: 0.45, style: "sculpt" },
      blush: { name: "Terracotta", intensity: 0.5, style: "draped" },
      highlighter: { name: "Gold Leaf", intensity: 0.7, style: "strobe" },
      eyeshadow: { name: "Bronze", intensity: 0.6, style: "lid" },
      mascara: { name: "Brown Black", intensity: 0.75, style: "natural" },
      lipstick: { name: "Coral Crush", intensity: 0.55 },
      gloss: { name: "Peach Glaze", intensity: 0.55 },
    },
  },
  {
    id: "berry",
    name: "Berry Bold",
    description: "Plum shadow and a deep berry lip for a moody evening.",
    palette: ["#6b3550", "#7d1f45", "#b04a6a"],
    items: {
      foundation: { name: "match", intensity: 0.55 },
      contour: { name: "Taupe", intensity: 0.4, style: "sculpt" },
      blush: { name: "Berry Flush", intensity: 0.35, style: "lifted" },
      highlighter: { name: "Rose Gold", intensity: 0.5, style: "cheeks" },
      brows: { name: "Soft Brown", intensity: 0.5 },
      eyeshadow: { name: "Plum", intensity: 0.7, style: "extended" },
      eyeliner: { name: "Plum", intensity: 0.8, style: "classic" },
      mascara: { name: "Blackest Black", intensity: 0.9, style: "volume" },
      lipliner: { name: "Berry", intensity: 0.55 },
      lipstick: { name: "Berry", intensity: 0.85 },
    },
  },
];
