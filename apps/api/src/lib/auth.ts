import type { Context } from "hono";
import type { OrgStatus } from "@tele/shared";
import type { Env } from "../env.js";
import { eq, select } from "./db.js";
import { cacheGet, cacheSet } from "./redis.js";
import { isDemo } from "./demo.js";

export interface ViewerOrg {
  id: string;
  display_name: string;
  status: OrgStatus;
  contact_confirmed: boolean;
}

export interface Viewer {
  user_id: string;
  email: string;
  org: ViewerOrg | null;
}

interface SupabaseUser {
  id: string;
  email?: string;
}

async function tokenKey(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return `sess:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function fetchUser(env: Env, token: string): Promise<SupabaseUser | null> {
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY ?? "", authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as SupabaseUser;
  return user?.id ? user : null;
}

/** The listing this person belongs to, read on every request so a confirmation shows at once. */
export async function loadOrg(env: Env, userId: string): Promise<ViewerOrg | null> {
  const members = await select<{ organization_id: string }[]>(
    env,
    "organization_members",
    `user_id=${eq(userId)}&select=organization_id`,
  );
  const orgId = members[0]?.organization_id;
  if (!orgId) return null;

  const rows = await select<{ id: string; display_name: string; status: OrgStatus; contact_confirmed_at: string | null }[]>(
    env,
    "organizations",
    `id=${eq(orgId)}&select=id,display_name,status,contact_confirmed_at`,
  );
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, display_name: row.display_name, status: row.status, contact_confirmed: row.contact_confirmed_at != null };
}

async function identify(c: Context<{ Bindings: Env }>, token: string): Promise<{ user_id: string; email: string } | null> {
  if (isDemo(c.env)) {
    if (!token.startsWith("demo:")) return null;
    const email = token.slice(5).toLowerCase();
    return { user_id: `demo-${email}`, email };
  }
  if (!c.env.SUPABASE_ANON_KEY) return null;

  const key = await tokenKey(token);
  const cached = await cacheGet<{ user_id: string; email: string }>(c.env, key);
  if (cached) return cached;

  const user = await fetchUser(c.env, token);
  if (!user?.email) return null;
  const identity = { user_id: user.id, email: user.email.toLowerCase() };
  await cacheSet(c.env, key, identity, 60);
  return identity;
}

export async function getViewer(c: Context<{ Bindings: Env }>): Promise<Viewer | null> {
  const header = c.req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const identity = await identify(c, token);
  if (!identity) return null;
  return { ...identity, org: await loadOrg(c.env, identity.user_id) };
}

/** An NGO may see contact details, send requests, endorse and refer once its contact is confirmed. */
export function canContact(viewer: Viewer | null): viewer is Viewer & { org: ViewerOrg } {
  return Boolean(viewer?.org?.contact_confirmed) && viewer!.org!.status === "active";
}
