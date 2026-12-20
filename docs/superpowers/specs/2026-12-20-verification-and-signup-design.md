# Verification and sign-up design

This design replaces the verification part of PRD v2 (the PAN check, email domain check, registration certificate check and the Verified organisation rule) and describes how an NGO signs up. The rest of PRD v2 still applies.

## Intent

The directory is a central place where NGOs find each other and reach out to collaborate. That only works if NGOs trust that the listings are real. The security layer has to show two things: the NGO exists, and the person who added it belongs to it. It has to do this without a paid PAN check, and without asking the person for documents or accounts they may not have, because the person is often an employee, not a founder, and many NGOs work over WhatsApp rather than email.

## Goals

- A person whom a trusted NGO or the Tele-Upchaar team refers has a confirmed contact as soon as they finish signing up, with no documents.
- Existence is checked against government records in the backend, with nothing for the person to do beyond picking their NGO from a list.
- A stranger who finds the website cannot use the directory to look legitimate or to reach other NGOs until someone trustworthy has checked them.
- Sign-up takes a few short screens and works for an employee with a personal Gmail.
- The directory stays free to run during the pilot.

## Non-goals

- Proving a person's legal identity. No Aadhaar, no government ID, ever.
- Checking tax status (12A, 80G) or finances. Those stay in PRD Sprint 3.
- WhatsApp sign-in and automatic WhatsApp messages in the pilot.
- Searching the web for signals about an NGO in the pilot.

## Anti-goals

- A sign-up that asks the person to upload documents, post a code on a website or social page, or connect a social account. These were considered and rejected as too much work, and because an employee often lacks the access.
- One referral link turning into hundreds of accounts.
- A score that hides why an NGO is trusted. Listings show facts.

## Constraints

- Free tiers only, as in the Setup doc. Cloudflare Workers, Supabase (Mumbai), Resend for sign-in email.
- Government portals are not scraped. Only files the government publishes for download are used, after their reuse licence is checked.
- India's Digital Personal Data Protection Act applies. A contact person gives consent themselves.
- Contact details are visible only between NGOs whose contacts are confirmed.

## Approaches considered

| Approach | Outcome |
|---|---|
| Paid PAN check against Income Tax records (PRD v2) | Dropped. It costs money per NGO, and employees often do not have the PAN to hand. |
| Government record plus an approval link sent to the email on that record | Dropped as the main route. Many NGOs have no official email that anyone reads, and waiting for approval stalls the listing. |
| Upload a registration certificate, read by AI | Kept only as an optional extra. Too much work for an employee, and a certificate's details are public, so it proves little. |
| Post a code on the NGO's website or social page, or connect Instagram or Facebook | Rejected. Too much work, and an employee often has no access to those accounts. |
| Weak signals from the public web (website, domain age, donation platforms, news) | Deferred. A fallback for strangers after the pilot. |
| **Government records for existence, referral links from trusted NGOs for trust** | **Chosen.** Nothing to upload, nothing to wait for, free, and trust grows outward from people who know each other. |

## Design

### Primary sources: is the NGO real?

These records are loaded into a registry table in Supabase and refreshed monthly. Keep only the columns the directory uses. The full Darpan file is about 3 lakh rows, estimated at 100 to 200 MB of the 500 MB free database.

| Source | Covers | Fields used |
|---|---|---|
| NGO Darpan (NITI Aayog) | Trusts, societies and Section 8 companies that registered on Darpan | Darpan ID, name, city, state, district, registration authority, registration number, type, date of registration, fields of work |
| Company register (data.gov.in) | Section 8 companies | CIN, name, state, status |
| FCRA list (Ministry of Home Affairs) | NGOs registered to receive foreign funds | FCRA number, name, state, status |

A match gives the listing the "Verified NGO" badge. The record's ID is not shown. The NGO's email in the Darpan record is never shown; it is used only to send a confirmation code (below).

Before loading, check the reuse terms. The Darpan files found so far come through Dataful, a third-party site with its own terms. Prefer an official download if one exists.

### Two separate facts: the NGO and the person

- **Verified NGO** is a badge on the listing. It appears when the NGO matches a government record.
- **Contact confirmed** is a label for the person. It appears when the person who registered shows they belong to the NGO. Contact details, requests, the WhatsApp button and referring other NGOs open only after it.

| NGO | Person | Public listing shows | Can contact others, be contacted, refer |
|---|---|---|---|
| Matches a record | Confirmed | Everything, with "Verified NGO" | Yes |
| Matches a record | Not confirmed | Only facts from the record (name, place, type, areas of work), "Contact not yet confirmed" | No |
| No record | Confirmed | Everything, no badge | Yes |
| No record | Not confirmed | Hidden | No |

The person's own text (mission, website, tags) is public only after the contact is confirmed, so an impostor cannot write under a real NGO's name.

Ways to confirm the contact:

1. Arrive through a referral link (below). Confirmed on sign-up.
2. A code sent to the email on the Darpan record, shown masked (for example s****@gmail.com). A founder confirms directly; an employee asks the founder to pass on the code.
3. A work email on the NGO's own domain, where the domain was registered at least a year ago. (After the pilot.)
4. A vouch from an NGO whose contact is confirmed. (After the pilot.)
5. A short call with the Tele-Upchaar team, who confirm it with a script.

### Referral links

- Each NGO whose contact is confirmed has one referral link carrying its code, for example `directory.teleupchaar.com/join/aashray-7K3M`. The dashboard has "Refer an organisation", which opens the phone's share menu (WhatsApp, email, SMS) or copies the link.
- Whoever signs up through the link is recorded as referred by that NGO, whoever forwarded it.
- Each NGO can refer 10 organisations in total, shown as "10 uses left". The Tele-Upchaar team's link has no cap, and the team can raise an NGO's cap.
- A newly referred NGO's own referral link opens 30 days after it joined, so a bad actor cannot multiply accounts quickly.
- The referring NGO sees every NGO that joined through its link, with a Remove button. Removing one clears its contact confirmation, unless another route confirmed it.
- The label "Referred by Aashray" is public, so the referrer's name is attached to everyone it brings in.
- Reports are stored and sent to the team in Sprint 0. Hiding a listing after three reports stays in Sprint 1, as in the Timeline. When a referred NGO is hidden or removed, its own referrals keep their state, and the team reviews them. Contact confirmation is stored when it is granted, not recalculated down the referral chain.
- A vouch (after the pilot) uses one of the voucher's 10 uses, like a referral.
- The Tele-Upchaar team's link replaces "a founder marks the first ten NGOs as checked".

### Sign-up flow

Sign-in comes last, as the publish step. What the person types is kept in the browser, so nothing is lost if they leave.

1. **Find your NGO.** A search box over the registry. Each result shows the name, city, registration number or Darpan ID, and type, because many NGOs share a name (Darpan has at least six called Aashray). "Not here? Add it yourself" leads to a short manual form.
2. **Check your details.** Fields from the record are filled in. The person adds a display name, mission and website. PAN is not asked for.
3. **What you do and what you want.** Areas of work: a multi-select of the existing sectors. Open to: a multi-select of Collaborations, Volunteers, Partnerships, Implementation partner, Referrals, Knowledge sharing, Joint funding bids, Training, Equipment and supplies, Venue or space, Technology, Research and data, Other (Other lets the NGO type its own). Looking for: one optional short line of free text. Search and filters use the first two directly.
4. **Contact person.** "Me" or "Someone else on our team". Someone else gets a share link through the phone's share menu or Copy link, with a ready-made message. When they open it and sign in, they confirm their own name, role and consent, and become a member of the listing. The link works once and expires after 7 days. Until they confirm, the person registering stays the contact.
5. **Publish.** "Continue with Google" or "Email me a link". The person confirms they are 18 or older. The listing goes live in the state its route earns.

### One listing per NGO

Each government record has at most one listing. When someone picks an NGO that is already listed:

- If they arrived through a referral link and the listing has no referred member, they take it over. The earlier members are removed and told, and can file a report.
- Otherwise they tap "Ask to join". The listing's members get the request in their dashboard and approve or decline it, as with the teammate link.

An account is linked to a listing only through membership: as the person who created it, a teammate who opened a share link, or an approved join request. Linking an account to a listing because the emails match (`claim_organization` today) is removed.

My call: these collision rules follow the PRD's membership and takeover rules.

### Sign-in

- Pilot: Google sign-in and an email link, both through Supabase. Sign-in email goes through Resend.

### The Tele-Upchaar team

The team are admins, listed in the PRD's `admins` table, not an NGO listing. Each admin has an uncapped referral link labelled "Referred by Tele-Upchaar". During the pilot, admins raise caps, confirm a contact after a call, and review referrals with small scripts and the Supabase SQL editor. The admin screen stays in Sprint 1. My call.
- Later: a WhatsApp code (about ₹0.14 a code through Meta), for NGOs that do not use email.

### Reaching out

- **Message on WhatsApp**: a button that opens the sender's own WhatsApp with the NGO's contact number and a ready-made message. Free, no setup.
- **Request in the website**: saved in both dashboards, with an email to the receiving NGO.
- Both appear only between NGOs whose contacts are confirmed. The website does not send WhatsApp or SMS itself in the pilot.

### What a listing shows about trust

A list of facts, not a score. For example: "Verified NGO · Contact confirmed · Referred by Aashray · Member since Dec 2026".

### Look

The UI follows the structure of Apollo's search screen in Tele-Upchaar's own colours and logo: a narrow menu on the left, filters on the left of the search page, results in a clean list, and a side panel with the NGO's profile and a "Request collaboration" button. Mockups come before building the screens. The founders approve them. Backend work does not wait for them.

### Report and feedback messages

Reports and feedback are stored in the database, and a copy goes to `teleupchaar@gmail.com` through Web3Forms, which the main website already uses. They do not depend on `@teleupchaar.com` mailboxes.

## Relation to the Sprint 0 plan

This design replaces Tasks 2, 3, 4 and 9 of `docs/superpowers/plans/2026-12-20-sprint-0-launch.md` and changes Task 7's email to Web3Forms. Task 8 (one Worker) is done. The plan is rewritten after this design is approved. My call on order: the launch needs the team's referral link, the new sign-up flow and Google sign-in. The registry search is built against a sample file and goes live when the licence is cleared; until then, the first NGOs use "Add it yourself" with the team's link, which confirms their contacts anyway.

## Later

- Website and domain-age signals for NGOs that give a website.
- A web search, once per NGO, for strangers with no record and no referral.
- WhatsApp sign-in.
- 12A, 80G and FCRA details, as in PRD Sprint 3.

## Left to the builder

- Table and column names, and how the registry import runs (a script run by hand each month is enough for the pilot).
- Search matching for "Find your NGO" (the trigram index the repo already uses is a reasonable start).
- Exact wording of screens and messages, kept short and plain.
- Rate limits on sign-up, and Turnstile placement, following the Sprint 0 plan.
