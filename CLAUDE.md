# tele-ngo-directory

A directory where Indian NGOs find each other and reach out to work together. Brand: Tele-Upchaar (white, navy blue, mint green).

## Layout

- `packages/shared` — zod schemas, areas of work, open-to tags, states, API types and rules (`rules.ts`). Imported by both apps; never duplicate these lists.
- `apps/api` — Cloudflare Worker (Hono), configured in the root `wrangler.jsonc`. It serves the built web app and the API. Talks to Supabase over PostgREST with the service role key, so every handler authorises itself.
- `apps/web` — Vite + React + react-router. Supabase sign-in (Google or email link) with the anon key.
- `supabase/migrations` — applied in filename order by Supabase's GitHub link when `main` changes. Never edit one that is already on `main`; add a new file.

## Commands

`npm run dev` (both servers, demo mode with no env files), `npm run typecheck`, `npm test`, `npm run build`, `npm run check:sql` (needs Docker).

## Rules that are easy to break

- A listing has two separate facts. **Verified NGO** means `registry_record_id` is set. **Contact confirmed** means `contact_confirmed_at` is set. Never merge them into one badge or one column.
- A listing shows in search when it is active and has either fact. Until its contact is confirmed, it shows only the government-record facts (`toProfile` in `apps/api/src/lib/profile.ts`); its mission, website, open-to and contact stay hidden.
- Contact details and requests need a confirmed contact on both sides (`canContact` in `apps/api/src/lib/auth.ts`).
- There is no PAN check. Do not add one back without a new design.
- The email on a `registry_records` row never leaves the Worker unmasked. Use `maskEmail`.
- Referral caps, waits and code limits are constants in `packages/shared/src/rules.ts`. Change them there only.
- Codes and teammate-link tokens are stored as SHA-256 hashes, never in plain text.
- No table has a row-level security policy: the browser's anon key reads nothing, and every read goes through the Worker. `supabase/test/0003_checks.sql` fails if a policy appears.
- The sector and open-to filters are OR: a listing matches if it has any selected tag.
- Service role key never reaches the browser. Web gets only `VITE_*` variables.
- Search, filtering and ranking happen in the `search_ngos` SQL function, not in the Worker. `apps/api/src/lib/demo.ts` mirrors it and `search_registry` for demo mode; keep them in step.
- Demo mode is on whenever `SUPABASE_URL` is unset (API) or `VITE_SUPABASE_URL` is unset (web), and the API allows it only with `ALLOW_DEMO`, which `npm run dev` sets. Demo tokens are `demo:<email>`.
- Each migration runs twice in `check:sql`, so it must be safe to re-run.
- No subtitle under a heading that restates it or describes the page. Put a line of help only where someone would otherwise go wrong, next to the field or button it is about.
- Keep code comments minimal; explain non-obvious decisions in one line at the point of use.
