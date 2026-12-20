import {
  REFERRAL_CAP,
  REFERRAL_CODE_PATTERN,
  REFERRAL_WAIT_DAYS,
  referralCode,
  referralStatus,
} from "@tele/shared";
import type { ConfirmedVia, JoinStatus, ReferralInfo } from "@tele/shared";
import type { Env } from "../env.js";
import { DbError, eq, insert, select, update } from "./db.js";

export interface LinkRow {
  code: string;
  organization_id: string | null;
  admin_user_id: string | null;
  uses_cap: number | null;
  opens_at: string;
}

const DAY_MS = 86_400_000;
const TEAM_NAME = "Tele-Upchaar";

/** The public address of the directory, for links we hand out. */
export function siteUrl(env: Env): string {
  return (env.SITE_URL ?? env.ALLOWED_ORIGIN.split(",")[0] ?? "").trim().replace(/\/$/, "");
}

export async function findLink(env: Env, code: string): Promise<LinkRow | null> {
  if (!REFERRAL_CODE_PATTERN.test(code)) return null;
  const rows = await select<LinkRow[]>(env, "referral_links", `code=${eq(code)}&select=code,organization_id,admin_user_id,uses_cap,opens_at`);
  return rows[0] ?? null;
}

async function usesOf(env: Env, code: string): Promise<{ referred_org_id: string; removed_at: string | null; created_at: string }[]> {
  return select(env, "referrals", `code=${eq(code)}&select=referred_org_id,removed_at,created_at`);
}

/** Who the link belongs to, and whether it can take one more use. */
export async function linkInfo(env: Env, code: string, now = new Date()): Promise<{ link: LinkRow | null; referrer: string | null; status: JoinStatus }> {
  const link = await findLink(env, code);
  if (!link) return { link: null, referrer: null, status: "unknown" };
  if (!link.organization_id) {
    const used = (await usesOf(env, code)).length;
    return { link, referrer: TEAM_NAME, status: referralStatus(link, used, now) };
  }
  const orgs = await select<{ display_name: string; status: string; contact_confirmed_at: string | null }[]>(
    env,
    "organizations",
    `id=${eq(link.organization_id)}&select=display_name,status,contact_confirmed_at`,
  );
  const org = orgs[0];
  // A referrer that lost its own confirmation cannot vouch for anyone.
  if (!org || org.status !== "active" || !org.contact_confirmed_at) return { link, referrer: null, status: "unknown" };
  const used = (await usesOf(env, code)).length;
  return { link, referrer: org.display_name, status: referralStatus(link, used, now) };
}

/** Gives a confirmed NGO its referral link if it has none. */
async function ensureLink(env: Env, orgId: string, opensAt: Date): Promise<void> {
  const existing = await select<{ code: string }[]>(env, "referral_links", `organization_id=${eq(orgId)}&select=code`);
  if (existing.length) return;
  const orgs = await select<{ display_name: string }[]>(env, "organizations", `id=${eq(orgId)}&select=display_name`);
  const name = orgs[0]?.display_name ?? "ngo";
  for (let attempt = 0; attempt < 5; attempt++) {
    const random = crypto.randomUUID().replace(/-/g, "").slice(0, 4);
    try {
      await insert(env, "referral_links", { code: referralCode(name, random), organization_id: orgId, uses_cap: REFERRAL_CAP, opens_at: opensAt.toISOString() }, false);
      return;
    } catch (err) {
      if (!(err instanceof DbError && err.status === 409)) throw err;
    }
  }
}

/** Marks the listing's contact as confirmed and gives it a referral link. */
export async function confirmContact(env: Env, orgId: string, via: ConfirmedVia, now = new Date()): Promise<void> {
  await update(env, "organizations", `id=${eq(orgId)}`, { contact_confirmed_at: now.toISOString(), contact_confirmed_via: via });
  const opensAt = via === "referral" ? new Date(now.getTime() + REFERRAL_WAIT_DAYS * DAY_MS) : now;
  await ensureLink(env, orgId, opensAt);
}

/** Records one use of `code` for `orgId`. The database refuses a use past the link's cap. */
export async function claimReferral(env: Env, code: string, orgId: string, now = new Date()): Promise<JoinStatus> {
  const { link, status } = await linkInfo(env, code, now);
  if (!link || status !== "ok") return status;
  if (link.organization_id === orgId) return "unknown";
  try {
    await insert(env, "referrals", { code: link.code, referred_org_id: orgId }, false);
  } catch (err) {
    if (err instanceof DbError && err.status === 400) return "used_up";
    throw err;
  }
  return "ok";
}

/** Uses one referral on `orgId`. On "ok" the referral is recorded and the contact confirmed. */
export async function applyReferral(env: Env, code: string, orgId: string, now = new Date()): Promise<JoinStatus> {
  const status = await claimReferral(env, code, orgId, now);
  if (status === "ok") await confirmContact(env, orgId, "referral", now);
  return status;
}

/** The org's own link, its uses left and the NGOs it brought in. Null until it has a link. */
export async function referralInfo(env: Env, orgId: string): Promise<ReferralInfo | null> {
  const links = await select<LinkRow[]>(env, "referral_links", `organization_id=${eq(orgId)}&select=code,organization_id,admin_user_id,uses_cap,opens_at`);
  const link = links[0];
  if (!link) return null;
  const uses = await usesOf(env, link.code);
  const referred = await Promise.all(
    uses
      .filter((u) => !u.removed_at)
      .map(async (u) => {
        const rows = await select<{ id: string; display_name: string; contact_confirmed_at: string | null }[]>(
          env,
          "organizations",
          `id=${eq(u.referred_org_id)}&select=id,display_name,contact_confirmed_at`,
        );
        const org = rows[0];
        return org ? { id: org.id, display_name: org.display_name, contact_confirmed: org.contact_confirmed_at != null, created_at: u.created_at } : null;
      }),
  );
  return {
    code: link.code,
    url: `${siteUrl(env)}/join/${link.code}`,
    uses_left: link.uses_cap === null ? null : Math.max(link.uses_cap - uses.length, 0),
    opens_at: link.opens_at,
    referred: referred.filter((r): r is NonNullable<typeof r> => r !== null),
  };
}

/** The name shown as "Referred by …" on a listing, or null. */
export async function referredBy(env: Env, orgId: string): Promise<string | null> {
  const rows = await select<{ code: string; removed_at: string | null }[]>(env, "referrals", `referred_org_id=${eq(orgId)}&select=code,removed_at`);
  const referral = rows.find((r) => !r.removed_at);
  if (!referral) return null;
  const link = await findLink(env, referral.code);
  if (!link) return null;
  if (!link.organization_id) return TEAM_NAME;
  const orgs = await select<{ display_name: string }[]>(env, "organizations", `id=${eq(link.organization_id)}&select=display_name`);
  return orgs[0]?.display_name ?? null;
}

/** Whether a live referral confirmed this listing. A takeover needs a listing nobody referred. */
export async function hasLiveReferral(env: Env, orgId: string): Promise<boolean> {
  const rows = await select<{ removed_at: string | null }[]>(env, "referrals", `referred_org_id=${eq(orgId)}&select=removed_at`);
  return rows.some((r) => !r.removed_at);
}
