import { connection } from "next/server";
import { handleWaitlistPost } from "@/lib/join";
import { waitlistStatus } from "@/lib/waitlist";

/**
 * The waitlist over HTTP.
 *
 *   POST /api/waitlist  {"email": "you@example.com"}  → join (see handleWaitlistPost)
 *   GET  /api/waitlist                                → is it set up? {ok, storage, ready, message}
 */
export async function POST(request: Request) {
  return handleWaitlistPost(request);
}

export async function GET() {
  // Always check live, never from a build-time snapshot.
  await connection();
  const status = await waitlistStatus();
  return Response.json({ ok: status.ready, ...status }, { status: status.ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
