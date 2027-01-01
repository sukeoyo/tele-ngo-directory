import { Hono } from "hono";
import { contactSchema, endorseSchema, searchSchema } from "@tele/shared";
import type { NgoSummary, SearchResponse } from "@tele/shared";
import type { Env } from "../env.js";
import { DbError, eq, insert, remove, rpc, select } from "../lib/db.js";
import { cacheGet, cacheSet, rateLimit } from "../lib/redis.js";
import { canContact, getViewer } from "../lib/auth.js";
import { isPublic, loadOrgRow, toProfile } from "../lib/profile.js";
import { sendEmail } from "../lib/email.js";
import { siteUrl } from "../lib/referrals.js";

export const ngos = new Hono<{ Bindings: Env }>();

type SearchRow = NgoSummary & { total_count: number };

ngos.get("/", async (c) => {
  const url = new URL(c.req.url);
  const parsed = searchSchema.safeParse({
    q: url.searchParams.get("q") ?? undefined,
    sectors: url.searchParams.getAll("sectors").filter(Boolean),
    open_to: url.searchParams.getAll("open_to").filter(Boolean),
    state: url.searchParams.get("state") || undefined,
    verified_ngo: url.searchParams.get("verified_ngo") ?? undefined,
    confirmed: url.searchParams.get("confirmed") ?? undefined,
    limit: Number(url.searchParams.get("limit") ?? 20),
    offset: Number(url.searchParams.get("offset") ?? 0),
  });
  if (!parsed.success) {
    return c.json({ error: "Invalid search", issues: parsed.error.issues }, 400);
  }
  const input = parsed.data;

  const cacheKey = `search:${JSON.stringify({
    q: input.q ?? "",
    s: [...(input.sectors ?? [])].sort(),
    t: [...(input.open_to ?? [])].sort(),
    st: input.state ?? "",
    v: input.verified_ngo,
    c: input.confirmed,
    l: input.limit,
    o: input.offset,
  })}`;
  const cached = await cacheGet<SearchResponse>(c.env, cacheKey);
  if (cached) return c.json(cached);

  const rows = await rpc<SearchRow[]>(c.env, "search_ngos", {
    p_query: input.q ?? null,
    p_sectors: input.sectors?.length ? input.sectors : null,
    p_open_to: input.open_to?.length ? input.open_to : null,
    p_state: input.state ?? null,
    p_verified_ngo: input.verified_ngo,
    p_confirmed: input.confirmed,
    p_limit: input.limit,
    p_offset: input.offset,
  });

  const response: SearchResponse = {
    results: rows.map(({ total_count, ...rest }) => rest),
    total: rows[0]?.total_count ?? 0,
    limit: input.limit,
    offset: input.offset,
  };
  await cacheSet(c.env, cacheKey, response, 60);
  return c.json(response);
});

ngos.get("/:id", async (c) => {
  const viewer = await getViewer(c);
  const row = await loadOrgRow(c.env, c.req.param("id"));
  if (!row || (!isPublic(row) && viewer?.org?.id !== row.id)) return c.json({ error: "Not found" }, 404);
  return c.json(await toProfile(c.env, row, viewer));
});

/** Both sides need a confirmed contact before they can reach each other. */
async function reachableTarget(env: Env, id: string) {
  const rows = await select<{ id: string; open_to_contact: boolean; status: string; contact_confirmed_at: string | null; contact_email: string | null }[]>(
    env,
    "organizations",
    `id=${eq(id)}&select=id,open_to_contact,status,contact_confirmed_at,contact_email`,
  );
  return rows[0] ?? null;
}

ngos.post("/:id/contact", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer) return c.json({ error: "Sign in to contact organisations." }, 401);
  if (!canContact(viewer)) {
    return c.json({ error: "Confirm your contact before you send requests." }, 403);
  }

  const toId = c.req.param("id");
  if (toId === viewer.org.id) return c.json({ error: "You cannot contact your own organisation." }, 400);

  const allowed = await rateLimit(c.env, `rl:contact:${viewer.org.id}`, 20, 86400);
  if (!allowed) return c.json({ error: "Daily limit reached. Try again tomorrow." }, 429);

  const parsed = contactSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Some details need fixing", issues: parsed.error.issues }, 400);
  }

  const org = await reachableTarget(c.env, toId);
  if (!org || org.status !== "active") return c.json({ error: "Not found" }, 404);
  if (!org.contact_confirmed_at) return c.json({ error: "This NGO has not confirmed its contact yet." }, 403);
  if (!org.open_to_contact) return c.json({ error: "This organisation is not accepting requests." }, 403);

  const [request] = await insert<{ id: string }[]>(c.env, "collaboration_requests", {
    from_org_id: viewer.org.id,
    to_org_id: toId,
    subject: parsed.data.subject,
    message: parsed.data.message,
  });
  // The email says who wrote and where to read it. The message stays in the directory.
  if (org.contact_email) {
    await sendEmail(c.env, {
      to: org.contact_email,
      subject: `${viewer.org.display_name} sent you a request on the Tele-Upchaar NGO Directory`,
      text:
        `${viewer.org.display_name} would like to work with you.\n\n` +
        `Read their message and reply: ${siteUrl(c.env)}/requests\n\n` +
        `You get this email because you are the contact for your NGO's listing.`,
    });
  }
  return c.json({ id: request!.id, message: "Your request has been sent." }, 201);
});

ngos.post("/:id/endorse", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer) return c.json({ error: "Sign in to endorse organisations." }, 401);
  if (!canContact(viewer)) return c.json({ error: "Confirm your contact before you endorse." }, 403);

  const endorsedId = c.req.param("id");
  if (endorsedId === viewer.org.id) return c.json({ error: "You cannot endorse your own organisation." }, 400);
  const target = await reachableTarget(c.env, endorsedId);
  if (!target || target.status !== "active") return c.json({ error: "Not found" }, 404);
  if (!target.contact_confirmed_at) return c.json({ error: "This NGO has not confirmed its contact yet." }, 403);

  const parsed = endorseSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: "Note is too long", issues: parsed.error.issues }, 400);

  try {
    await insert(
      c.env,
      "endorsements",
      { endorser_id: viewer.org.id, endorsed_id: endorsedId, note: parsed.data.note || null },
      false,
    );
  } catch (err) {
    if (err instanceof DbError && err.status === 409) return c.json({ error: "Already endorsed." }, 409);
    if (err instanceof DbError && err.status === 404) return c.json({ error: "Not found" }, 404);
    throw err;
  }
  return c.json({ ok: true }, 201);
});

ngos.delete("/:id/endorse", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "Sign in first." }, 401);
  await remove(
    c.env,
    "endorsements",
    `endorser_id=${eq(viewer.org.id)}&endorsed_id=${eq(c.req.param("id"))}`,
  );
  return c.json({ ok: true });
});
