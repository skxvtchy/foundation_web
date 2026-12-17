import type { Layers, Product } from "./makeup/catalog";

const KIT_KEY = "foundation.kit.v1";
const LOOKS_KEY = "foundation.looks.v1";

export interface SavedLook {
  id: string;
  name: string;
  layers: Layers;
  createdAt: number;
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or disabled: the app still works for this session.
  }
}

export const loadKit = () => read<Product[]>(KIT_KEY, []);
export const saveKit = (products: Product[]) => write(KIT_KEY, products);
export const loadLooks = () => read<SavedLook[]>(LOOKS_KEY, []);
export const saveLooks = (looks: SavedLook[]) => write(LOOKS_KEY, looks);
