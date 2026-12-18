"use client";

import Link from "next/link";
import { track } from "@/lib/analytics/track";
import { PLUS_PRICE_LABEL } from "@/lib/plans";

/** A soft Baddies+ upsell that links to /pricing. */
export default function UpgradeCard({
  title = "Glow up with Baddies+",
  body,
  source = "upgrade_card",
}: {
  title?: string;
  body?: string;
  /** Where the card is shown, for analytics. */
  source?: string;
}) {
  return (
    <aside className="upgrade-card">
      <span className="upgrade-card-mark" aria-hidden>
        ✦
      </span>
      <div className="upgrade-card-copy">
        <strong>{title}</strong>
        <p>{body ?? `More AI glow-ups, every look and skin progress tracking. ${PLUS_PRICE_LABEL}, cancel any time.`}</p>
      </div>
      <Link className="btn btn-primary sm" href="/pricing" onClick={() => track("upgrade_clicked", { source })}>
        See Baddies+
      </Link>
    </aside>
  );
}
