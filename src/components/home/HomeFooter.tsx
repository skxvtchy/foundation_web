import Link from "next/link";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";

/** Footer for the landing page: links, required disclosures and copyright. */
export default function HomeFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-footer-top">
        <div className="lp-footer-brand">
          <span className="brand-mark" aria-hidden>
            B
          </span>
          <div>
            <strong>Baddies</strong>
            <span>Your skin, but thriving.</span>
          </div>
        </div>
        <nav className="lp-footer-links" aria-label="Footer">
          <Link href="/diary">Skin diary</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/signup">Sign up</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </div>
      <div className="lp-footer-fine">
        <p>{AMAZON_DISCLOSURE}</p>
        <p>
          Skin guidance on Baddies is for general cosmetic information only and isn&rsquo;t medical advice. For skin
          concerns, talk to a dermatologist or doctor.
        </p>
        <p>© Baddies</p>
      </div>
    </footer>
  );
}
