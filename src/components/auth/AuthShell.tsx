import Link from "next/link";
import type { ReactNode, Ref } from "react";

/** Centred card layout shared by the sign-in, sign-up and password pages. */
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  headingRef,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** Pass to move focus to the heading (e.g. when a step changes). */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="auth-page">
      <Link href="/" className="brand auth-brand" aria-label="Baddies home">
        <span className="brand-mark" aria-hidden>
          B
        </span>
        <span className="brand-name">Baddies</span>
      </Link>
      <main className="auth-card">
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} style={headingRef ? { outline: "none" } : undefined}>
          {title}
        </h1>
        {subtitle && <p className="auth-sub">{subtitle}</p>}
        {children}
      </main>
      {footer && <div className="auth-footer">{footer}</div>}
    </div>
  );
}

export function NotConfigured() {
  return (
    <p className="auth-note" role="status">
      Accounts aren&rsquo;t switched on for this site yet. Add the Supabase keys to <code>.env.local</code> (see{" "}
      <code>.env.example</code>) and restart the server.
    </p>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="auth-page" aria-busy="true">
      <p role="status" className="auth-sub" style={{ margin: 0 }}>
        {label}
      </p>
    </div>
  );
}
