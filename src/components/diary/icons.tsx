/** Small inline icons for the Skin Diary (no images, no icon fonts). */

const MOUTHS: Record<number, string> = {
  1: "M12.2 24.6c1.9-2 5.7-2 7.6 0",
  2: "M12.4 23.6c1.8-.6 5.4-.6 7.2 0",
  3: "M12.6 22.8h6.8",
  4: "M12.2 21.8c1.9 2 5.7 2 7.6 0",
  5: "M11.6 21.2c2.2 3.2 6.6 3.2 8.8 0",
};

/** A droplet with a face; the expression follows how the skin feels (1–5). */
export function DropFace({ value, color, size = 40 }: { value: number; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <path d="M16 2.5c4.2 5.2 10 11 10 17.1A10 10 0 0 1 6 19.6C6 13.5 11.8 7.7 16 2.5Z" fill={color} />
      <path d="M10.4 15.6c.6-2.4 1.8-4.4 3.3-6.4" stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      {value === 5 ? (
        <>
          <path d="M11.6 18.2c.7-.9 1.9-.9 2.6 0M17.8 18.2c.7-.9 1.9-.9 2.6 0" stroke="#4a1d33" strokeWidth="1.3" strokeLinecap="round" fill="none" />
          <circle cx="10.6" cy="21" r="1.3" fill="#fff" fillOpacity=".55" />
          <circle cx="21.4" cy="21" r="1.3" fill="#fff" fillOpacity=".55" />
        </>
      ) : (
        <>
          <circle cx="12.9" cy="18.4" r="1.15" fill="#4a1d33" />
          <circle cx="19.1" cy="18.4" r="1.15" fill="#4a1d33" />
        </>
      )}
      <path d={MOUTHS[value]} stroke="#4a1d33" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" />
    </svg>
  );
}

export function GlassIcon({ full }: { full: boolean }) {
  return (
    <svg width="24" height="30" viewBox="0 0 24 30" aria-hidden focusable="false">
      <path d="M4 3h16l-2 23.2a2 2 0 0 1-2 1.8H8a2 2 0 0 1-2-1.8L4 3Z" fill={full ? "#fde4ea" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      {full && <path d="M5.4 11h13.2l-1.3 15a1.4 1.4 0 0 1-1.4 1.3H8.1a1.4 1.4 0 0 1-1.4-1.3L5.4 11Z" fill="#ec9db0" />}
      {full && <path d="M8.5 15.5v5" stroke="#fff" strokeOpacity=".75" strokeWidth="1.4" strokeLinecap="round" />}
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3.5 8.4 3 3 6-6.6" />
    </svg>
  );
}

export function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={dir === "left" ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"} />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <rect x="3" y="7" width="10" height="7" rx="2" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export function LeafIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 19c0-8 5.5-13 15-14-.5 9.5-6 15-14 15" />
      <path d="M5 19 13 11" />
    </svg>
  );
}
