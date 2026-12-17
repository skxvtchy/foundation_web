"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { destinationAfterAuth, queryParam } from "@/lib/safe-next";
import { useAuth } from "./AuthProvider";

/** On /login and /signup: someone already signed in goes on to `next` (or onboarding). */
export function useRedirectIfSignedIn(enabled = true) {
  const router = useRouter();
  const { loading, user, profile } = useAuth();
  const signedIn = !loading && !!user;
  useEffect(() => {
    // Read `next` here, not from render state, which is null during hydration.
    if (enabled && signedIn) router.replace(destinationAfterAuth(profile, queryParam("next") ?? "/"));
  }, [enabled, signedIn, profile, router]);
  return signedIn;
}
