import { describe, expect, it } from "vitest";
import { demoRows } from "../src/lib/demo.js";
import { call, publish, registryId, useFreshStore } from "./helpers.js";

const AAROGYA = "Sample Aarogya Trust";
const TEAM_CODE = "tele-upchaar";

describe("registry search", () => {
  useFreshStore();

  it("finds records by part of the name, at most ten, without their email", async () => {
    const res = await call("/api/registry?q=samp");
    expect(res.status).toBe(200);
    const rows = (await res.json()) as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(10);
    for (const row of rows) expect(row).not.toHaveProperty("email");
  });

  it("needs at least two characters", async () => {
    const res = await call("/api/registry?q=s");
    expect(await res.json()).toEqual([]);
  });

  it("marks a record that is already listed", async () => {
    const { body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const rows = (await (await call("/api/registry?q=aarogya")).json()) as { name: string; listed_org_id: string | null }[];
    expect(rows.find((r) => r.name === AAROGYA)?.listed_org_id).toBe(body.id);
  });
});

describe("join links", () => {
  useFreshStore();

  it("names the team as the referrer of the team link", async () => {
    const res = await call(`/api/join/${TEAM_CODE}`);
    expect(await res.json()).toEqual({ referrer: "Tele-Upchaar", status: "ok" });
  });

  it("reports an unknown code", async () => {
    const res = await call("/api/join/no-such-code");
    expect(await res.json()).toEqual({ referrer: null, status: "unknown" });
  });
});

describe("publishing a listing", () => {
  useFreshStore();

  it("needs a signed-in person", async () => {
    const res = await call("/api/listings", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(res.status).toBe(401);
  });

  it("lists a record without a confirmed contact when there is no referral", async () => {
    const { status, body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    expect(status).toBe(201);
    expect(body.contact_confirmed).toBe(false);
    const org = demoRows("organizations").find((o) => o.id === body.id)!;
    expect(org.legal_name).toBe(AAROGYA);
    expect(org.state_code).toBe("RJ");
    expect(org.entity_type).toBe("trust");
  });

  it("confirms the contact through the team link and records the referral", async () => {
    const { body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    expect(body.contact_confirmed).toBe(true);
    expect(demoRows("referrals").filter((r) => r.referred_org_id === body.id)).toHaveLength(1);
    const link = demoRows("referral_links").find((l) => l.organization_id === body.id)!;
    expect(new Date(String(link.opens_at)).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    expect(link.uses_cap).toBe(10);
  });

  it("refuses a second listing of a record", async () => {
    const first = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const second = await publish("b@example.org", { registry_record_id: registryId(AAROGYA) });
    expect(second.status).toBe(409);
    expect(second.body.listed_org_id).toBe(first.body.id);
    expect(demoRows("organizations").filter((o) => o.registry_record_id === registryId(AAROGYA))).toHaveLength(1);
  });

  it("lets a referred person take over a listing nobody referred", async () => {
    const first = await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const second = await publish("b@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.contact_confirmed).toBe(true);
    const members = demoRows("organization_members").filter((m) => m.organization_id === first.body.id);
    expect(members.map((m) => m.user_id)).toEqual(["demo-b@example.org"]);
  });

  it("does not let a referral take over a confirmed listing", async () => {
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    const second = await publish("b@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    expect(second.status).toBe(409);
  });

  it("still publishes, unconfirmed, when the link is used up", async () => {
    const referrer = demoRows("organizations").find((o) => o.contact_confirmed_at)!;
    const link = demoRows("referral_links").find((l) => l.organization_id === referrer.id)!;
    for (let i = 0; i < 10; i++) {
      demoRows("referrals").push({ id: `r${i}`, code: link.code, referred_org_id: `x${i}`, created_at: new Date().toISOString(), removed_at: null });
    }
    const { status, body } = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: link.code });
    expect(status).toBe(201);
    expect(body.contact_confirmed).toBe(false);
  });

  it("does not confirm through a newly referred NGO's link before it opens", async () => {
    const parent = await publish("a@example.org", { registry_record_id: registryId(AAROGYA), referral_code: TEAM_CODE });
    const code = demoRows("referral_links").find((l) => l.organization_id === parent.body.id)!.code;
    const child = await publish("b@example.org", { registry_record_id: registryId("Sample Saathi Foundation"), referral_code: code });
    expect(child.body.contact_confirmed).toBe(false);
  });

  it("refuses a person who already belongs to a listing", async () => {
    await publish("a@example.org", { registry_record_id: registryId(AAROGYA) });
    const again = await publish("a@example.org", { registry_record_id: registryId("Sample Saathi Foundation") });
    expect(again.status).toBe(409);
  });

  it("adds an NGO that is not in the records", async () => {
    const manual = { legal_name: "Udaan Trust", entity_type: "trust", state_code: "RJ", city: "Ajmer" };
    const { status, body } = await publish("a@example.org", { manual });
    expect(status).toBe(201);
    expect(demoRows("organizations").find((o) => o.id === body.id)?.registry_record_id ?? null).toBeNull();
  });
});
