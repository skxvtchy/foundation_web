import { amazonUrl } from "@/lib/affiliate";

/** "Shop on Amazon" affiliate link for a product. Opens in a new tab. */
export default function ShopButton({ query, label = "Shop on Amazon", compact = false }: { query: string; label?: string; compact?: boolean }) {
  return (
    <a
      className={`shop-btn ${compact ? "compact" : ""}`}
      href={amazonUrl(query)}
      target="_blank"
      rel="sponsored noopener noreferrer"
      aria-label={`${label}: ${query}`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
      </svg>
      {compact ? "Shop" : label}
    </a>
  );
}
