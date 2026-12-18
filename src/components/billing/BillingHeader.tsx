import Link from "next/link";
import AccountMenu from "@/components/auth/AccountMenu";

/** Simple top bar for the pricing and account pages. */
export default function BillingHeader() {
  return (
    <header className="bl-header">
      <Link href="/" className="brand" aria-label="Baddies home">
        <span className="brand-mark" aria-hidden>
          B
        </span>
        <span className="brand-name">Baddies</span>
      </Link>
      <nav className="bl-header-nav" aria-label="Main">
        <Link href="/" className="bl-header-link">
          Studio
        </Link>
        <Link href="/pricing" className="bl-header-link">
          Pricing
        </Link>
        <AccountMenu />
      </nav>
    </header>
  );
}
