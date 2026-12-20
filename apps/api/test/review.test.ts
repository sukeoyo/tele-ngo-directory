import { beforeEach, describe, expect, it, vi } from "vitest";
import { publishSchema } from "@tele/shared";
import { demoRows } from "../src/lib/demo.js";
import { call, demoToken, json, publish, publishBody, registryId, useFreshStore } from "./helpers.js";

const sent: { to: string; subject: string; text: string }[] = [];
let emailWorks = true;
vi.mock("../src/lib/email.js", () => ({
  sendEmail: async (_env: unknown, msg: { to: string; subject: string; text: string }) => {
    if (!emailWorks) return false;
    sent.push(msg);
    return true;
  },
}));

const auth = (email: string) => ({ authorization: demoToken(email) });
const AAROGYA = () => registryId("Sample Aarogya Trust");
const lastCode = () => /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? "")?.[1] ?? "";
const wrongCode = () => (lastCode() === "000000" ? "111111" : "000000");

/** A capped link of a sample NGO that is already open. */
function cappedLink(): string {
  const link = demoRows("referral_links").find((l) => l.uses_cap === 10 && l.organization_id);
  if (!link) throw new Error("no capped sample link");
  return link.code as string;
}

beforeEach(() => {
  sent.length = 0;
  emailWorks = true;
});

describe("taking over a listing", () => {
  useFreshStore();

  it("kills the teammate links and codes of the people it removes", async () => {
    const { body: listed } = await publish("imp@example.org", { registry_record_id: AAROGYA() });
    const invite = (await (await call("/api/me/invites", { method: "POST", headers: auth("imp@example.org") })).json()) as { url: string };
    const token = invite.url.split("/").at(-1)!;
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth("imp@example.org") });

    const taken = await publish("real@example.org", { registry_record_id: AAROGYA(), referral_code: "tele-upchaar" });
    expect(taken.status).toBe(201);
    expect(taken.body.id).toBe(listed.id);

    const accept = await call(`/api/invites/${token}/accept`, json({ name: "Imp", contact_consent: true }, demoToken("imp@example.org")));
    expect(accept.status).toBe(404);
    expect(demoRows("member_invites").filter((i) => i.organization_id === listed.id && !i.used_at)).toHaveLength(0);
    expect(demoRows("contact_codes").filter((c) => c.organization_id === listed.id)).toHaveLength(0);
  });

  it("refuses a teammate link whose maker is no longer a member", async () => {
    const { body: listed } = await publish("imp@example.org", { registry_record_id: AAROGYA() });
    const invite = (await (await call("/api/me/invites", { method: "POST", headers: auth("imp@example.org") })).json()) as { url: string };
    const token = invite.url.split("/").at(-1)!;
    const members = demoRows("organization_members");
    members.splice(members.findIndex((m) => m.organization_id === listed.id), 1);

    const accept = await call(`/api/invites/${token}/accept`, json({ name: "Friend", contact_consent: true }, demoToken("friend@example.org")));
    expect(accept.status).toBe(404);
  });

  it("tells the removed contact by email", async () => {
    await publish("imp@example.org", { registry_record_id: AAROGYA() });
    await publish("real@example.org", { registry_record_id: AAROGYA(), referral_code: "tele-upchaar" });
    expect(sent.some((m) => m.to === "imp@example.org" && /taken over/i.test(m.subject))).toBe(true);
  });

  it("works when the listing's earlier referral was removed", async () => {
    const { body: listed } = await publish("first@example.org", { registry_record_id: AAROGYA(), referral_code: cappedLink() });
    const referral = demoRows("referrals").find((r) => r.referred_org_id === listed.id)!;
    referral.removed_at = new Date().toISOString();
    demoRows("organizations").find((o) => o.id === listed.id)!.contact_confirmed_at = null;

    const taken = await publish("real@example.org", { registry_record_id: AAROGYA(), referral_code: "tele-upchaar" });
    expect(taken.status).toBe(201);
    expect(taken.body.contact_confirmed).toBe(true);
  });

  it("changes nothing when the referral fails", async () => {
    const { body: listed } = await publish("imp@example.org", { registry_record_id: AAROGYA() });
    const code = cappedLink();
    const link = demoRows("referral_links").find((l) => l.code === code)!;
    link.uses_cap = 0;
    const taken = await publish("real@example.org", { registry_record_id: AAROGYA(), referral_code: code });
    expect(taken.status).toBe(409);
    expect(demoRows("organization_members").filter((m) => m.organization_id === listed.id).map((m) => m.email)).toEqual(["imp@example.org"]);
  });
});

describe("the Darpan code", () => {
  useFreshStore();

  it("checks at most five guesses, and counts each one, even when they arrive at once", async () => {
    await publish("a@example.org", { registry_record_id: AAROGYA() });
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth("a@example.org") });
    const wrong = wrongCode();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => call("/api/me/confirm/email-code/verify", json({ code: wrong }, demoToken("a@example.org")))),
    );
    const checked = results.filter((r) => r.status === 400).length;
    expect(checked).toBeGreaterThan(0);
    expect(checked).toBeLessThanOrEqual(5);
    expect(demoRows("contact_codes")[0]?.attempts).toBe(checked);
  });

  it("does not send a new code, or reset the tries, within ten minutes of the last", async () => {
    await publish("a@example.org", { registry_record_id: AAROGYA() });
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth("a@example.org") });
    await call("/api/me/confirm/email-code/verify", json({ code: wrongCode() }, demoToken("a@example.org")));
    const again = await call("/api/me/confirm/email-code", { method: "POST", headers: auth("a@example.org") });
    expect(again.status).toBe(429);
    expect(sent).toHaveLength(1);
    expect(demoRows("contact_codes")[0]?.attempts).toBe(1);
  });

  it("keeps no code when the email could not be sent", async () => {
    await publish("a@example.org", { registry_record_id: AAROGYA() });
    emailWorks = false;
    const res = await call("/api/me/confirm/email-code", { method: "POST", headers: auth("a@example.org") });
    expect(res.status).toBe(502);
    expect(demoRows("contact_codes")).toHaveLength(0);
  });
});

describe("the referral cap", () => {
  useFreshStore();

  it("holds when many NGOs sign up through one link at once", async () => {
    const code = cappedLink();
    const results = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        publish(`n${i}@example.org`, {
          display_name: `New NGO ${i}`,
          manual: { legal_name: `New NGO ${i} Trust`, entity_type: "trust", state_code: "RJ", city: "Jaipur" },
          referral_code: code,
        }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(results.filter((r) => r.body.contact_confirmed).length).toBe(10);
    expect(demoRows("referrals").filter((r) => r.code === code)).toHaveLength(10);
  });
});

describe("the publish answer", () => {
  useFreshStore();

  it("says why a referral did not confirm the contact", async () => {
    const code = cappedLink();
    demoRows("referral_links").find((l) => l.code === code)!.uses_cap = 0;
    const { status, body } = await publish("a@example.org", { registry_record_id: AAROGYA(), referral_code: code });
    expect(status).toBe(201);
    expect(body.contact_confirmed).toBe(false);
    expect(body.referral_status).toBe("used_up");
  });

  it("gives no referral status without a referral", async () => {
    const { body } = await publish("a@example.org", { registry_record_id: AAROGYA() });
    expect(body.referral_status).toBeNull();
  });
});

describe("the website field", () => {
  it("accepts only http and https addresses", () => {
    const base = { ...publishBody(), registry_record_id: "00000000-0000-4000-8000-000000000000" };
    expect(publishSchema.safeParse({ ...base, website: "javascript:alert(1)" }).success).toBe(false);
    expect(publishSchema.safeParse({ ...base, website: "data:text/html,hi" }).success).toBe(false);
    expect(publishSchema.safeParse({ ...base, website: "https://aarogya.example.org" }).success).toBe(true);
  });
});
