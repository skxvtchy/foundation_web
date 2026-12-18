/**
 * Seedance 2.5 text-to-video with the official Higgsfield SDK.
 *
 *   npm run seedance
 *
 * Reads HF_CREDENTIALS ("key-id:key-secret") from .env.local at runtime.
 * This makes a billable generation request.
 * Docs: https://docs.higgsfield.ai/docs/how-to/sdk
 *       https://docs.higgsfield.ai/docs/models/seedance-2-5/text-to-video
 */
import {
  APIError,
  AuthenticationError,
  CredentialsMissedError,
  NotEnoughCreditsError,
  TimeoutError,
  config,
  higgsfield,
} from "@higgsfield/client/v2";

const MODEL = "bytedance/seedance-2.5/text-to-video";

async function main(): Promise<number> {
  if (!process.env.HF_CREDENTIALS) {
    console.error("HF_CREDENTIALS is not set. Add it to .env.local as key-id:key-secret.");
    return 1;
  }
  config({ credentials: process.env.HF_CREDENTIALS });

  console.log(`Submitting to ${MODEL} and waiting for the result…`);
  const result = await higgsfield.subscribe(MODEL, {
    input: {
      prompt: "A cinematic scene at sunset",
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
    },
    withPolling: true,
  });

  // The SDK's status type omits "canceled", but the API can return it.
  const status: string = result.status;
  switch (status) {
    case "completed": {
      const url = result.video?.url;
      if (!url) {
        console.error(`Request ${result.request_id} completed without a video URL.`);
        return 1;
      }
      console.log(`Completed (request ${result.request_id}).`);
      console.log(`Video URL: ${url}`);
      return 0;
    }
    case "nsfw":
      console.error(`Request ${result.request_id} was rejected by content moderation. No video was produced.`);
      return 1;
    case "failed":
      console.error(`Request ${result.request_id} failed. No video was produced.`);
      return 1;
    case "canceled":
      console.error(`Request ${result.request_id} was canceled. No video was produced.`);
      return 1;
    default:
      console.error(`Request ${result.request_id} ended with unexpected status "${status}".`);
      return 1;
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    // Never print credentials: only error types and API messages.
    if (err instanceof CredentialsMissedError || err instanceof AuthenticationError) {
      console.error("Higgsfield rejected the credentials. Check HF_CREDENTIALS (key-id:key-secret).");
    } else if (err instanceof NotEnoughCreditsError) {
      console.error("Not enough Higgsfield credits for this generation.");
    } else if (err instanceof TimeoutError) {
      console.error(`Gave up waiting: ${err.message}. The request may still finish (or was canceled).`);
    } else if (err instanceof APIError) {
      console.error(`Higgsfield API error (${err.statusCode ?? "?"}): ${err.message}`);
    } else {
      console.error("Unexpected error:", err instanceof Error ? err.message : err);
    }
    process.exit(1);
  });
