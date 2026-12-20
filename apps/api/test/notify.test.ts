import { describe, expect, it, vi } from "vitest";
import { demoRows } from "../src/lib/demo.js";
import { call, demoToken, json, publish, registryId, useFreshStore } from "./helpers.js";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("../src/lib/email.js", () => ({
  sendEmail: async (_env: unknown, msg: { to: string; subject: string; text: string }) => {
    sent.push(msg);
    return true;
  },
}));

describe("a collaboration request", () => {
  useFreshStore();

  it("emails the receiving NGO's contact with a link to their requests, not the message", async () => {
    const target = await publish("a@example.org", { registry_record_id: registryId("Sample Aarogya Trust"), referral_code: "tele-upchaar" });
    const sender = demoRows("organizations").find((o) => o.contact_confirmed_at && o.id !== target.body.id)!;
    const senderEmail = String(demoRows("organization_members").find((m) => m.organization_id === sender.id)!.user_id).replace(/^demo-/, "");
    const res = await call(
      `/api/ngos/${target.body.id}/contact`,
      json({ subject: "Health camps", message: "We would like to run joint health camps in Jaipur." }, demoToken(senderEmail)),
    );
    expect(res.status).toBe(201);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("a@example.org");
    expect(sent[0]!.subject).toContain(String(sender.display_name));
    expect(sent[0]!.text).toContain("/requests");
    expect(sent[0]!.text).not.toContain("joint health camps");
  });
});
