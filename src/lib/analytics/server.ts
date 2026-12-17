/**
 * Record an analytics event from server code (API routes, webhooks).
 * Placeholder: the analytics agent implements the insert. Never throws.
 */
export async function logServerEvent(
  name: string,
  props: Record<string, string | number | boolean | null> = {},
  userId: string | null = null,
): Promise<void> {
  void name;
  void props;
  void userId;
}
