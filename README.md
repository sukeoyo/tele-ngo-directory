# Tele-Upchaar NGO Directory

A directory where Indian NGOs find each other and reach out to work together.

Existing platforms serve donors (Give.do), compliance (NGO Darpan) or opportunity listings (NGOBOX). None help an NGO working on child nutrition in Bihar find a peer in the next district and actually reach them. This directory is that missing piece. It checks each listed NGO against government records, and the NGOs already on it confirm the newcomers by inviting them.

## What it does

- **Find NGOs** by name, place, area of work, what they are open to (collaborations, volunteers, partnerships and more) and state. Results show as a table, and a row opens the NGO's profile in a side panel.
- **List an NGO** in five short steps: find it in the government records, describe it, pick its areas of work and what it is open to, name a contact person, and publish. Signing in, with Google or an email link, is the last step.
- **Reach out** with a WhatsApp button or a request sent through the site. The receiving NGO gets an email and sees the request under Requests.
- **Invite a teammate** with a link that works once for 7 days. The person who opens it joins the listing and becomes its contact.
- **Refer an NGO** with the listing's own link. An NGO that joins through it is confirmed at once.

## The trust model

A listing shows two separate facts:

| Label | Means | How it is set |
| --- | --- | --- |
| **Verified NGO** | The NGO is in a government record (NGO Darpan, the company register or the FCRA list) | The person picks it from the records while listing |
| **Contact confirmed** | The person behind the listing belongs to the NGO | A referral, a code sent to the email on the Darpan record, or a call with the Tele-Upchaar team |

What each state allows:

- **Contact confirmed, with or without Verified NGO:** the listing shows in full, ranks first, and can see other NGOs' contact details and send requests.
- **Verified NGO alone:** the listing shows only the facts from the government record (name, place, type, areas of work). Its own description, website and contact stay hidden until the contact is confirmed.
- **Neither:** the listing is hidden from search until the contact is confirmed.

Referral links have rules that keep them from being passed around:

- An NGO's link works for 10 NGOs in all. The Tele-Upchaar team's own link has no limit.
- An NGO that joined through a referral can refer others 30 days after it joined.
- An NGO can remove one it referred, from Refer an NGO. That clears the other NGO's confirmation if the referral gave it.
- The listing of a referred NGO shows "Referred by" the NGO that invited it.

There is no paid PAN check. The design is in `docs/superpowers/specs/2026-12-20-verification-and-signup-design.md`.

## Architecture

| Layer | Choice | Why |
| --- | --- | --- |
| Web | Vite and React | Static build, served by the same Worker as the API |
| API | Cloudflare Workers and Hono | Free tier, and the CPU budget leaves out network waits |
| Database | Supabase Postgres, Mumbai region | Bundles sign-in, and the free tier is enough |
| Sign-in | Supabase, with Google or an email link | No passwords to leak. The Worker checks each token |
| Email | Resend | Sign-in links and request alerts, from the teleupchaar.com domain |
| Feedback and reports | Web3Forms | Sends to the team's Gmail, as the main website's form does |

Search, filtering and ranking happen in the `search_ngos` SQL function, so the Worker does almost no work.

```
packages/shared      Types, areas of work, open-to tags, states, zod schemas and rules. Shared by the API and web.
apps/api             The Cloudflare Worker: the REST API, and the built web app.
apps/web             The Vite and React front end.
supabase/migrations  SQL, applied in filename order.
scripts/             Admin scripts, the migration check and their tests.
```

## Try it with no accounts

Requires Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no Supabase settings the API runs in demo mode:

- **Data:** the directory serves sample NGOs and a sample government list from memory. Everything resets when the API restarts.
- **Sign-in:** completes at once. The email you type is the account, and "Continue with Google" signs in as `demo@example.org`.
- **Referrals:** open http://localhost:5173/join/tele-upchaar to list an NGO with the team's referral link.
- **Email:** codes and other emails print in the API's log instead of being sent.

## Local setup with real services

```bash
cp apps/api/.dev.vars.example apps/api/.dev.vars
cp apps/web/.env.example apps/web/.env.local
```

1. **Create a Supabase project** in the Mumbai region. Under Project Settings, API, copy the project URL, the `anon` key and the `service_role` key.
2. **Create the tables.** In the SQL editor, run the files in `supabase/migrations` in filename order. Each one can run again safely.
3. **Set the addresses.** Under Authentication, URL Configuration, set the site URL to `http://localhost:5173`. Add `http://localhost:5173/**` to the redirect list.
4. **Turn on Google** under Authentication, Providers, Google, with a client from Google Cloud.
5. **Connect Resend.** Add `teleupchaar.com` in Resend and copy the DNS records it shows into Cloudflare. Put the Resend key into Supabase under Authentication, SMTP, and into `RESEND_API_KEY`.
6. **Fill in the settings.** Put the URL and both Supabase keys in `apps/api/.dev.vars`. Put the URL and the **anon key only** in `apps/web/.env.local`.

Then:

```bash
npm run dev
```

### Settings

| Variable | Where | What |
| --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | API | The Supabase project |
| `SITE_URL` | API | The public address, used in the links the directory hands out |
| `RESEND_API_KEY`, `MAIL_FROM` | API | Sends request alerts and confirmation codes, from an address such as `Tele-Upchaar Directory <directory@teleupchaar.com>` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | API, optional | Rate limits and a short search cache. Without them, nothing is rate limited |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Web | Sign-in |
| `VITE_WEB3FORMS_KEY` | Web, optional | Sends feedback and reports to the team. Without it, the forms open an email instead |

## Admin scripts

Each reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment or `apps/api/.dev.vars`.

```bash
npm run import:registry -- <file.csv> --source darpan    # load or update a government NGO list
node scripts/team-link.mjs <user-id> [code]              # make a team member an admin, with an unlimited referral link
node scripts/confirm-contact.mjs <organization-id>       # confirm a listing's contact after a call
```

The import expects NGO Darpan's column names. Check the licence of a file before you load it.

## Checks

```bash
npm run typecheck
npm test            # the API tests and the script tests
npm run build
npm run check:sql   # runs every migration twice on a throwaway Postgres in Docker, then the SQL checks
```

## Deploying

One Cloudflare Worker serves the web app and the API at `directory.teleupchaar.com`. It is set up in `wrangler.jsonc`, the same way as the main website, and Cloudflare deploys every push to `main`.

**Connect the repo once.**
1. In the Tele-Upchaar Cloudflare dashboard, open Workers & Pages, choose Create, then Import a repository, and pick `sukeoyo/tele-ngo-directory`.
2. Keep the root directory `/`. Set the build command to `npm run build` and the deploy command to `npx wrangler deploy`.

Cloudflare creates the `directory.teleupchaar.com` record on the first deploy.

**Build variables**, under Settings, Build, Variables. The web app reads these when it is built:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_WEB3FORMS_KEY`

**Secrets**, under Settings, Variables and Secrets. Only the Worker reads these:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY` and `MAIL_FROM`
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, which are optional

Until `SUPABASE_URL` is set, the deployed API answers every `/api` request with 503, because demo mode lets anyone sign in as anyone. Only `npm run dev` turns demo mode on.

There is one environment: demo mode on a laptop, and production. Check a new migration with `npm run check:sql` before you merge it: Supabase is linked to this repo and applies new migrations when `main` changes.

## Security model

- **Keys:** the service role key lives only in the Worker. The browser gets the anon key, and no table has a row-level security policy that lets it read anything. Every read goes through the Worker.
- **Identity:** the Worker checks every token with Supabase and works out the caller's NGO itself. A browser never sends an NGO's id to act as it.
- **Contact details:** they reach only a signed-in member of an NGO whose contact is confirmed, and only for an NGO whose contact is confirmed and that chose to share them.
- **Government records:** the email on a record is never sent to a browser. It shows masked, as `s****@example.org`.
- **Codes and links:** confirmation codes and teammate links are stored as hashes. A code expires after 30 minutes or 5 wrong tries, and a teammate link works once, for 7 days.
- **Rate limits:** publishing, requests and codes are rate limited when Upstash is set.
- **Secrets:** `.gitignore` excludes every `.env*` and `.dev.vars*` file except the `.example` templates.

## Not built yet

- Showing who has vouched for an NGO, and confirming a contact through a work email.
- Hiding a listing automatically after several reports, and a screen for the team to review listings.
- Bot checks with Cloudflare Turnstile, and error tracking.
- Sign-in with a WhatsApp code.
- Uploading registration documents.

## License

MIT
