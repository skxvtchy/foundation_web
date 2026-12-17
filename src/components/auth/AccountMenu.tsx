"use client";

import Link from "next/link";
import { useAuth } from "./AuthProvider";

/** Header account controls: sign in / sign up, or the user's name and sign out. */
export default function AccountMenu() {
  const { configured, loading, user, profile, signOut } = useAuth();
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
      <span className="account-name">Hi, {name}</span>
      <button className="btn btn-ghost sm" onClick={() => signOut()}>
        Sign out
      </button>
    </nav>
  );
}
