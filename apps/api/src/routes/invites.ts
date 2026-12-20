import { Hono } from "hono";
import { INVITE_DAYS, acceptInviteSchema, maskEmail } from "@tele/shared";
import type { InviteInfo } from "@tele/shared";
import type { Env } from "../env.js";
import { eq, insert, select, update } from "../lib/db.js";
import { getViewer } from "../lib/auth.js";
import { siteUrl } from "../lib/referrals.js";
import { randomToken, sha256 } from "../lib/tokens.js";

const DAY_MS = 86_400_000;

interface InviteRow {
  token_hash: string;
  organization_id: string;
  created_by: string;
  expires_at: string;
  used_at: string | null;
}

/** An unused, unexpired invite for this token whose maker still belongs to the NGO, or null. */
async function liveInvite(env: Env, token: string): Promise<InviteRow | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const rows = await select<InviteRow[]>(
    env,
    "member_invites",
    `token_hash=${eq(await sha256(token))}&select=token_hash,organization_id,created_by,expires_at,used_at`,
  );
  const row = rows[0];
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) return null;
  const maker = await select<unknown[]>(
    env,
    "organization_members",
    `organization_id=${eq(row.organization_id)}&user_id=${eq(row.created_by)}&select=user_id`,
  );
  return maker.length ? row : null;
}

/** Members create links at /api/me/invites. */
export const myInvites = new Hono<{ Bindings: Env }>();

myInvites.post("/", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "Publish your listing first." }, 401);
  const token = randomToken();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * DAY_MS).toISOString();
  await insert(
    c.env,
    "member_invites",
    { token_hash: await sha256(token), organization_id: viewer.org.id, created_by: viewer.user_id, expires_at: expiresAt },
    false,
  );
  return c.json({ url: `${siteUrl(c.env)}/invite/${token}`, expires_at: expiresAt }, 201);
});

/** Teammates open and accept them at /api/invites/:token. */
export const invites = new Hono<{ Bindings: Env }>();

invites.get("/:token", async (c) => {
  const invite = await liveInvite(c.env, c.req.param("token"));
  if (!invite) return c.json({ error: "This link has expired or was already used." }, 404);
  const [orgs, members] = await Promise.all([
    select<{ display_name: string }[]>(c.env, "organizations", `id=${eq(invite.organization_id)}&select=display_name`),
    select<{ email: string | null }[]>(c.env, "organization_members", `user_id=${eq(invite.created_by)}&select=email`),
  ]);
  if (!orgs[0]) return c.json({ error: "This link has expired or was already used." }, 404);
  const email = members[0]?.email;
  return c.json({ org_name: orgs[0].display_name, invited_by: email ? maskEmail(email) : null } satisfies InviteInfo);
});

invites.post("/:token/accept", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer) return c.json({ error: "Sign in to accept the link." }, 401);
  const invite = await liveInvite(c.env, c.req.param("token"));
  if (!invite) return c.json({ error: "This link has expired or was already used." }, 404);
  if (viewer.org && viewer.org.id !== invite.organization_id) {
    return c.json({ error: `You already belong to ${viewer.org.display_name}.` }, 409);
  }

  const parsed = acceptInviteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Some details need fixing", issues: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) }, 400);
  }
  const input = parsed.data;
  const now = new Date().toISOString();

  // Mark it used first, and only if still unused, so one link cannot add two people.
  const claimed = await update<unknown[]>(c.env, "member_invites", `token_hash=${eq(invite.token_hash)}&used_at=is.null`, {
    used_at: now,
    used_by: viewer.user_id,
  });
  if (claimed.length === 0) return c.json({ error: "This link has expired or was already used." }, 404);

  if (!viewer.org) {
    await insert(c.env, "organization_members", { organization_id: invite.organization_id, user_id: viewer.user_id, email: viewer.email, joined_via: "teammate_link" }, false);
  }
  await update(c.env, "organizations", `id=${eq(invite.organization_id)}`, {
    contact_person: input.name,
    contact_role: input.role || null,
    contact_phone: input.phone || null,
    contact_whatsapp: input.whatsapp || null,
    contact_email: viewer.email,
    contact_consent_at: now,
  });
  return c.json({ ok: true, organization_id: invite.organization_id });
});
