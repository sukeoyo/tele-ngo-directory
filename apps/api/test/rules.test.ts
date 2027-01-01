import { describe, expect, it } from "vitest";
import { maskEmail, publishSchema, referralStatus, whatsappUrl } from "@tele/shared";

const DAY = 86_400_000;

describe("maskEmail", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmail("sahyog.trust@gmail.com")).toBe("s****@gmail.com");
  });
});

describe("whatsappUrl", () => {
  it.each(["98765 43210", "+91-98765-43210", "098765 43210", "919876543210"])("normalises %s", (phone) => {
    expect(whatsappUrl(phone, "Hi")).toBe("https://wa.me/919876543210?text=Hi");
  });
  it("encodes the message", () => {
    expect(whatsappUrl("9876543210", "Hi there & bye")).toBe("https://wa.me/919876543210?text=Hi%20there%20%26%20bye");
  });
  it("refuses numbers it cannot read", () => {
    expect(whatsappUrl("12345", "Hi")).toBeNull();
    expect(whatsappUrl("", "Hi")).toBeNull();
  });
});

describe("referralStatus", () => {
  const now = new Date("2027-01-10T00:00:00Z");
  const open = { uses_cap: 10, opens_at: "2027-01-01T00:00:00Z" };
  it("allows a use below the cap", () => expect(referralStatus(open, 9, now)).toBe("ok"));
  it("refuses at the cap", () => expect(referralStatus(open, 10, now)).toBe("used_up"));
  it("never caps an admin link", () => expect(referralStatus({ ...open, uses_cap: null }, 500, now)).toBe("ok"));
  it("refuses before the link opens", () =>
    expect(referralStatus({ uses_cap: 10, opens_at: new Date(now.getTime() + DAY).toISOString() }, 0, now)).toBe("not_open"));
});

const valid = {
  registry_record_id: "6f1c2b8e-0a4d-4c8e-9f2a-1b3c4d5e6f70",
  display_name: "Sahyog",
  mission: "We run health camps and referral support for families in rural Rajasthan.",
  sectors: ["health"],
  open_to: ["volunteers"],
  contact: { name: "Priya Sharma" },
  confirm_adult: true,
  contact_consent: true,
};

describe("publishSchema", () => {
  it("accepts a complete listing", () => expect(publishSchema.safeParse(valid).success).toBe(true));
  it("requires the 18+ confirmation", () => {
    const { confirm_adult: _, ...rest } = valid;
    expect(publishSchema.safeParse(rest).success).toBe(false);
  });
  it("refuses a record and a manual entry together", () => {
    const manual = { legal_name: "Sahyog Trust", entity_type: "trust", state_code: "RJ" };
    expect(publishSchema.safeParse({ ...valid, manual }).success).toBe(false);
  });
  it("needs one of a record or a manual entry", () => {
    const { registry_record_id: _, ...rest } = valid;
    expect(publishSchema.safeParse(rest).success).toBe(false);
  });
  it("asks what Other means", () => {
    expect(publishSchema.safeParse({ ...valid, open_to: ["other"] }).success).toBe(false);
    expect(publishSchema.safeParse({ ...valid, open_to: ["other"], open_to_other: "Mentoring" }).success).toBe(true);
  });
  it("refuses an unknown open-to tag", () => {
    expect(publishSchema.safeParse({ ...valid, open_to: ["money"] }).success).toBe(false);
  });
});
