# Sprint 0 (Launch) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the directory live at directory.teleupchaar.com with the first ten NGOs: every listing visible and ranked by the Verified organisation rule, the email domain check at sign-in, Turnstile, privacy notice and terms, report and feedback forms, and a keep-alive job with error reporting.

**Architecture:** One Cloudflare Worker (`apps/api`) serves the built web app as static assets and the Hono API under `/api`. Supabase Postgres holds the data; ranking and filtering stay in the `search_ngos` SQL function, and the in-memory demo store in `apps/api/src/lib/demo.ts` mirrors every change. Email to the team goes through the Resend HTTP API.

**Tech Stack:** TypeScript, Hono 4, React 18 + Vite 6, zod 3, Supabase (PostgREST, Auth), Wrangler 4, Vitest 5 (new), `@sentry/cloudflare` 11 (new), Postgres 17 with pgvector in Docker for SQL checks.

**Spec:** PRD v2 (https://docs.google.com/document/d/1mv4lQEvH-YuBj1_lamA02kzGnXaf1nlvZEkE31kMjEI), Sprint 0 of the Timeline (https://docs.google.com/document/d/11hjn_ny0lJX04ujS57l97idfx0bA_GMKLWl9fmUWa4E), and the Setup doc (https://docs.google.com/document/d/1JhEQA1yA0x8MIS_f985-ZvWLIoatiDdopaJ7bqB6XuU).

Later sprints get their own plans: Sprint 1 (PAN vendor, document reading, members and takeover, admin view, audit log, backups), Sprint 2 (collaboration fields, search by meaning, Resend request emails, public-source listings), Sprint 3 (12A/80G expiry, FCRA, attributes, data download and deletion).

## Global Constraints

- Verification is one row per check in `verifications`, never a boolean on `organizations`.
- A failed check does not block or hide a listing. It ranks below Verified ones.
- Verified organisation = verified `pan` AND verified `registration` AND (verified `email_domain` OR verified `vouch`).
- Only Verified organisations rank first, see contact details, send requests and endorse.
- Failed checks are never shown publicly.
- The service role key never reaches the browser. The web app gets only `VITE_*` variables.
- Search, filtering and ranking happen in `search_ngos`. `demo.ts` mirrors it; keep them in step.
- Migrations are new files in `supabase/migrations`, safe to re-run, pasted into the Supabase SQL editor in filename order. Never edit `0001` or `0002`.
- Supabase runs in the Mumbai region. No Aadhaar, no data about children.
- Error reports and log lines carry no email address and no PAN.
- Email sender: `Tele-Upchaar Directory <directory@teleupchaar.com>`. Team inbox: `hello@teleupchaar.com` (a `TEAM_EMAIL` var, so a founder can change it).
- New dependencies take the latest major. Do not upgrade Hono, zod or React in this sprint.

## Review Focus

1. A real NGO registers at launch while `PAN_PROVIDER=mock`, because the PAN vendor arrives in Sprint 1. It must not get a verified PAN row. (Task 2, `live mock PAN is skipped`.)
2. Websites typed as `goonj.org`, `HTTPS://WWW.Goonj.org/about` or a hosted page such as `ngo.blogspot.com`, and emails in upper case or on a subdomain. The domain check must match the first two kinds and never match a shared host. (Task 4.)
3. `TURNSTILE_SECRET_KEY` missing in production. The check must fail closed, not let every request through. (Task 5, `fails closed without a secret`.)
4. A report on a suspended, hidden or unknown listing, and a flood of reports from one network. These return 404 and 429. (Task 7.)
5. A refresh on a deep link such as `/ngo/<id>` must return the app, while `/api/nope` must return the JSON 404, not `index.html`. (Task 8, verification step.)

---

### Task 1: Test harness

**Files:**
- Create: `vitest.config.ts`, `apps/api/test/helpers.ts`, `apps/api/test/search.test.ts`
- Modify: `package.json` (scripts, devDependencies), `apps/api/src/lib/demo.ts` (export a reset)

**Interfaces:**
- Produces: `resetDemoStore(): void` and `demoRows(table: string): Record<string, unknown>[]` in `apps/api/src/lib/demo.ts`. `call(path: string, init?: RequestInit, env?: Partial<Env>): Promise<Response>` in `apps/api/test/helpers.ts`, which runs `app.request(path, init, { PAN_PROVIDER: "mock", ALLOWED_ORIGIN: "http://localhost:5173", ...env })` and calls `resetDemoStore()` in a `beforeEach` exported as `useFreshStore()`.

- [ ] **Step 1:** Add `vitest@^5` to root devDependencies. Root `test` script becomes `node --experimental-strip-types --no-warnings --test scripts/*.test.mjs && vitest run`. `vitest.config.ts` aliases `@tele/shared` to `packages/shared/src/index.ts`, as `apps/web/vite.config.ts` does, and includes `apps/*/test/**/*.test.ts`.
- [ ] **Step 2: Write the failing test** `search.test.ts`: `GET /api/ngos` returns 200 with `total` equal to `SAMPLE_ORGS.length` and results sorted with PAN-verified first. `GET /api/ngos?sectors=nutrition` returns only orgs carrying `nutrition`.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL because `resetDemoStore` is not exported.
- [ ] **Step 4:** Export `resetDemoStore` (sets `store = null`) and `demoRows` from `demo.ts`.
- [ ] **Step 5:** Run `npm test`. Expected: PASS, including the existing `pan-match` tests.
- [ ] **Step 6:** Commit `test: add vitest harness for the API in demo mode`.

### Task 2: Every listing visible, ranked by the Verified organisation rule

**Files:**
- Create: `supabase/migrations/0003_visibility_and_verified.sql`, `packages/shared/src/verification.ts`, `supabase/test/auth_stub.sql`, `supabase/test/0003_checks.sql`, `scripts/check-migrations.sh`, `apps/api/test/visibility.test.ts`
- Modify: `packages/shared/src/types.ts`, `packages/shared/src/index.ts`, `apps/api/src/lib/demo.ts`, `apps/api/src/lib/auth.ts`, `apps/api/src/lib/pan.ts`, `apps/api/src/routes/register.ts`, `apps/api/src/routes/ngos.ts`, `apps/api/src/routes/me.ts`, `.github/workflows/ci.yml`, `package.json`

**Interfaces:**
- Produces in `@tele/shared`:
  - `type OrgStatus = "active" | "hidden" | "suspended"` (`hidden` is for Sprint 1's three-report rule; no code sets it yet).
  - `type VerificationCheck` gains `"registration" | "email_domain" | "vouch"`.
  - `isVerifiedOrg(verifiedChecks: readonly VerificationCheck[]): boolean`, the rule in Global Constraints.
  - `NgoSummary.verified: boolean` and `NgoProfile.verified: boolean`.
  - `RegisterResponse.status` is always `"active"`.
- Produces in SQL: `org_is_verified(p_org uuid) returns boolean` (stable), and `search_ngos` returns a new last-but-one column `verified boolean`.
- Produces in the API: `ViewerOrg = { id: string; display_name: string; status: OrgStatus; verified: boolean; website: string | null }`. `canContact(viewer)` is true when `viewer.org.verified && viewer.org.status === "active"`.
- `verifyPan` returns outcome `"skipped"` (add it to `PanOutcome`) when the env is not demo and either `PAN_PROVIDER` is `mock` or `PAN_API_URL` is unset. Demo mode keeps the mock.

- [ ] **Step 1: Write the failing API tests** in `visibility.test.ts`:
  - `listing with a PAN mismatch is visible`: register with a PAN whose 9th character is `9`, which the mock reports as a mismatch. Expect 201 with `status: "active"`, and the org appears in `GET /api/ngos` with `verified: false`.
  - `verified ranks first`: give one sample org verified `pan`, `registration` and `vouch` rows through `demoRows("verifications")`; it is `results[0]` with `verified: true`, and an org with only `pan` has `verified: false`.
  - `verified_only` returns only orgs where `verified` is true.
  - `contact needs the Verified rule`: a viewer whose org has only `pan` gets 403 from `POST /api/ngos/:id/contact`; with `pan`, `registration` and `email_domain` it gets 201.
  - `live mock PAN is skipped`: call `verifyPan({ PAN_PROVIDER: "mock", SUPABASE_URL: "https://x.invalid", ALLOWED_ORIGIN: "" }, "AAATG5678B", "Goonj")` directly; outcome is `"skipped"`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Write `0003_visibility_and_verified.sql`:**
  - `update organizations set status = 'active' where status in ('pending','flagged')`, then replace the status check with `('active','hidden','suspended')` and default `'active'`.
  - Replace the `verifications.check_type` check to add `registration`, `email_domain`, `vouch`.
  - `org_is_verified(p_org uuid)`.
  - Replace `search_ngos`: filter `status = 'active'`, `p_verified_only` uses `org_is_verified`, order by `org_is_verified(id) desc`, then endorsements, then name. Add the `verified` column. Drop the old function first, because the return type changes.
  - Replace the RLS policy `org_public_read` with `status = 'active'`.
- [ ] **Step 4: Write `scripts/check-migrations.sh`.** It starts `pgvector/pgvector:pg17` in Docker on a free port, applies `supabase/test/auth_stub.sql` (schema `auth`, table `auth.users(id uuid primary key)`, function `auth.uid()` returning null), then every file in `supabase/migrations` twice in order (to prove re-runs), then each `supabase/test/*_checks.sql`, and removes the container. `0003_checks.sql` uses `DO` blocks with `assert`: an org with `pan`+`registration`+`vouch` is verified and ranks first, one with only `pan` is not, and a former `pending` org is returned by `search_ngos`. Add root script `check:sql` and a CI job that runs it.
- [ ] **Step 5:** Update shared types and add `isVerifiedOrg`. Update `demo.ts` search to mirror the SQL (visibility `status === "active"`, ranking and `verified_only` by `isVerifiedOrg`, a `verified` field). Seeded sample orgs keep status `active`.
- [ ] **Step 6:** `register.ts`: insert with `status: "active"`. Write a `pan` verification row only when the outcome is not `skipped`. Return one message: "Your organisation is listed. It ranks below Verified organisations until its checks are complete." `ngos.ts` and `me.ts`: visibility is `status === "active"`; set `verified` on profile and summary from `isVerifiedOrg`. `auth.ts`: build `ViewerOrg` as above.
- [ ] **Step 7:** Run `npm test`, `npm run typecheck` and `npm run check:sql`. Expected: all PASS.
- [ ] **Step 8:** Commit `feat: show every listing and rank by the Verified organisation rule`.

### Task 3: Web shows the Verified badge and no review states

**Files:**
- Modify: `apps/web/src/components/Badges.tsx`, `apps/web/src/pages/NgoPage.tsx`, `apps/web/src/pages/DashboardPage.tsx`, `apps/web/src/pages/RegisterPage.tsx`, `apps/web/src/App.tsx` (footer line)

**Interfaces:**
- Consumes: `NgoSummary.verified`, `NgoProfile.verified`, the new `VerificationCheck` values.
- Produces: `checkLabel(v: { check_type: VerificationCheck; reference?: string | null }): string` in `Badges.tsx`, replacing `CHECK_LABEL`.

- [ ] **Step 1:** `Badges` takes `verified: boolean` and shows a green "Verified organisation" badge first when true. Remove the `flagged` badge.
- [ ] **Step 2:** `checkLabel` texts, from the PRD: `pan` "PAN matches Income Tax records", `registration` "Registration certificate checked", `email_domain` "Email on {reference} confirmed", `vouch` "Vouched for by {reference}", `darpan` "Darpan ID provided", `fcra` "FCRA number provided", `peer` "Endorsed by {reference} verified NGOs", `12a` "12A on file", `80g` "80G on file", `csr1` "CSR-1 on file". Add `reference` to `VerificationSummary` and to the API selects that build it.
- [ ] **Step 3:** Dashboard: drop the `pending` and `flagged` notices. When the org is not verified, show "Your listing is visible. It ranks below Verified organisations until the PAN and registration certificate checks are done." The register success page always shows the success tone. The footer line becomes "Checked against official records. Contact details are shared only between Verified organisations."
- [ ] **Step 4:** Run `npm run typecheck && npm run build`, then `npm run dev`. Open http://localhost:5173. Check by eye that a sample org shows its badges and a new registration shows as listed.
- [ ] **Step 5:** Commit `feat(web): show the Verified organisation badge and drop review states`.

### Task 4: Email domain check at sign-in

**Files:**
- Create: `apps/api/src/lib/domain.ts`, `apps/api/test/domain.test.ts`
- Modify: `apps/api/src/lib/db.ts`, `apps/api/src/lib/demo.ts`, `apps/api/src/lib/auth.ts`

**Interfaces:**
- Produces: `matchedDomain(email: string, website: string | null): string | null` returns the website's host without `www.` when the email's domain equals it or is a subdomain of it. It returns null for free-mail domains (`gmail.com`, `googlemail.com`, `yahoo.com`, `yahoo.co.in`, `outlook.com`, `hotmail.com`, `live.com`, `rediffmail.com`, `icloud.com`, `proton.me`, `protonmail.com`) and for a host on a shared platform (`blogspot.com`, `wordpress.com`, `wixsite.com`, `weebly.com`, `sites.google.com`, `google.com`, `facebook.com`, `github.io`, `netlify.app`, `vercel.app`, `pages.dev`, `workers.dev`).
- Produces: `upsert(env: Env, table: string, rows: unknown, onConflict: string): Promise<void>` in `db.ts`, using `?on_conflict=<cols>` and `prefer: resolution=merge-duplicates,return=minimal`. The demo store replaces the row that matches on the conflict columns.

- [ ] **Step 1: Write the failing tests** in `domain.test.ts`:
  - `matchedDomain("a@goonj.org", "https://www.goonj.org/about")` is `"goonj.org"`.
  - `matchedDomain("A@Mail.Goonj.org", "goonj.org")` is `"goonj.org"` (no scheme).
  - `matchedDomain("a@goonj.org", "https://mail.goonj.org")` is null (the email is not under the site host).
  - `matchedDomain("x@gmail.com", "https://gmail.com")` is null.
  - `matchedDomain("x@blogspot.com", "https://ngo.blogspot.com")` is null.
  - `matchedDomain("a@goonj.org", null)` and `matchedDomain("a@goonj.org", "not a url")` are null.
  - API: register an org with website `https://www.example-ngo.org` and contact `team@example-ngo.org`. `GET /api/me` with token `demo:team@example-ngo.org` lists an `email_domain` row with status `verified` and reference `example-ngo.org`. With a `@gmail.com` contact there is no such row.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `matchedDomain` with `new URL()` (prefix `https://` when no scheme is given) and the lists above. Add `upsert` to `db.ts` and the demo store. In `auth.ts` `loadOrg`, also select `website`. When `matchedDomain(email, website)` is not null and the org has no verified `email_domain` row, upsert `{ check_type: "email_domain", status: "verified", provider: "sign-in", reference: <domain>, checked_at: now }` on `organization_id,check_type`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: confirm the email domain at sign-in`.

### Task 5: Turnstile on registration, sign-in and requests

**Files:**
- Create: `apps/api/src/lib/turnstile.ts`, `apps/api/test/turnstile.test.ts`, `apps/web/src/components/Turnstile.tsx`
- Modify: `apps/api/src/env.ts`, `apps/api/src/routes/register.ts`, `apps/api/src/routes/ngos.ts`, `apps/web/src/lib/api.ts`, `apps/web/src/lib/auth.tsx`, `apps/web/src/pages/RegisterPage.tsx`, `apps/web/src/pages/SignInPage.tsx`, `apps/web/src/pages/NgoPage.tsx`, `apps/web/.env.example`, `apps/api/.dev.vars.example`, `.env.example`

**Interfaces:**
- Produces: `verifyTurnstile(env: Env, token: string | undefined, ip: string | undefined): Promise<boolean>`. It is true in demo mode without a network call. With no `TURNSTILE_SECRET_KEY` in live mode, or with no token, it is false. Otherwise it POSTs form data `secret`, `response`, `remoteip` to `https://challenges.cloudflare.com/turnstile/v0/siteverify` and returns `success === true`. A network error is false.
- Produces: `requireTurnstile(c: Context<{ Bindings: Env }>): Promise<Response | null>` reads header `x-turnstile-token` and returns a 400 `{ error: "Complete the check that you are not a robot, then try again." }` or null.
- Produces (web): `<Turnstile onToken={(token: string | null) => void} />` renders nothing when `VITE_TURNSTILE_SITE_KEY` is unset. The API functions `registerNgo`, `contactNgo` (and `reportNgo`, `sendFeedback` in Task 7) take a last optional `turnstile?: string` and send it in `x-turnstile-token`. `signIn(email: string, captchaToken?: string)` passes `options.captchaToken` to `signInWithOtp`, because Supabase Auth verifies Turnstile itself.
- `Env` gains `TURNSTILE_SECRET_KEY?: string`.

- [ ] **Step 1: Write the failing tests** in `turnstile.test.ts`, with `vi.stubGlobal("fetch", ...)`:
  - `demo passes without fetch`.
  - `fails closed without a secret`: live env, no secret, gives false, and fetch is not called.
  - `success from Cloudflare passes`, and `failure from Cloudflare fails`.
  - `register refuses a missing token before touching the database`: `POST /api/register` with env `{ SUPABASE_URL: "https://x.invalid", TURNSTILE_SECRET_KEY: "s" }` and no header returns 400, and fetch is not called.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Call `requireTurnstile` first in `POST /api/register` (after the rate limit) and in `POST /api/ngos/:id/contact`. The widget loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once and calls `turnstile.render` with the site key. The submit buttons stay disabled until a token arrives, unless no site key is set.
- [ ] **Step 4:** Run `npm test && npm run typecheck`. Expected: PASS. Run `npm run dev` with `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA` (Cloudflare's always-pass test key) and `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`. The widget shows on register, sign-in and the request form.
- [ ] **Step 5:** Commit `feat: protect registration, sign-in and requests with Turnstile`.

### Task 6: Privacy notice, terms, 18+ and contact consent

**Files:**
- Create: `supabase/migrations/0004_consent.sql`, `apps/web/src/pages/PrivacyPage.tsx`, `apps/web/src/pages/TermsPage.tsx`, `apps/api/test/register.test.ts`
- Modify: `packages/shared/src/schemas.ts`, `apps/api/src/routes/register.ts`, `apps/api/src/lib/demo.ts`, `apps/web/src/pages/RegisterPage.tsx`, `apps/web/src/App.tsx`

**Interfaces:**
- Produces: `registerSchema` gains `confirm_adult: z.literal(true)` (message "Confirm that you are 18 or older") and `contact_consent: z.literal(true)` (message "Confirm that the contact person agreed to share these details"). `organizations` gains `terms_accepted_at timestamptz` and `contact_consent_at timestamptz`; registration sets both to now.
- Produces: routes `/privacy` and `/terms`, linked from the footer and from the two checkboxes.

- [ ] **Step 1: Write the failing tests** in `register.test.ts`: register without `confirm_adult` returns 400 with field `confirm_adult`; without `contact_consent` returns 400; with both returns 201, and the stored row has both timestamps.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the schema, migration (`add column if not exists`), insert, demo defaults and checkboxes. Add the assertion that both columns exist to `supabase/test/0004_checks.sql`.
- [ ] **Step 4:** Write the two pages from the PRD Privacy section. The privacy notice lists each data item, who sees it (the PRD table), its purpose, and how to withdraw consent, correct or delete data, and complain to the Data Protection Board. It also covers `privacy@teleupchaar.com` with answers within 90 days, deletion of a removed listing within 30 days, and breach notice. The terms cover the 18+ rule, that content must not identify children, and that no Aadhaar is collected. Head each page with "Draft for approval", which a founder removes once Sukriti approves the text (a Timeline task).
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run check:sql`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: add the privacy notice, terms, and 18+ and consent confirmations`.

### Task 7: Report and feedback forms that email the team

**Files:**
- Create: `supabase/migrations/0005_reports_feedback.sql`, `supabase/test/0005_checks.sql`, `apps/api/src/lib/email.ts`, `apps/api/src/routes/feedback.ts`, `apps/api/test/reports.test.ts`, `apps/web/src/components/ReportForm.tsx`, `apps/web/src/components/FeedbackForm.tsx`
- Modify: `packages/shared/src/schemas.ts`, `packages/shared/src/types.ts`, `apps/api/src/env.ts`, `apps/api/src/index.ts`, `apps/api/src/routes/ngos.ts`, `apps/api/src/lib/demo.ts`, `apps/api/wrangler.toml` (vars), `apps/web/src/lib/api.ts`, `apps/web/src/pages/NgoPage.tsx`, `apps/web/src/App.tsx`

**Interfaces:**
- Produces (shared): `REPORT_REASONS = ["not_an_ngo", "impersonation", "wrong_details", "inappropriate", "other"] as const` with labels "Not a real NGO", "Pretending to be another organisation", "Wrong details", "Inappropriate content", "Something else". `reportSchema = { reason: z.enum(REPORT_REASONS), details: z.string().trim().min(10).max(2000) }`. `feedbackSchema = { message: z.string().trim().min(3).max(2000), email: z.string().trim().toLowerCase().email().optional().or(z.literal("")), page: z.string().max(200).optional() }`.
- Produces (SQL): `reports(id, organization_id → organizations on delete cascade, reason, details, reporter_user_id → auth.users on delete set null, reporter_org_id → organizations on delete set null, status 'open'|'closed' default 'open', created_at)`, which Sprint 1's three-report rule reads. `feedback(id, message, email citext, page, created_at)`. RLS is on for both with no policies, so only the service role reads them.
- Produces: `sendEmail(env: Env, msg: { to: string; subject: string; text: string; replyTo?: string }): Promise<boolean>`. It POSTs to `https://api.resend.com/emails` with `from: env.MAIL_FROM`. Without `RESEND_API_KEY` it logs that it skipped and returns false. It never throws. `Env` gains `RESEND_API_KEY?`, `MAIL_FROM`, `TEAM_EMAIL` (vars in `wrangler.toml`: `Tele-Upchaar Directory <directory@teleupchaar.com>` and `hello@teleupchaar.com`).
- Produces routes: `POST /api/ngos/:id/report` and `POST /api/feedback`. Each runs `requireTurnstile`, then a rate limit of 5 an hour per IP, then stores the row, then emails `TEAM_EMAIL`, and returns 201 `{ ok: true }`. The report records the viewer's user and org when signed in. The org must exist with status `active`, or the route returns 404.

- [ ] **Step 1: Write the failing tests** in `reports.test.ts`: a report on a sample org gives 201 and one row in `demoRows("reports")` with status `open`. A report with reason `spam` gives 400. A report on an unknown id, or on an org set to `suspended`, gives 404. Feedback with `message: "hi"` gives 400, and with a valid message gives 201. `sendEmail` with a stubbed fetch posts `from`, `to`, `subject` and `text` with a `Bearer` key, and without a key returns false with no fetch.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the migration, demo tables, routes and email. Send the email as plain text only. It names the org by display name and id, the reason, and the details. The feedback email sets `replyTo` to the given email. Assert both tables and their RLS in `0005_checks.sql`.
- [ ] **Step 4:** Web: NgoPage gets a "Report this listing" link that opens `ReportForm` (reason select, details, Turnstile). The footer on every page gets `FeedbackForm` (message, optional email, Turnstile), which sends `page: location.pathname`.
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run check:sql`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: add report and feedback forms that email the team`.

### Task 8: One Worker at directory.teleupchaar.com, keep-alive and Sentry

**Files:**
- Create: `apps/api/src/lib/scrub.ts`, `apps/api/src/scheduled.ts`, `apps/api/test/ops.test.ts`
- Modify: `apps/api/wrangler.toml`, `apps/api/package.json` (`wrangler@^4`, `@sentry/cloudflare@^11`), `apps/api/src/index.ts`, `apps/api/src/env.ts`, `package.json` (`deploy` script), `README.md` (Deploying), `CLAUDE.md` (Layout)
- Delete: `apps/web/public/_redirects`

**Interfaces:**
- Produces: `scrubText(s: string): string` replaces every email address with `[email]` and every PAN-shaped token (`/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi`) with `[pan]`. `scrubEvent<T>(event: T): T` applies it to every string in the event.
- Produces: `keepAlive(env: Env): Promise<void>` selects `organizations?select=id&limit=1` and does nothing in demo mode.
- The default export becomes `Sentry.withSentry((env) => ({ dsn: env.SENTRY_DSN, sendDefaultPii: false, beforeSend: scrubEvent }), { fetch: app.fetch, scheduled: (_event, env, ctx) => ctx.waitUntil(keepAlive(env)) })`. `Env` gains `SENTRY_DSN?`.

- [ ] **Step 1: Write the failing tests** in `ops.test.ts`: `scrubText("x a.b@ngo.org AAATG5678B y")` is `"x [email] [pan] y"`. `scrubEvent` scrubs a nested `exception.values[0].value`. `keepAlive` with a live env and a stubbed fetch requests `https://x.invalid/rest/v1/organizations?select=id&limit=1`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. In `wrangler.toml`:
  - `name = "tele-ngo-directory"` and a current `compatibility_date`.
  - `routes = [{ pattern = "directory.teleupchaar.com", custom_domain = true }]`.
  - `[assets] directory = "../web/dist"`, `not_found_handling = "single-page-application"`, `run_worker_first = ["/api/*", "/health"]`.
  - `[triggers] crons = ["30 0 * * *"]`, which is 06:00 IST.
  - `ALLOWED_ORIGIN = "https://directory.teleupchaar.com"`.

  Root `deploy` is `npm run build && npm run deploy --workspace @tele/api`. If `wrangler dev` refuses a missing `apps/web/dist` on a clean clone, make the api `dev` script create the folder first.
- [ ] **Step 4:** Run `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Verify the single Worker.** Run `npm run build`, then `npx wrangler deploy --dry-run -c apps/api/wrangler.toml`, which should succeed. Then run `npx wrangler dev -c apps/api/wrangler.toml` and check:
  - `curl localhost:8787/` returns the app HTML.
  - `curl localhost:8787/ngo/abc` returns the same HTML.
  - `curl localhost:8787/api/taxonomy` returns JSON.
  - `curl localhost:8787/api/nope` returns `{"error":"Not found"}` with 404.
  - `curl localhost:8787/health` returns `{"ok":true,...}`.
  - `curl "localhost:8787/__scheduled?cron=30+0+*+*+*"` runs without error (start dev with `--test-scheduled`).
- [ ] **Step 6:** Rewrite README "Deploying" for Workers Builds: root `/`, build command `npm ci && npm run build`, deploy command `npx wrangler deploy -c apps/api/wrangler.toml`, the secrets from the Setup doc, and Better Stack monitors on `/` and `/health`. Update the CLAUDE.md layout line for `apps/api` ("serves the built web app and the API").
- [ ] **Step 7:** Commit `feat: serve the web app and API from one Worker at directory.teleupchaar.com`.

### Task 9: Founder marks the first ten NGOs as checked

**Files:**
- Create: `scripts/mark-checked.mjs`, `scripts/mark-checked-rows.mjs`, `scripts/mark-checked.test.mjs`
- Modify: `package.json` (`mark-checked` script), `README.md` (one paragraph)

**Interfaces:**
- Produces: `founderRows(orgId: string, pan: string, now: string): object[]` returns three verified rows, `pan`, `registration` and `vouch`. Each has `provider: "founder"` and `checked_at: now`. The `pan` row's reference is the masked PAN, and the `vouch` row's reference is `"Tele-Upchaar"`, so its badge reads "Vouched for by Tele-Upchaar". The PRD has the automatic checks re-run on these NGOs in Sprint 1.
- `npm run mark-checked -- <PAN> [<PAN> ...]` looks up each org by PAN with the service role key from `apps/api/.dev.vars`, upserts the rows on `organization_id,check_type`, and prints each display name with "marked" or "not found".

- [ ] **Step 1: Write the failing test** `mark-checked.test.mjs`: `founderRows("o1", "AAATG5678B", "2026-12-20T00:00:00Z")` has three rows with check types `pan`, `registration` and `vouch`, all `verified`, with references `"AAA****8B"`, `null` and `"Tele-Upchaar"`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. The script reuses `seed.mjs`'s env loading and REST helper; move them to a shared `scripts/lib.mjs` if both need them.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add a script for a founder to mark the first NGOs as checked`.

---

## Launch steps for a person

These steps change accounts, so the build does not do them. Sukriti does them, from the Setup doc:
- Confirm the Supabase project is in Mumbai, or recreate it there.
- Run migrations `0001` to `0005` in the SQL editor.
- Set the site URL and redirect URLs.
- Turn on Resend SMTP.
- Turn on Supabase bot protection with the Turnstile secret.
- Create the Turnstile widget.
- Set the Worker secrets.
- Connect Workers Builds.
- Add the Better Stack monitors.
- Approve the privacy notice and terms.
- Run `npm run mark-checked` for the ten NGOs.

Sprint 0 is done when a sign-in email reaches an address outside the Supabase team, the ten NGOs appear in search and see each other's contacts, and a test report reaches the team inbox.
