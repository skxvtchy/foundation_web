"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { setAnalyticsToken, track } from "@/lib/analytics/track";

let lastPath: string | null = null;

function Tracker() {
  const pathname = usePathname();
  const { session, loading } = useAuth();
  const token = session?.access_token ?? null;

  useEffect(() => {
    setAnalyticsToken(token);
  }, [token]);

  useEffect(() => {
    // Wait for the session so the first page view carries the account id.
    if (loading || !pathname || pathname === lastPath) return;
    lastPath = pathname;
    track("page_view");
  }, [pathname, loading]);

  return null;
}

/**
 * Records a `page_view` on every route change and keeps the tracker's access
 * token in sync. Mount once inside <AuthProvider>. It has its own Suspense
 * boundary because usePathname can suspend on dynamic routes with Cache
 * Components.
 */
export default function PageViewTracker() {
  return (
    <Suspense fallback={null}>
      <Tracker />
    </Suspense>
  );
}
