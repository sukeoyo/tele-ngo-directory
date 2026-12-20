#!/usr/bin/env node
// Makes a Tele-Upchaar team member an admin and gives them an uncapped referral link.
//
//   node scripts/team-link.mjs <admin-user-id> [code]
//
// Find the user id in Supabase under Authentication → Users after they sign in once. The code
// defaults to "tele-upchaar", so the link is /join/tele-upchaar.
import { UUID, loadEnv, rest } from "./supabase.mjs";

const [userId, code = "tele-upchaar"] = process.argv.slice(2);
if (!userId || !UUID.test(userId) || !/^[a-z0-9-]{4,40}$/.test(code)) {
  console.error("Usage: node scripts/team-link.mjs <admin-user-id> [code of 4-40 lowercase letters, digits or hyphens]");
  process.exit(1);
}
const env = loadEnv();
const post = (table, row) =>
  rest(env, `/${table}`, { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(row) });

await post("admins", { user_id: userId });
await post("referral_links", { code, admin_user_id: userId, uses_cap: null });
const [link] = await rest(env, `/referral_links?code=eq.${code}&select=admin_user_id`);
if (link?.admin_user_id !== userId) {
  console.error(`The code ${code} already belongs to someone else. Pick another.`);
  process.exit(1);
}
console.log(`${env.site}/join/${code}`);
