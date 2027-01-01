import { z } from "zod";
import { SECTOR_SLUGS } from "./sectors.js";
import { STATES } from "./regions.js";
import { OPEN_TO_SLUGS } from "./openTo.js";

const STATE_CODES = STATES.map((s) => s.code) as [string, ...string[]];

/** A website: only http and https, so a link on a profile can never run script. */
const webAddress = z
  .string()
  .trim()
  .url("Enter a full URL including https://")
  .refine((v) => /^https?:\/\//i.test(v), "Enter a full URL including https://");

const flag = z.preprocess((v) => v === true || v === "true", z.boolean());

export const searchSchema = z.object({
  q: z.string().trim().max(120).optional(),
  sectors: z.array(z.string()).optional(),
  open_to: z.array(z.string()).optional(),
  state: z.string().length(2).optional(),
  verified_ngo: flag.default(false),
  confirmed: flag.default(false),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

export type SearchInput = z.infer<typeof searchSchema>;

export const contactSchema = z.object({
  subject: z.string().trim().min(3, "Add a short subject").max(140),
  message: z.string().trim().min(20, "Say a bit about what you have in mind").max(2000),
});

export type ContactInput = z.infer<typeof contactSchema>;

export const endorseSchema = z.object({
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const updateListingSchema = z.object({
  display_name: z.string().trim().min(2).max(120).optional(),
  mission: z.string().trim().min(40).max(1200).optional(),
  website: webAddress.optional().or(z.literal("")),
  sectors: z.array(z.enum(SECTOR_SLUGS as [string, ...string[]])).min(1).max(12).optional(),
  open_to: z.array(z.enum(OPEN_TO_SLUGS)).optional(),
  open_to_other: z.string().trim().max(80).optional().or(z.literal("")),
  looking_for: z.string().trim().max(200).optional().or(z.literal("")),
  contact_person: z.string().trim().min(2).max(120).optional(),
  contact_role: z.string().trim().max(80).optional().or(z.literal("")),
  contact_phone: z.string().trim().max(20).optional().or(z.literal("")),
  contact_whatsapp: z.string().trim().max(20).optional().or(z.literal("")),
  open_to_contact: z.boolean().optional(),
  district: z.string().trim().max(120).optional().or(z.literal("")),
  city: z.string().trim().max(120).optional().or(z.literal("")),
});

export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const requestStatusSchema = z.object({
  status: z.enum(["read", "accepted", "declined"]),
});

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const contactPersonSchema = z.object({
  name: z.string().trim().min(2, "Enter the contact person's name").max(120),
  role: optionalText(80),
  phone: optionalText(20),
  whatsapp: optionalText(20),
});

export const publishSchema = z
  .object({
    registry_record_id: z.string().uuid().optional(),
    manual: z
      .object({
        legal_name: z.string().trim().min(3, "Enter the full registered name").max(200),
        entity_type: z.enum(["trust", "society", "section_8", "other"]),
        state_code: z.enum(STATE_CODES),
        district: optionalText(120),
        city: optionalText(120),
      })
      .optional(),
    display_name: z.string().trim().min(2, "Enter a name").max(120),
    mission: z
      .string()
      .trim()
      .min(40, "Write at least a couple of sentences — this is what other organisations read first")
      .max(1200),
    website: webAddress.optional().or(z.literal("")),
    sectors: z
      .array(z.enum(SECTOR_SLUGS as [string, ...string[]]))
      .min(1, "Pick at least one area of work")
      .max(12, "Pick up to 12"),
    open_to: z.array(z.enum(OPEN_TO_SLUGS)).max(OPEN_TO_SLUGS.length),
    open_to_other: optionalText(80),
    looking_for: optionalText(200),
    contact: contactPersonSchema,
    confirm_adult: z.literal(true, { errorMap: () => ({ message: "Confirm you are 18 or older" }) }),
    contact_consent: z.literal(true, {
      errorMap: () => ({ message: "Confirm the contact person agreed to share these details" }),
    }),
    referral_code: z.string().trim().max(40).optional(),
  })
  .refine((d) => !!d.registry_record_id !== !!d.manual, {
    message: "Pick your NGO from the list, or add it yourself",
    path: ["registry_record_id"],
  })
  .refine((d) => !d.open_to.includes("other") || !!d.open_to_other?.trim(), {
    message: "Tell us what 'Other' means",
    path: ["open_to_other"],
  });

export type PublishInput = z.infer<typeof publishSchema>;

export const acceptInviteSchema = contactPersonSchema.extend({
  contact_consent: z.literal(true, { errorMap: () => ({ message: "Confirm you agree to be the contact" }) }),
});

export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;

export const verifyCodeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });
