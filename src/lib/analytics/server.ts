import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanProps, EVENT_NAME } from "./shared";

/**
 * Record an analytics event from server code (API routes, webhooks) into
 * Supabase `events`. Does nothing when Supabase isn't configured or the name
 * is invalid. Never throws: analytics must not break a request.
 */
export async function logServerEvent(
  name: string,
  props: Record<string, string | number | boolean | null> = {},
  userId: string | null = null,
): Promise<void> {
  try {
    const admin = supabaseAdmin();
    if (!admin || !EVENT_NAME.test(name)) return;
    const { error } = await admin.from("events").insert({
      name,
      props: cleanProps(props),
      user_id: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : null,
      path: null,
    });
    if (error) console.warn("analytics: server event not stored", name, error.message);
  } catch (err) {
    console.warn("analytics: server event failed", name, err instanceof Error ? err.message : err);
  }
}
