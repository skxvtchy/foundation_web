/**
 * Plans and limits, shared by the client (pricing UI) and the server
 * (enforcing quotas). Prices themselves live in Stripe; the label here is
 * only what the UI shows, so keep it in sync with your Stripe price.
 */
export const PLUS_PRICE_LABEL = process.env.NEXT_PUBLIC_PLUS_PRICE_LABEL || "$7.99/month";

/** AI glow-ups a free account can create, ever. */
export const FREE_GLOWUPS = 3;
/** Fair-use cap for Baddies+ members, per calendar month. */
export const PLUS_GLOWUPS_PER_MONTH = 60;

export const PLANS = {
  free: {
    name: "Free",
    price: "$0",
    features: [
      "Skin scan and personal AM/PM routine",
      "Try 150+ real makeup shades on your own photo",
      "Foundation shade match in every brand",
      `${FREE_GLOWUPS} AI glow-ups to try it out`,
    ],
  },
  plus: {
    name: "Baddies+",
    price: PLUS_PRICE_LABEL,
    features: [
      `Up to ${PLUS_GLOWUPS_PER_MONTH} AI glow-ups a month`,
      "Every makeup look and hairstyle",
      "Skin progress tracking: see your skin improve week by week",
      "Routine updates as your skin changes",
      "Cancel any time",
    ],
  },
} as const;

/** Subscription states Stripe reports that count as an active membership. */
export const ACTIVE_STATUSES = ["active", "trialing"] as const;
