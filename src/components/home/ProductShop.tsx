"use client";

import type { Product } from "@/lib/makeup/catalog";
import { track } from "@/lib/analytics/track";
import ShopButton from "../ShopButton";

/** Amazon search query for a catalog product: "Brand Line Shade". */
export const shopQuery = (p: Product) => [p.brand, p.line, p.name].filter(Boolean).join(" ");

/**
 * Amazon shop link for a real catalog product, with click tracking.
 * Renders nothing for products the user added themselves (no brand).
 */
export default function ProductShop({ product, compact = false }: { product: Product; compact?: boolean }) {
  if (!product.brand || product.custom) return null;
  const query = shopQuery(product);
  return (
    <span className="product-shop" onClick={() => track("shop_click", { product: query, category: "makeup" })}>
      <ShopButton query={query} compact={compact} />
    </span>
  );
}
