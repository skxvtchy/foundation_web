"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "./AuthProvider";

/** Header account controls: sign in / sign up, or the user's name and sign out. */
export default function AccountMenu() {
  const { configured, loading, user, profile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  // Nothing until the session is known: identical on server and client, so no hydration mismatch.
  if (!configured || loading) return null;
  if (!user) {
    return (
      <nav className="account" aria-label="Account">
        <Link className="btn btn-ghost sm" href="/login">
          Sign in
        </Link>
        <Link className="btn btn-primary sm" href="/signup">
          Sign up
        </Link>
      </nav>
    );
  }
  const name = profile.name || user.email?.split("@")[0] || "you";
  return (
    <nav className="account" aria-label="Account">
      {!profile.onboarded && (
        <Link className="btn btn-primary sm" href="/onboarding">
          Finish setup
        </Link>
      )}
      <Link className="account-name" href="/account" title="Your account and plan">
        Hi, {name}
      </Link>
      <button
        type="button"
        className="btn btn-ghost sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await signOut();
          setBusy(false);
        }}
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </nav>
  );
}
