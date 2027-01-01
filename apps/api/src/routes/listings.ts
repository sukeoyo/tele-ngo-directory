import { Hono } from "hono";
import { TEAM_EMAIL, entityTypeFor, publishSchema, stateCodeFor } from "@tele/shared";
import type { JoinStatus, PublishInput, PublishResponse } from "@tele/shared";
import type { Env } from "../env.js";
import { DbError, eq, insert, remove, select, update } from "../lib/db.js";
import { getViewer } from "../lib/auth.js";
import { rateLimit } from "../lib/redis.js";
import { sendEmail } from "../lib/email.js";
import { applyReferral, claimReferral, confirmContact, hasLiveReferral, linkInfo } from "../lib/referrals.js";

export const listings = new Hono<{ Bindings: Env }>();

interface RecordRow {
  id: string;
  name: string;
  city: string | null;
  district: string | null;
  state_name: string | null;
  ngo_type: string | null;
}

const blankToNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

/** The columns a person writes, shared by a new listing and a takeover. */
function ownFields(input: PublishInput, email: string, now: string) {
  return {
    display_name: input.display_name,
    mission: input.mission,
    website: blankToNull(input.website),
    open_to: input.open_to,
    open_to_other: input.open_to.includes("other") ? blankToNull(input.open_to_other) : null,
    looking_for: blankToNull(input.looking_for),
    contact_person: input.contact.name,
    contact_role: blankToNull(input.contact.role),
    contact_phone: blankToNull(input.contact.phone),
    contact_whatsapp: blankToNull(input.contact.whatsapp),
    contact_email: email,
    terms_accepted_at: now,
    contact_consent_at: now,
  };
}

async function setSectors(env: Env, orgId: string, sectors: string[]) {
  await remove(env, "organization_sectors", `organization_id=${eq(orgId)}`);
  await insert(env, "organization_sectors", sectors.map((sector_slug) => ({ organization_id: orgId, sector_slug })), false);
}

listings.post("/", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer) return c.json({ error: "Sign in to publish your listing." }, 401);
  if (viewer.org) return c.json({ error: `You already belong to ${viewer.org.display_name}.`, listed_org_id: viewer.org.id }, 409);

  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (!(await rateLimit(c.env, `rl:publish:${ip}`, 5, 3600))) {
    return c.json({ error: "Too many listings from this network. Try again in an hour." }, 429);
  }

  const parsed = publishSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json(
      { error: "Some details need fixing", issues: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) },
      400,
    );
  }
  const input = parsed.data;
  const now = new Date().toISOString();
  const referral = input.referral_code ? await linkInfo(c.env, input.referral_code) : null;

  let record: RecordRow | null = null;
  if (input.registry_record_id) {
    const rows = await select<RecordRow[]>(c.env, "registry_records", `id=${eq(input.registry_record_id)}&select=id,name,city,district,state_name,ngo_type`);
    record = rows[0] ?? null;
    if (!record) return c.json({ error: "We could not find that record. Search again." }, 404);

    const listed = await select<{ id: string; display_name: string; contact_email: string | null; contact_confirmed_at: string | null }[]>(
      c.env,
      "organizations",
      `registry_record_id=${eq(record.id)}&select=id,display_name,contact_email,contact_confirmed_at`,
    );
    const existing = listed[0];
    if (existing) {
      // A referred person may take over a listing that nobody has confirmed or referred.
      const canTakeOver = referral?.status === "ok" && !existing.contact_confirmed_at && !(await hasLiveReferral(c.env, existing.id));
      const refused = { error: `This NGO is already listed. Ask a member for their team link, or write to ${TEAM_EMAIL} if it is yours.`, listed_org_id: existing.id };
      if (!canTakeOver) return c.json(refused, 409);
      // Record the referral first: if the link is used up by now, nothing has changed.
      const status = await claimReferral(c.env, input.referral_code!, existing.id);
      if (status !== "ok") return c.json({ ...refused, referral_status: status }, 409);

      await Promise.all([
        remove(c.env, "organization_members", `organization_id=${eq(existing.id)}`),
        remove(c.env, "member_invites", `organization_id=${eq(existing.id)}`),
        remove(c.env, "contact_codes", `organization_id=${eq(existing.id)}`),
      ]);
      await update(c.env, "organizations", `id=${eq(existing.id)}`, ownFields(input, viewer.email, now));
      await setSectors(c.env, existing.id, input.sectors);
      await insert(c.env, "organization_members", { organization_id: existing.id, user_id: viewer.user_id, email: viewer.email, joined_via: "referral_takeover" }, false);
      await confirmContact(c.env, existing.id, "referral");
      if (existing.contact_email && existing.contact_email !== viewer.email) {
        await sendEmail(c.env, {
          to: existing.contact_email,
          subject: `Your listing of ${record.name} was taken over`,
          text:
            `Someone invited by an NGO on the Tele-Upchaar NGO Directory has taken over the listing of ${record.name}, ` +
            `which you had not confirmed. You are no longer a member of it.\n\nIf this is wrong, write to ${TEAM_EMAIL}.`,
        });
      }
      return c.json({ id: existing.id, contact_confirmed: true, referral_status: "ok" } satisfies PublishResponse, 201);
    }
  }

  const facts = record
    ? {
        registry_record_id: record.id,
        legal_name: record.name,
        entity_type: entityTypeFor(record.ngo_type),
        state_code: stateCodeFor(record.state_name),
        city: record.city,
        district: record.district,
      }
    : {
        registry_record_id: null,
        legal_name: input.manual!.legal_name,
        entity_type: input.manual!.entity_type,
        state_code: input.manual!.state_code,
        city: blankToNull(input.manual!.city),
        district: blankToNull(input.manual!.district),
      };

  let org: { id: string };
  try {
    [org] = (await insert<{ id: string }[]>(c.env, "organizations", { ...facts, ...ownFields(input, viewer.email, now), status: "active" })) as [{ id: string }];
  } catch (err) {
    if (err instanceof DbError && err.status === 409) return c.json({ error: "This NGO was just listed by someone else." }, 409);
    throw err;
  }
  await setSectors(c.env, org.id, input.sectors);
  await insert(c.env, "organization_members", { organization_id: org.id, user_id: viewer.user_id, email: viewer.email, joined_via: "creator" }, false);

  const status: JoinStatus | null = input.referral_code ? await applyReferral(c.env, input.referral_code, org.id) : null;
  return c.json({ id: org.id, contact_confirmed: status === "ok", referral_status: status } satisfies PublishResponse, 201);
});
