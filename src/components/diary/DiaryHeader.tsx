import Link from "next/link";
import AccountMenu from "@/components/auth/AccountMenu";

/** Top bar for the diary page. */
export default function DiaryHeader() {
  return (
    <header className="bl-header dy-header">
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
        <Link href="/diary" className="bl-header-link" aria-current="page">
          Diary
        </Link>
        <Link href="/pricing" className="bl-header-link dy-hide-sm">
          Pricing
        </Link>
        <AccountMenu />
      </nav>
    </header>
  );
}
