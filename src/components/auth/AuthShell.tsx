import Link from "next/link";
import type { ReactNode } from "react";

/** Centred card layout shared by the sign-in, sign-up and password pages. */
export default function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children?: ReactNode; footer?: ReactNode }) {
  return (
    <div className="auth-page">
      <Link href="/" className="brand auth-brand" aria-label="Baddies home">
        <span className="brand-mark" aria-hidden>
          B
        </span>
        <span className="brand-name">Baddies</span>
      </Link>
      <main className="auth-card">
        <h1>{title}</h1>
        {subtitle && <p className="auth-sub">{subtitle}</p>}
        {children}
      </main>
      {footer && <p className="auth-footer">{footer}</p>}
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
