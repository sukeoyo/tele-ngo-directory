#!/usr/bin/env node
// Confirms a listing's contact after a call with the Tele-Upchaar team, and gives it a referral link.
//
//   node scripts/confirm-contact.mjs <organization-id>
import { UUID, loadEnv, rest } from "./supabase.mjs";

const [orgId] = process.argv.slice(2);
if (!orgId || !UUID.test(orgId)) {
  console.error("Usage: node scripts/confirm-contact.mjs <organization-id>");
  process.exit(1);
}
const env = loadEnv();
const rows = await rest(env, `/organizations?id=eq.${orgId}`, {
  method: "PATCH",
  headers: { prefer: "return=representation" },
  body: JSON.stringify({ contact_confirmed_at: new Date().toISOString(), contact_confirmed_via: "team" }),
});
if (!rows.length) {
  console.error("No listing has that id.");
  process.exit(1);
}
const links = await rest(env, `/referral_links?organization_id=eq.${orgId}&select=code`);
if (!links.length) {
  const base = rows[0].display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/, "") || "ngo";
  const code = `${base}-${crypto.randomUUID().slice(0, 4)}`;
  await rest(env, "/referral_links", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({ code, organization_id: orgId, uses_cap: 10 }) });
}
console.log(`Confirmed ${rows[0].display_name}.`);
