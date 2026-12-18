import { cacheLife, cacheTag } from "next/cache";
import { countWaitlist } from "@/lib/waitlist";

/** Below this, a number isn't social proof yet, so the copy stays general. */
const SHOW_FROM = 50;

async function getCount() {
  "use cache";
  cacheLife("minutes");
  cacheTag("waitlist");
  return countWaitlist();
}

export const COUNT_FALLBACK = <>Be one of the first baddies in</>;

export default async function WaitlistCount() {
  const count = await getCount();
  if (count === null || count < SHOW_FROM) return COUNT_FALLBACK;
  return (
    <>
      Join <strong>{count.toLocaleString("en-US")}</strong> baddies already on the list
    </>
  );
}
