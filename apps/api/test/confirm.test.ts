import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoRows } from "../src/lib/demo.js";
import { call, demoToken, json, publish, registryId, useFreshStore } from "./helpers.js";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("../src/lib/email.js", () => ({
  sendEmail: async (_env: unknown, msg: { to: string; subject: string; text: string }) => {
    sent.push(msg);
    return true;
  },
}));

const ME = "a@example.org";
const auth = (email = ME) => ({ authorization: demoToken(email) });
const lastCode = () => /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? "")?.[1] ?? "";

async function listAarogya() {
  const { body } = await publish(ME, { registry_record_id: registryId("Sample Aarogya Trust") });
  return body.id as string;
}

describe("a code to the email on the Darpan record", () => {
  useFreshStore();
  beforeEach(() => {
    sent.length = 0;
  });

  it("sends a code to the record's email and shows it masked", async () => {
    await listAarogya();
    const res = await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent_to: "a****@example.org" });
    expect(sent[0]?.to).toBe("aarogya.sample@example.org");
    expect(lastCode()).toMatch(/^\d{6}$/);
  });

  it("confirms the contact with the right code", async () => {
    const id = await listAarogya();
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    const res = await call("/api/me/confirm/email-code/verify", json({ code: lastCode() }, demoToken(ME)));
    expect(res.status).toBe(200);
    const org = demoRows("organizations").find((o) => o.id === id)!;
    expect(org.contact_confirmed_via).toBe("darpan_email");
    expect(demoRows("referral_links").some((l) => l.organization_id === id)).toBe(true);
  });

  it("refuses a wrong code", async () => {
    await listAarogya();
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    const wrong = lastCode() === "000000" ? "111111" : "000000";
    const res = await call("/api/me/confirm/email-code/verify", json({ code: wrong }, demoToken(ME)));
    expect(res.status).toBe(400);
  });

  it("stops after five wrong attempts, even for the right code", async () => {
    await listAarogya();
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    const right = lastCode();
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      expect((await call("/api/me/confirm/email-code/verify", json({ code: wrong }, demoToken(ME)))).status).toBe(400);
    }
    expect((await call("/api/me/confirm/email-code/verify", json({ code: right }, demoToken(ME)))).status).toBe(429);
  });

  it("refuses an expired code", async () => {
    await listAarogya();
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    demoRows("contact_codes")[0]!.expires_at = new Date(Date.now() - 1000).toISOString();
    const res = await call("/api/me/confirm/email-code/verify", json({ code: lastCode() }, demoToken(ME)));
    expect(res.status).toBe(410);
  });

  it("cannot send a code when the record has no email", async () => {
    await publish(ME, { registry_record_id: registryId("Sample Jan Seva Samiti") });
    const res = await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("never stores the code itself", async () => {
    await listAarogya();
    await call("/api/me/confirm/email-code", { method: "POST", headers: auth() });
    expect(JSON.stringify(demoRows("contact_codes"))).not.toContain(lastCode());
  });
});

describe("teammate links", () => {
  useFreshStore();

  async function invite() {
    await listAarogya();
    const res = await call("/api/me/invites", { method: "POST", headers: auth() });
    expect(res.status).toBe(201);
    const { url } = (await res.json()) as { url: string };
    return url.split("/invite/")[1]!;
  }

  const accept = (token: string, email = "b@example.org") =>
    call(`/api/invites/${token}/accept`, json({ name: "Ravi Kumar", role: "Coordinator", whatsapp: "91234 56789", contact_consent: true }, demoToken(email)));

  it("names the NGO the link is for", async () => {
    const token = await invite();
    const info = (await (await call(`/api/invites/${token}`)).json()) as { org_name: string };
    expect(info.org_name).toBe("Aarogya");
  });

  it("makes the person who accepts a member and the contact", async () => {
    const token = await invite();
    expect((await accept(token)).status).toBe(200);
    const org = demoRows("organizations").find((o) => o.display_name === "Aarogya")!;
    expect(org.contact_person).toBe("Ravi Kumar");
    expect(org.contact_email).toBe("b@example.org");
    expect(demoRows("organization_members").filter((m) => m.organization_id === org.id)).toHaveLength(2);
  });

  it("works once", async () => {
    const token = await invite();
    await accept(token);
    expect((await accept(token, "c@example.org")).status).toBe(404);
  });

  it("expires after seven days", async () => {
    const token = await invite();
    const row = demoRows("member_invites")[0]!;
    expect(new Date(String(row.expires_at)).getTime()).toBeGreaterThan(Date.now() + 6.9 * 86_400_000);
    row.expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await call(`/api/invites/${token}`)).status).toBe(404);
    expect((await accept(token)).status).toBe(404);
  });

  it("refuses a person who already belongs to another listing", async () => {
    const token = await invite();
    await publish("b@example.org", { registry_record_id: registryId("Sample Saathi Foundation") });
    expect((await accept(token)).status).toBe(409);
  });

  it("stores only a hash of the link", async () => {
    const token = await invite();
    expect(JSON.stringify(demoRows("member_invites"))).not.toContain(token);
  });
});
