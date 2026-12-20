# First Version Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first version of the directory: NGOs sign up in five short steps, are matched to government records, get trust through referral links or a code to their Darpan email, and find and reach each other through a clean, Apollo-style search screen.

**Architecture:** One Cloudflare Worker (root `wrangler.jsonc`, already done) serves the React app and the Hono API. Supabase holds the data and sign-in (Google and email link). Visibility, filtering and ranking live in the `search_ngos` SQL function, mirrored in `apps/api/src/lib/demo.ts`. Pure rules (referral limits, masking, WhatsApp links) live in `packages/shared` or `apps/api/src/lib` with unit tests.

**Tech Stack:** TypeScript, Hono 4, React 18, Vite 6, zod 3, Supabase, Wrangler 4, Vitest 5 (new), Postgres 17 in Docker for SQL checks.

**Spec:** `docs/superpowers/specs/2026-12-20-verification-and-signup-design.md`. It replaces `docs/superpowers/plans/2026-12-20-sprint-0-launch.md`, which this plan supersedes.

## Not in this plan

Turnstile, the keep-alive cron, Sentry, the work-email and vouch routes, hiding after reports, and the admin screen. They follow in the next plan.

## Global Constraints

- "Verified NGO" badge = the listing matches a registry record. "Contact confirmed" = the person proved they belong. Never merge the two.
- Contact details, the WhatsApp button, requests and referring open only to an org whose contact is confirmed, and only towards orgs whose contact is confirmed.
- Public listing without a confirmed contact shows only registry facts: name, city, district, state, type, areas of work. No mission, website, tags or contact. Without a registry match and without a confirmed contact, the listing is hidden.
- A registry record's email is never returned by the API except masked (`s****@gmail.com`).
- Referral: 10 uses per NGO in total, admin links uncapped, a referred NGO's link opens 30 days after it joined.
- Teammate links work once and expire after 7 days. Codes to the Darpan email expire after 30 minutes and allow 5 attempts.
- No PAN asked. No Aadhaar. Contact consent is given by the contact person.
- Brand: Tele-Upchaar navy `#22418a`, mint `#7ccfb8`, white. Structure like Apollo's search (left nav, filter column, results table, side panel); no Apollo branding.
- Demo mode runs only with `ALLOW_DEMO=true` (done).

## Review Focus

1. The same NGO picked twice: the second person must get "already listed" and never a second listing. (Task 3, `second listing of a record is refused`.)
2. A forwarded referral link after its 10 uses, or a referred NGO sharing its link before 30 days: refused with a clear reason. (Task 2, `referralStatus` tests.)
3. A stranger reading the API directly for an unconfirmed listing must not get mission, website or contact fields. (Task 4, `unconfirmed listing returns registry facts only`.)
4. Phone numbers typed as `98765 43210`, `+91-98765-43210` or `098765 43210` all give the same `wa.me/919876543210` link. (Task 2, `whatsappUrl` tests.)
5. A wrong code typed six times, or after 30 minutes, never confirms. (Task 5.)

---

### Task 1: Test harness and SQL check

**Files:** Create `vitest.config.ts`, `apps/api/test/helpers.ts`, `scripts/check-migrations.sh`, `supabase/test/auth_stub.sql`. Modify `package.json`, `apps/api/src/lib/demo.ts`, `.github/workflows/ci.yml`.

**Interfaces:**
- Produces: `resetDemoStore(): void`, `demoRows(table: string): Record<string, unknown>[]` in `demo.ts`. `call(path, init?, env?)` in `helpers.ts` runs `app.request` with `{ PAN_PROVIDER: "mock", ALLOWED_ORIGIN: "http://localhost:5173", ALLOW_DEMO: "true", ...env }`; `useFreshStore()` resets in `beforeEach`. `demoToken(email)` returns `Bearer demo:<email>`.
- `npm run check:sql` starts `pgvector/pgvector:pg17`, applies `auth_stub.sql` (schema `auth`, `auth.users(id uuid primary key, email text)`, `auth.uid()` returning null), every migration twice in order, then every `supabase/test/*_checks.sql`, then removes the container.

- [ ] Add `vitest@^5`; `test` runs the node tests then `vitest run`; alias `@tele/shared` as in `apps/web/vite.config.ts`.
- [ ] Write `apps/api/test/smoke.test.ts`: `GET /api/ngos` returns 200 with sample results. Run `npm test`: FAIL (no `resetDemoStore`). Export it. Run: PASS.
- [ ] Write the SQL check script and CI job. Run `npm run check:sql`: PASS on today's migrations.
- [ ] Commit `test: add vitest harness and a migration check`.

### Task 2: Shared rules

**Files:** Create `packages/shared/src/openTo.ts`, `packages/shared/src/rules.ts`, `apps/api/test/rules.test.ts`. Modify `packages/shared/src/index.ts`, `types.ts`, `schemas.ts`.

**Interfaces (produces):**
- `OPEN_TO: { slug: string; label: string }[]`: `collaborations` Collaborations, `volunteers` Volunteers, `partnerships` Partnerships, `implementation-partner` Implementation partner, `referrals` Referrals, `knowledge-sharing` Knowledge sharing, `joint-funding` Joint funding bids, `training` Training, `equipment` Equipment and supplies, `venue` Venue or space, `technology` Technology, `research` Research and data, `other` Other.
- `maskEmail(email: string): string`: first character, four stars, `@domain` (`s****@gmail.com`).
- `whatsappUrl(phone: string, text: string): string | null`: digits only; a 10-digit number or a leading `0` + 10 digits gets `91`; a 12-digit number starting `91` stays; anything else is null.
- `referralStatus(link: { uses_cap: number | null; opens_at: string }, used: number, now: Date): "ok" | "used_up" | "not_open"`.
- `REFERRAL_CAP = 10`, `REFERRAL_WAIT_DAYS = 30`, `INVITE_DAYS = 7`, `CODE_MINUTES = 30`, `CODE_ATTEMPTS = 5`.
- `publishSchema` (zod): `registry_record_id?: uuid`, `manual?: { legal_name (3..200), entity_type, state_code, district?, city? }` (exactly one of the two), `display_name (2..120)`, `mission (40..1200)`, `website?` (URL or ""), `sectors (1..12)`, `open_to (0..13 of OPEN_TO slugs)`, `open_to_other?` (≤80, required when `open_to` has `other`), `looking_for?` (≤200), `contact: { name (2..120), role? (≤80), phone? (≤20), whatsapp? (≤20) }`, `confirm_adult: literal true`, `contact_consent: literal true`, `referral_code?` (≤40).
- `acceptInviteSchema`: `{ name, role?, phone?, whatsapp?, contact_consent: literal true }`.
- Types: `RegistryMatch { id; name; city: string | null; state_name: string | null; ngo_type: string | null; listed_org_id: string | null }`. `NgoSummary { id; display_name; city; district; state_code; operates_pan_india; sectors; open_to; verified_ngo: boolean; contact_confirmed: boolean; endorsement_count; mission: string | null }`. `NgoProfile` = summary plus `website`, `looking_for`, `open_to_other`, `ngo_type`, `referred_by: string | null`, `member_since`, `contact?: { name; role; email; phone; whatsapp }`, `viewer: { signed_in; can_contact; is_member }`. `OrgStatus = "active" | "hidden" | "suspended"`.

- [ ] Write `rules.test.ts`: `maskEmail("sahyog.trust@gmail.com") === "s****@gmail.com"`; `whatsappUrl` gives `https://wa.me/919876543210?text=Hi` for `98765 43210`, `+91-98765-43210`, `098765 43210`, and null for `12345`; `referralStatus` is `ok` at 9 used, `used_up` at 10, `ok` at 500 with `uses_cap: null`, `not_open` one day before `opens_at`; `publishSchema` refuses missing `confirm_adult`, refuses both `registry_record_id` and `manual`, refuses `other` without `open_to_other`.
- [ ] Run: FAIL. Implement. Run: PASS. Typecheck.
- [ ] Commit `feat(shared): add open-to tags, referral and contact rules`.

### Task 3: Schema, registry and sign-up API

**Files:** Create `supabase/migrations/0003_trust_and_signup.sql`, `supabase/test/0003_checks.sql`, `apps/api/src/routes/registry.ts`, `apps/api/src/routes/listings.ts`, `apps/api/src/lib/referrals.ts`, `apps/api/test/listings.test.ts`, `scripts/import-registry.mjs`, `supabase/sample/registry.csv`. Modify `demo.ts`, `auth.ts`, `db.ts` (add `upsert`), `index.ts`. Delete `apps/api/src/routes/register.ts`.

**Schema (0003):**
- `registry_records(id uuid pk, source text check in ('darpan','mca','fcra'), source_id text, name text not null, city, district, state_name, ngo_type, registration_authority, registration_number text, registered_on date, fields_of_work text[], email citext, refreshed_at timestamptz, unique(source, source_id))`, trigram index on `name`. RLS on, no policies.
- `organizations`: add `registry_record_id uuid unique references registry_records on delete set null`, `city text`, `contact_confirmed_at timestamptz`, `contact_confirmed_via text check in ('referral','darpan_email','team','work_email','vouch')`, `open_to text[] not null default '{}'`, `open_to_other text`, `looking_for text check (char_length(looking_for) <= 200)`, `contact_role text`, `contact_whatsapp text`, `terms_accepted_at`, `contact_consent_at timestamptz`. Make `pan` and `contact_email` nullable. Status: move `pending`/`flagged` to `active`, check `('active','hidden','suspended')`, default `active`.
- `organization_members(organization_id, user_id → auth.users, joined_via text check in ('creator','teammate_link','referral_takeover','team'), created_at, primary key(organization_id, user_id))`, backfilled from `owner_id`.
- `admins(user_id pk → auth.users)`. `referral_links(code text pk, organization_id uuid unique null → organizations cascade, admin_user_id uuid null → auth.users, uses_cap int null, opens_at timestamptz not null default now(), check exactly one owner)`. `referrals(id, code → referral_links, referred_org_id uuid unique → organizations cascade, created_at, removed_at)`. `member_invites(token_hash text pk, organization_id, created_by, expires_at, used_at, used_by)`. `contact_codes(organization_id pk, code_hash, sent_to citext, expires_at, attempts int default 0)`. RLS on all, no policies.
- `search_registry(p_query text, p_limit int default 10)` returns `RegistryMatch` columns, by trigram similarity, `listed_org_id` from `organizations`.
- Drop `claim_organization`.

**Interfaces (produces):**
- `GET /api/registry?q=` → `RegistryMatch[]` (≤10, `q` at least 2 characters, else `[]`).
- `GET /api/join/:code` → `{ referrer: string; status: "ok" | "used_up" | "not_open" | "unknown" }`.
- `POST /api/listings` (signed in, body `publishSchema`) → 201 `{ id; contact_confirmed: boolean }`. 409 `{ error; listed_org_id }` when the record is listed and no takeover applies. 409 when the signed-in user already belongs to a listing.
- `applyReferral(env, code, orgId): Promise<"ok" | "used_up" | "not_open" | "unknown">` in `lib/referrals.ts`; on `ok` inserts the referral and sets `contact_confirmed_at`, `contact_confirmed_via = 'referral'`, and creates the new org's own link with `opens_at = now + 30 days`, `uses_cap = 10`.
- `getViewer` finds the org through `organization_members`. `ViewerOrg = { id; display_name; status: OrgStatus; contact_confirmed: boolean }`. `canContact(viewer)` = confirmed and active.
- `scripts/import-registry.mjs <csv> --source darpan` upserts rows by `(source, source_id)` from Darpan's columns `unique_id, ngo_name, ngo_email, city_of_registration, state_of_registration, registration_name, type_of_ngo, registration_number, field_of_work`. `supabase/sample/registry.csv` holds 12 made-up NGOs (names start with "Sample") in that format, and demo mode seeds from it.

- [ ] Write `listings.test.ts`: registry search for "samp" returns ≤10 matches with no `email` key; publish with a record and no referral gives `contact_confirmed: false`; publish with an admin link's code gives `true` and a referral row; `second listing of a record is refused` (409 with `listed_org_id`); a referred person takes over a listing whose members have no referral (201, old member removed); the 11th use of a capped link gives `contact_confirmed: false` and publish still succeeds; a user who already belongs to a listing gets 409.
- [ ] Write `0003_checks.sql`: re-run safety, `search_registry` finds a seeded record, the unique index refuses a second listing of one record.
- [ ] Run tests and `check:sql`: FAIL. Implement the migration, demo tables and RPCs, routes and import script. Run: PASS. Typecheck.
- [ ] Commit `feat: match NGOs to government records and sign up with referral links`.

### Task 4: Visibility, search and reaching out

**Files:** Modify `0003` (the `search_ngos` replacement goes in the same migration), `routes/ngos.ts`, `routes/me.ts`, `demo.ts`. Create `apps/api/test/visibility.test.ts`.

**Interfaces (produces):**
- `search_ngos(p_query, p_sectors, p_open_to, p_state, p_verified_ngo, p_confirmed, p_limit, p_offset)`: visible = `status = 'active' and (contact_confirmed_at is not null or registry_record_id is not null)`. Sectors and open-to each match any selected. Ranking: confirmed first, then Verified NGO, then endorsements, then name. Returns `NgoSummary` columns with `mission` null when unconfirmed.
- `GET /api/ngos?q&sectors&open_to&state&verified_ngo&confirmed&limit&offset` → `SearchResponse`.
- `GET /api/ngos/:id` → `NgoProfile`. `contact` and `viewer.can_contact` only for a confirmed viewer looking at a confirmed listing, or a member.
- `POST /api/ngos/:id/contact` and endorse: both sides confirmed, else 403.
- `GET /api/me` → `{ email; org: (NgoProfile & { members; referral: { url; uses_left: number | null; opens_at } | null; darpan_email_masked: string | null; contact_confirmed_via }) | null; inbox; sent }`.
- `DELETE /api/me/referrals/:orgId` removes a referral this org made, and clears that org's confirmation when its `contact_confirmed_via` is `referral`.

- [ ] Write `visibility.test.ts`: `unconfirmed listing returns registry facts only` (no `mission`, `website`, `looking_for`, `contact`); a listing with no record and no confirmation is absent from search and 404 on profile; filter `open_to=volunteers` returns only those; confirmed listings rank above unconfirmed; an unconfirmed viewer gets 403 on contact; removing a referral clears that org's confirmation.
- [ ] Run: FAIL. Implement. Run tests and `check:sql`: PASS.
- [ ] Commit `feat: show registry facts until the contact is confirmed`.

### Task 5: Teammate links and the Darpan email code

**Files:** Create `apps/api/src/routes/invites.ts`, `apps/api/src/routes/confirm.ts`, `apps/api/src/lib/email.ts`, `apps/api/src/lib/tokens.ts`, `apps/api/test/confirm.test.ts`, `scripts/confirm-contact.mjs`, `scripts/team-link.mjs`. Modify `env.ts`, `index.ts`, `.dev.vars.example`.

**Interfaces (produces):**
- `randomToken(bytes = 16): string` (base64url), `sha256(text): Promise<string>`, `sixDigitCode(): string` in `tokens.ts`.
- `sendEmail(env, { to, subject, text }): Promise<boolean>` via `https://api.resend.com/emails` from `MAIL_FROM`; without `RESEND_API_KEY` it logs `email skipped` (never the code in live mode) and returns false. `Env` gains `RESEND_API_KEY?`, `MAIL_FROM?`, `SITE_URL?`.
- `POST /api/me/invites` → `{ url; expires_at }`. `GET /api/invites/:token` → `{ org_name; inviter_name }` or 404 when used or expired. `POST /api/invites/:token/accept` (signed in, `acceptInviteSchema`) → membership `teammate_link`, the accepting person becomes the contact, `contact_consent_at` set, token used.
- `POST /api/me/confirm/email-code` → `{ sent_to: string }` (masked) or 400 when the listing has no registry email. `POST /api/me/confirm/email-code/verify { code }` → `{ contact_confirmed: true }`, 400 on wrong code, 429 after 5 attempts, 410 after expiry.
- `scripts/confirm-contact.mjs <org-id>` sets `team`. `scripts/team-link.mjs <admin-user-id>` creates an uncapped admin link and prints its URL.

- [ ] Write `confirm.test.ts` with `vi.mock` of `lib/email.js` capturing the code: correct code confirms; wrong code 400; sixth attempt 429; expired 410; invite works once, expires after 7 days, and makes the accepter the contact.
- [ ] Run: FAIL. Implement. Run: PASS.
- [ ] Commit `feat: add teammate links and a code to the Darpan email`.

### Task 6: Sign-in with Google or email

**Files:** Modify `apps/web/src/lib/auth.tsx`, `apps/web/src/lib/api.ts`. 

- [ ] `AuthState` gains `signInWithGoogle(redirectTo: string): Promise<void>` (Supabase `signInWithOAuth({ provider: "google" })`) and `signIn(email, redirectTo)`. In demo mode Google behaves like the email demo sign-in with `demo@example.org`.
- [ ] `api.ts` gains `searchRegistry`, `getJoin`, `publishListing`, `createInvite`, `getInvite`, `acceptInvite`, `sendEmailCode`, `verifyEmailCode`, `removeReferral`, and the new search filters; `registerNgo` is removed.
- [ ] Typecheck. Commit `feat(web): sign in with Google or an email link`.

### Task 7: Apollo-style shell, search and profile panel

**Files:** Rewrite `apps/web/src/styles.css`, `App.tsx`. Create `components/AppShell.tsx`, `components/FilterPanel.tsx`, `components/ResultsTable.tsx`, `components/ProfilePanel.tsx`, `components/Chips.tsx`, `pages/SearchPage.tsx`. Delete `DirectoryPage.tsx`, `NgoPage.tsx`, `FilterRail.tsx`, `Masthead.tsx`. Keep `/ngo/:id` as a route that opens the panel full width.

- [ ] Layout: a 232 px left sidebar (wordmark, Search, My NGO, Requests, Refer an organisation, then sign-in or account at the bottom); a top bar with the search field; a 260 px filter column (Areas of work, Open to, State, Verified NGO, Contact confirmed, each collapsible with counts of selected); a results table (NGO name and place, Areas chips, Open to chips, trust column with the two labels); clicking a row opens a 440 px right panel without leaving the page. On screens under 900 px the filters become a sheet and the panel full screen.
- [ ] Profile panel: name, place, the two labels, "Referred by …", mission, Looking for, areas, open to; for a permitted viewer the contact block with **Message on WhatsApp** (`whatsappUrl`, text "Hi, I'm <viewer name> from <viewer org>. We found you on the Tele-Upchaar NGO Directory and would like to talk about working together.") and **Send a request**; for others a line saying why contact is hidden.
- [ ] Look: white surfaces, `#f7f8fb` page, 1 px `#e6e9f0` rules, 13 to 14 px table text, 36 px rows, navy for primary buttons, mint for the Verified NGO badge, no shadows except the panel.
- [ ] Run `npm run build`, then `npm run dev` in demo mode and check by eye: filters narrow results, a row opens the panel, `/ngo/<id>` loads. Take a screenshot of the search page.
- [ ] Commit `feat(web): Apollo-style search with a profile side panel`.

### Task 8: Sign-up wizard, join, invite and dashboard pages

**Files:** Create `pages/ListPage.tsx` (wizard), `pages/JoinPage.tsx`, `pages/InvitePage.tsx`, `pages/MyNgoPage.tsx`, `pages/RequestsPage.tsx`, `pages/ReferPage.tsx`, `pages/SignInPage.tsx` (rewrite), `pages/PrivacyPage.tsx`, `pages/TermsPage.tsx`, `components/Stepper.tsx`, `components/ShareButton.tsx`. Delete `RegisterPage.tsx`, `DashboardPage.tsx`.

- [ ] `/join/:code` shows "Aashray invited you" (or the reason the link cannot be used), stores the code in `sessionStorage` under `tu_referral`, and continues to `/list`.
- [ ] `/list` has five steps with a stepper: Find your NGO (typeahead over `searchRegistry`, each row shows name, city, state, type; listed rows say "Already listed" and offer "Ask a member to send you their team link"; "Not here? Add it yourself"), Your details, What you do (Areas of work, Open to, Looking for), Contact person (Me / Someone else, with `ShareButton` after publishing), Publish (18+ and consent boxes, links to `/privacy` and `/terms`, Continue with Google, Email me a link). The draft is kept in `localStorage` under `tu_draft` and published after sign-in returns to `/list?publish=1`.
- [ ] `ShareButton({ url, text })` uses `navigator.share` when available, else shows WhatsApp (`https://wa.me/?text=`) and Copy link.
- [ ] `/invite/:token` accepts a teammate link. `/my-ngo` shows the two labels, the confirm options (send a code to the masked Darpan email, or "Ask the Tele-Upchaar team for a call", a mailto to `teleupchaar@gmail.com`), members, the teammate link and editing. `/refer` shows the referral link, uses left, the open date, the NGOs referred with Remove. `/requests` shows inbox and sent.
- [ ] Report and feedback: a "Report this listing" link in the profile panel and a "Feedback" item in the sidebar open small forms that post to Web3Forms with the main website's public key, so messages reach `teleupchaar@gmail.com`. Storing reports in the database comes with the three-report rule in Sprint 1.
- [ ] `/privacy` and `/terms` carry the text from the PRD Privacy section, headed "Draft for approval".
- [ ] Build, run in demo mode, and walk the whole flow: join with the admin link, list a sample NGO, see it confirmed in search, share a teammate link, accept it as a second demo user. Screenshot each step.
- [ ] Commit `feat(web): sign-up wizard, referral and teammate pages`.

### Task 9: Docs and final check

- [ ] Update `README.md` (what it does, the trust model, the scripts) and `CLAUDE.md` rules (the two labels; visibility; no PAN; registry email never returned unmasked).
- [ ] Run `npm run typecheck && npm test && npm run build && npm run check:sql && npx wrangler deploy --dry-run`. All pass.
- [ ] Commit `docs: describe the trust model and the first version`.

### Task 10: A Figma file that stays in step with the screens

Added at the user's request during the build. Mirrors Keywell's setup (`.claude/rules/dashboard.md`, `figma/tokens.json` and its test).

- [ ] `apps/web/figma/tokens.json` holds the brand colours; `apps/api/test/tokens.test.ts` fails when a `--` colour in `apps/web/src/styles.css` differs from it.
- [ ] `.claude/rules/web.md` (paths `apps/web/**`): a change to a screen updates its frame in the Figma file "Tele-Upchaar NGO Directory", and the commit names each frame as page / section / frame [node id]. The connector is figma-console-mcp through its Desktop Bridge, on the personal Figma account.
- [ ] Through the bridge, draw a Brand page from teleupchaar.com (colours, type, mark) and one page per screen (search, panel, sign-up steps, My NGO, Requests, Refer), desktop and phone. Needs the user to open the bridge first.
