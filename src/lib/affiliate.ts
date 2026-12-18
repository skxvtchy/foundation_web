/**
 * Amazon affiliate links.
 *
 * Links are Amazon searches for the exact product name, tagged with your
 * Amazon Associates tracking ID (NEXT_PUBLIC_AMAZON_TAG), so qualifying
 * purchases earn commission. Search links are used instead of product pages
 * because they never point at a wrong or discontinued listing.
 */
const TAG = process.env.NEXT_PUBLIC_AMAZON_TAG || "";
const DOMAIN = process.env.NEXT_PUBLIC_AMAZON_DOMAIN || "www.amazon.com";

export const affiliateConfigured = TAG.length > 0;

export function amazonUrl(query: string): string {
  const u = new URL(`https://${DOMAIN}/s`);
  u.searchParams.set("k", query);
  if (TAG) u.searchParams.set("tag", TAG);
  return u.toString();
}

/** The disclosure Amazon's Operating Agreement requires wherever links appear. */
export const AMAZON_DISCLOSURE = "As an Amazon Associate, Baddies earns from qualifying purchases.";
