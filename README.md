# Baddies: waitlist site

The landing page and email waitlist for **Baddies**, the AI makeup app: take a selfie, try any
look on your own face, then follow a step-by-step tutorial with shades matched to your skin.

- **Email waitlist** with a "you're #N on the list" success state, a share button, spam
  protection (honeypot and rate limit) and duplicate handling.
- **Waitlist API**: `POST /api/waitlist` (or `POST /waitlist`) to sign people up from anywhere,
  and `GET /api/waitlist` to check it's set up. `/waitlist` is also a short link to the form.
- **AI looks by Higgsfield.** Every portrait on the site was generated with
  [Higgsfield AI](https://higgsfield.ai): Soul 2.0 for the looks, and the before/after slider is a
  real Seedream 5.5 makeup edit of the "before" photo.
- Live waitlist count in the hero (it appears once 50 people have joined), a share card for links
  (`opengraph-image.tsx`), and scroll and hover animations that respect reduced-motion settings.

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open <http://localhost:3000>. With no keys set, sign-ups are saved to `.data/waitlist.json`
(git-ignored) so you can try the form straight away. That fallback only runs in development.

## Go live: store sign-ups in Supabase

1. Create a project at [supabase.com](https://supabase.com). The free tier is plenty.
2. In **SQL Editor**, paste [`supabase/migrations/001_waitlist.sql`](supabase/migrations/001_waitlist.sql) and run it.
3. Copy the template and fill in the keys from **Project Settings → API**:

   ```bash
   cp .env.example .env.local
   ```

   | Key | What it is |
   | --- | --- |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | The `service_role` (secret) key. Server-only, never `NEXT_PUBLIC_` |
   | `NEXT_PUBLIC_SITE_URL` | Your public URL, for link previews |

4. Add the same variables to your host (for example Vercel → Settings → Environment Variables) and deploy.

5. Open `https://your-site/api/waitlist`. It should say `"ready": true`. If it says the table
   doesn't exist, step 2 hasn't been run on that Supabase project.

Sign-ups show up in Supabase under **Table Editor → waitlist**, and you can export them as CSV from
there. The table has Row Level Security on with no policies, so only the server (using the service
key) can read or write emails.

## Waitlist API

The site's forms and the API share the same validation, spam protection and storage.

```bash
curl -X POST https://your-site/api/waitlist \
  -H 'Content-Type: application/json' \
  -d '{"email": "you@example.com"}'
```

| Request | Response |
| --- | --- |
| `POST /api/waitlist` or `POST /waitlist`, JSON `{"email": "…"}` or a form post with `email` | `201 {"ok": true, "position": 12, "already": false}` |
| Same email again (any capitalisation) | `200 {"ok": true, "position": 12, "already": true}` |
| Not a valid email | `400 {"ok": false, "error": "…"}` |
| More than 8 tries in 10 minutes from one IP | `429` |
| Waitlist not set up (no keys, or table missing) | `503` |
| `GET /api/waitlist` | `{"ok", "storage", "ready", "message"}`: is it set up? No emails or counts |
| `GET /waitlist` | Redirects to the signup form, for bios and posts |

Production build:

```bash
npm run build && npm start
```

## Where things live

| Piece | File |
| --- | --- |
| Page and copy | `src/app/page.tsx` |
| Styles (one file, tokens at the top) | `src/app/globals.css` |
| Waitlist form, success and share state | `src/components/WaitlistForm.tsx` |
| Joining: validation, honeypot, rate limit (shared by forms and API) | `src/lib/join.ts`, `src/lib/rate-limit.ts` |
| Form Server Action | `src/app/actions.ts` |
| Waitlist API and `/waitlist` short link | `src/app/api/waitlist/route.ts`, `src/app/waitlist/route.ts` |
| Storage (Supabase, or a local file in development) | `src/lib/waitlist.ts` |
| Live count (cached for a minute) | `src/components/WaitlistCount.tsx` |
| Hero phone mockup | `src/components/PhoneMockup.tsx` |
| Before/after slider | `src/components/BeforeAfter.tsx` |
| Looks (names, copy, images) | `src/lib/looks.ts`, `src/assets/looks/` |
| Link preview card | `src/app/opengraph-image.tsx` |
| Database table | `supabase/migrations/001_waitlist.sql` |

To swap a look, drop a new 1200×1600 JPEG into `src/assets/looks/` and edit its entry in
`src/lib/looks.ts`.

The earlier Baddies studio app (skin check, try-on, accounts, Stripe) is still in the git history
before this rewrite if you want to bring parts of it back.
