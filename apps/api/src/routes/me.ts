import { Hono } from "hono";
import { maskEmail, requestStatusSchema, updateListingSchema } from "@tele/shared";
import type { CollaborationRequest, MeResponse, MemberSummary } from "@tele/shared";
import type { Env } from "../env.js";
import { eq, insert, remove, select, update } from "../lib/db.js";
import { canContact, getViewer } from "../lib/auth.js";
import { loadOrgRow, toProfile } from "../lib/profile.js";
import { referralInfo } from "../lib/referrals.js";

export const me = new Hono<{ Bindings: Env }>();

interface RequestRow {
  id: string;
  from_org_id: string;
  to_org_id: string;
  subject: string;
  message: string;
  status: CollaborationRequest["status"];
  created_at: string;
  from: { display_name: string } | null;
  to: { display_name: string } | null;
}

const REQUEST_SELECT =
  "id,from_org_id,to_org_id,subject,message,status,created_at," +
  "from:organizations!from_org_id(display_name),to:organizations!to_org_id(display_name)";

const toRequest = (r: RequestRow): CollaborationRequest => ({
  id: r.id,
  from_org_id: r.from_org_id,
  from_org_name: r.from?.display_name ?? "Unknown",
  to_org_id: r.to_org_id,
  to_org_name: r.to?.display_name ?? "Unknown",
  subject: r.subject,
  message: r.message,
  status: r.status,
  created_at: r.created_at,
});

me.get("/", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer) return c.json({ error: "Sign in first." }, 401);

  if (!viewer.org) {
    const body: MeResponse = { email: viewer.email, org: null, inbox: [], sent: [] };
    return c.json(body);
  }

  const orgId = viewer.org.id;
  const [row, members, inbox, sent] = await Promise.all([
    loadOrgRow(c.env, orgId),
    select<MemberSummary[]>(c.env, "organization_members", `organization_id=${eq(orgId)}&select=email,joined_via,created_at`),
    select<RequestRow[]>(c.env, "collaboration_requests", `to_org_id=${eq(orgId)}&select=${REQUEST_SELECT}&order=created_at.desc&limit=100`),
    select<RequestRow[]>(c.env, "collaboration_requests", `from_org_id=${eq(orgId)}&select=${REQUEST_SELECT}&order=created_at.desc&limit=100`),
  ]);
  if (!row) return c.json({ error: "Not found" }, 404);

  let darpanEmail: string | null = null;
  if (row.registry_record_id) {
    const records = await select<{ email: string | null }[]>(c.env, "registry_records", `id=${eq(row.registry_record_id)}&select=email`);
    darpanEmail = records[0]?.email ? maskEmail(records[0].email) : null;
  }

  const body: MeResponse = {
    email: viewer.email,
    org: {
      ...(await toProfile(c.env, row, viewer)),
      status: row.status,
      open_to_contact: row.open_to_contact,
      contact_confirmed_via: row.contact_confirmed_via,
      darpan_email_masked: darpanEmail,
      members,
      referral: row.contact_confirmed_at ? await referralInfo(c.env, orgId) : null,
    },
    inbox: inbox.map(toRequest),
    sent: sent.map(toRequest),
  };
  return c.json(body);
});

me.patch("/", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "No listing linked to this account." }, 401);

  const parsed = updateListingSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Some details need fixing", issues: parsed.error.issues }, 400);
  }
  const { sectors, ...fields } = parsed.data;
  const patch = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === "" ? null : v]));
  if (Object.keys(patch).length === 0 && !sectors) return c.json({ error: "Nothing to update" }, 400);

  if (Object.keys(patch).length) await update(c.env, "organizations", `id=${eq(viewer.org.id)}`, patch);
  if (sectors) {
    await remove(c.env, "organization_sectors", `organization_id=${eq(viewer.org.id)}`);
    await insert(c.env, "organization_sectors", sectors.map((sector_slug) => ({ organization_id: viewer.org!.id, sector_slug })), false);
  }
  return c.json({ ok: true });
});

me.patch("/requests/:id", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "No listing linked to this account." }, 401);

  const parsed = requestStatusSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid status" }, 400);

  const rows = await update<{ id: string }[]>(
    c.env,
    "collaboration_requests",
    `id=${eq(c.req.param("id"))}&to_org_id=${eq(viewer.org.id)}`,
    { status: parsed.data.status, ...(parsed.data.status === "read" ? { read_at: new Date().toISOString() } : {}) },
  );
  if (rows.length === 0) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

/** Removes an NGO this listing referred. A confirmation that came from that referral goes with it. */
me.delete("/referrals/:orgId", async (c) => {
  const viewer = await getViewer(c);
  if (!canContact(viewer)) return c.json({ error: "Only a confirmed NGO has referrals." }, 403);

  const links = await select<{ code: string }[]>(c.env, "referral_links", `organization_id=${eq(viewer.org.id)}&select=code`);
  const code = links[0]?.code;
  if (!code) return c.json({ error: "Not found" }, 404);

  const referredId = c.req.param("orgId");
  const removed = await update<{ id: string }[]>(
    c.env,
    "referrals",
    `code=${eq(code)}&referred_org_id=${eq(referredId)}&removed_at=is.null`,
    { removed_at: new Date().toISOString() },
  );
  if (removed.length === 0) return c.json({ error: "Not found" }, 404);

  await update(c.env, "organizations", `id=${eq(referredId)}&contact_confirmed_via=eq.referral`, {
    contact_confirmed_at: null,
    contact_confirmed_via: null,
  });
  return c.json({ ok: true });
});
