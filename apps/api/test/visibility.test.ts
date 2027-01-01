import { describe, expect, it } from "vitest";
import { demoRows } from "../src/lib/demo.js";
import { call, demoToken, json, publish, registryId, useFreshStore } from "./helpers.js";

const TEAM_CODE = "tele-upchaar";
const AAROGYA = "Sample Aarogya Trust";

/** A sample listing with a confirmed contact, and the email of its member. */
function confirmedSample() {
  const org = demoRows("organizations").find((o) => o.contact_confirmed_at)!;
  const member = demoRows("organization_members").find((m) => m.organization_id === org.id)!;
  return { id: org.id as string, email: String(member.user_id).replace(/^demo-/, "") };
}

async function search(qs = "") {
  const res = await call(`/api/ngos${qs}`);
  return (await res.json()) as { results: Record<string, unknown>[]; total: number };
}

describe("what the public sees", () => {
  useFreshStore();

  it("unconfirmed listing returns registry facts only", async () => {
    const { body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const profile = (await (await call(`/api/ngos/${body.id}`)).json()) as Record<string, unknown>;
    expect(profile.display_name).toBe(AAROGYA);
    expect(profile.verified_ngo).toBe(true);
    expect(profile.contact_confirmed).toBe(false);
    expect(profile.mission).toBeNull();
    expect(profile.website).toBeNull();
    expect(profile.looking_for).toBeNull();
    expect(profile.open_to).toEqual([]);
    expect(profile).not.toHaveProperty("contact");
    const hit = (await search("?q=aarogya")).results.find((r) => r.id === body.id)!;
    expect(hit.mission).toBeNull();
  });

  it("hides a listing with no record and no confirmed contact", async () => {
    const manual = { legal_name: "Udaan Trust", entity_type: "trust", state_code: "RJ" };
    const { body } = await publish("a@example.org", { manual });
    expect((await search("?q=udaan")).results).toHaveLength(0);
    expect((await call(`/api/ngos/${body.id}`)).status).toBe(404);
  });

  it("shows a member their own hidden listing", async () => {
    const manual = { legal_name: "Udaan Trust", entity_type: "trust", state_code: "RJ" };
    const { body } = await publish("a@example.org", { manual });
    const res = await call(`/api/ngos/${body.id}`, { headers: { authorization: demoToken("a@example.org") } });
    expect(res.status).toBe(200);
  });

  it("filters by what an NGO is open to", async () => {
    const { body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE, open_to: ["training"] });
    const { results } = await search("?open_to=training");
    expect(results.map((r) => r.id)).toContain(body.id);
    for (const r of results) expect(r.open_to).toContain("training");
  });

  it("ranks confirmed listings above unconfirmed ones", async () => {
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    await publish("b@example.org", { registry_record_id: registryId("Sample Sahyog Trust"), referral_code: TEAM_CODE });
    const { results } = await search("?q=sample");
    const firstUnconfirmed = results.findIndex((r) => !r.contact_confirmed);
    const lastConfirmed = results.map((r) => r.contact_confirmed).lastIndexOf(true);
    expect(lastConfirmed).toBeLessThan(firstUnconfirmed);
  });

  it("filters to Verified NGOs", async () => {
    const { results } = await search("?verified_ngo=true");
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) expect(r.verified_ngo).toBe(true);
  });
});

describe("reaching out", () => {
  useFreshStore();

  it("shows the contact to a confirmed NGO", async () => {
    const target = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    const viewer = confirmedSample();
    const profile = (await (await call(`/api/ngos/${target.body.id}`, { headers: { authorization: demoToken(viewer.email) } })).json()) as {
      contact?: Record<string, unknown>;
      viewer: { can_contact: boolean };
    };
    expect(profile.viewer.can_contact).toBe(true);
    expect(profile.contact).toMatchObject({ name: "Priya Sharma", whatsapp: "98765 43210", email: "a@example.org" });
  });

  it("refuses a request from an unconfirmed NGO", async () => {
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const target = confirmedSample();
    const res = await call(`/api/ngos/${target.id}/contact`, json({ subject: "Health camps", message: "We would like to run joint health camps." }, demoToken("a@example.org")));
    expect(res.status).toBe(403);
  });

  it("refuses a request to an unconfirmed NGO", async () => {
    const target = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const viewer = confirmedSample();
    const res = await call(`/api/ngos/${target.body.id}/contact`, json({ subject: "Health camps", message: "We would like to run joint health camps." }, demoToken(viewer.email)));
    expect(res.status).toBe(403);
  });

  it("delivers a request between confirmed NGOs", async () => {
    const target = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    const viewer = confirmedSample();
    const res = await call(`/api/ngos/${target.body.id}/contact`, json({ subject: "Health camps", message: "We would like to run joint health camps." }, demoToken(viewer.email)));
    expect(res.status).toBe(201);
    const me = (await (await call("/api/me", { headers: { authorization: demoToken("a@example.org") } })).json()) as { inbox: unknown[] };
    expect(me.inbox).toHaveLength(1);
  });
});

describe("the referrer's controls", () => {
  useFreshStore();

  it("removing a referral clears that NGO's confirmation", async () => {
    const referrer = confirmedSample();
    const code = demoRows("referral_links").find((l) => l.organization_id === referrer.id)!.code;
    const child = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: code });
    expect(child.body.contact_confirmed).toBe(true);
    const res = await call(`/api/me/referrals/${child.body.id}`, { method: "DELETE", headers: { authorization: demoToken(referrer.email) } });
    expect(res.status).toBe(200);
    const org = demoRows("organizations").find((o) => o.id === child.body.id)!;
    expect(org.contact_confirmed_at).toBeNull();
  });

  it("shows the referrer its link and the NGOs it referred", async () => {
    const referrer = confirmedSample();
    const code = demoRows("referral_links").find((l) => l.organization_id === referrer.id)!.code;
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: code });
    const me = (await (await call("/api/me", { headers: { authorization: demoToken(referrer.email) } })).json()) as {
      org: { referral: { uses_left: number; url: string; referred: { display_name: string }[] } };
    };
    expect(me.org.referral.uses_left).toBe(9);
    expect(me.org.referral.url).toContain(`/join/${code}`);
    expect(me.org.referral.referred.map((r) => r.display_name)).toEqual(["Aarogya"]);
  });

  it("gives a newly referred NGO a link that opens later", async () => {
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    const me = (await (await call("/api/me", { headers: { authorization: demoToken("a@example.org") } })).json()) as {
      org: { referral: { opens_at: string }; contact_confirmed_via: string };
    };
    expect(me.org.contact_confirmed_via).toBe("referral");
    expect(new Date(me.org.referral.opens_at).getTime()).toBeGreaterThan(Date.now());
  });
});
