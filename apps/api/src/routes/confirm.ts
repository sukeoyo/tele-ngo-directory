import { Hono } from "hono";
import { CODE_ATTEMPTS, CODE_MINUTES, CODE_RESEND_MINUTES, maskEmail, verifyCodeSchema } from "@tele/shared";
import type { Env } from "../env.js";
import { eq, insert, remove, select, update } from "../lib/db.js";
import { getViewer } from "../lib/auth.js";
import { sendEmail } from "../lib/email.js";
import { rateLimit } from "../lib/redis.js";
import { confirmContact } from "../lib/referrals.js";
import { sha256, sixDigitCode } from "../lib/tokens.js";

/** Confirms a listing's contact with a code sent to the email on its government record. */
export const confirm = new Hono<{ Bindings: Env }>();

async function recordEmail(env: Env, orgId: string): Promise<{ email: string | null; confirmed: boolean }> {
  const orgs = await select<{ registry_record_id: string | null; contact_confirmed_at: string | null }[]>(
    env,
    "organizations",
    `id=${eq(orgId)}&select=registry_record_id,contact_confirmed_at`,
  );
  const org = orgs[0];
  if (!org?.registry_record_id) return { email: null, confirmed: Boolean(org?.contact_confirmed_at) };
  const records = await select<{ email: string | null }[]>(env, "registry_records", `id=${eq(org.registry_record_id)}&select=email`);
  return { email: records[0]?.email ?? null, confirmed: Boolean(org.contact_confirmed_at) };
}

confirm.post("/email-code", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "Publish your listing first." }, 401);
  const { email, confirmed } = await recordEmail(c.env, viewer.org.id);
  if (confirmed) return c.json({ error: "Your contact is already confirmed." }, 400);
  if (!email) return c.json({ error: "Your NGO's record has no email we can send a code to." }, 400);
  if (!(await rateLimit(c.env, `rl:code:${viewer.org.id}`, 3, 3600))) {
    return c.json({ error: "Too many codes sent. Try again in an hour." }, 429);
  }

  // Without this wait, asking again would reset the tries, and each code emails the NGO's real address.
  const last = await select<{ created_at: string }[]>(c.env, "contact_codes", `organization_id=${eq(viewer.org.id)}&select=created_at`);
  if (last[0] && Date.now() - new Date(last[0].created_at).getTime() < CODE_RESEND_MINUTES * 60_000) {
    return c.json({ error: `We sent a code less than ${CODE_RESEND_MINUTES} minutes ago. Check that inbox, including spam.` }, 429);
  }

  const code = sixDigitCode();
  const sent = await sendEmail(c.env, {
    to: email,
    subject: `Your code for the Tele-Upchaar NGO Directory: ${code}`,
    text:
      `${viewer.org.display_name} is being listed on the Tele-Upchaar NGO Directory.\n\n` +
      `If you asked for this, give this code to the person setting up the listing: ${code}\n\n` +
      `It works for ${CODE_MINUTES} minutes. If you did not expect this email, you can ignore it.`,
  });
  if (!sent) return c.json({ error: "We could not send the email. Try again later." }, 502);

  await remove(c.env, "contact_codes", `organization_id=${eq(viewer.org.id)}`);
  await insert(
    c.env,
    "contact_codes",
    {
      organization_id: viewer.org.id,
      code_hash: await sha256(code),
      sent_to: email,
      expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
      attempts: 0,
    },
    false,
  );
  return c.json({ sent_to: maskEmail(email) });
});

confirm.post("/email-code/verify", async (c) => {
  const viewer = await getViewer(c);
  if (!viewer?.org) return c.json({ error: "Publish your listing first." }, 401);
  const parsed = verifyCodeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Enter the 6-digit code." }, 400);

  const rows = await select<{ code_hash: string; expires_at: string; attempts: number }[]>(
    c.env,
    "contact_codes",
    `organization_id=${eq(viewer.org.id)}&select=code_hash,expires_at,attempts`,
  );
  const row = rows[0];
  if (!row) return c.json({ error: "Ask for a new code first." }, 400);
  if (row.attempts >= CODE_ATTEMPTS) return c.json({ error: "Too many wrong codes. Ask for a new one." }, 429);
  if (new Date(row.expires_at).getTime() <= Date.now()) return c.json({ error: "This code has expired. Ask for a new one." }, 410);

  // Take one try before checking, and only if no other request took it first, so guesses sent together still count.
  const claimed = await update<unknown[]>(c.env, "contact_codes", `organization_id=${eq(viewer.org.id)}&attempts=eq.${row.attempts}`, {
    attempts: row.attempts + 1,
  });
  if (claimed.length === 0) return c.json({ error: "Too many tries at once. Wait a moment and try again." }, 429);
  if ((await sha256(parsed.data.code)) !== row.code_hash) return c.json({ error: "That code is not right." }, 400);
  await remove(c.env, "contact_codes", `organization_id=${eq(viewer.org.id)}`);
  await confirmContact(c.env, viewer.org.id, "darpan_email");
  return c.json({ contact_confirmed: true });
});
