import { Hono } from "hono";
import type { JoinInfo, RegistryMatch } from "@tele/shared";
import type { Env } from "../env.js";
import { rpc } from "../lib/db.js";
import { linkInfo } from "../lib/referrals.js";

export const registry = new Hono<{ Bindings: Env }>();

registry.get("/registry", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 120);
  if (q.length < 2) return c.json([] satisfies RegistryMatch[]);
  const rows = await rpc<RegistryMatch[]>(c.env, "search_registry", { p_query: q, p_limit: 10 });
  // Pick the fields by name so a record's email can never pass through.
  return c.json(
    rows.map(({ id, name, city, state_name, ngo_type, listed_org_id }) => ({ id, name, city, state_name, ngo_type, listed_org_id })),
  );
});

registry.get("/join/:code", async (c) => {
  const { referrer, status } = await linkInfo(c.env, c.req.param("code"));
  return c.json({ referrer, status } satisfies JoinInfo);
});
