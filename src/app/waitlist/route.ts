import { NextResponse } from "next/server";
import { handleWaitlistPost } from "@/lib/join";

/**
 * /waitlist: a short link for bios and posts.
 *   GET  → the signup form on the home page
 *   POST → join, exactly like POST /api/waitlist
 */
export function GET(request: Request) {
  return NextResponse.redirect(new URL("/#join", request.url), 307);
}

export async function POST(request: Request) {
  return handleWaitlistPost(request);
}
