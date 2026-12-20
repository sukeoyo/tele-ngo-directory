import { STATES } from "./regions.js";
import type { EntityType } from "./types.js";

export const REFERRAL_CAP = 10;
export const REFERRAL_WAIT_DAYS = 30;
export const INVITE_DAYS = 7;
export const CODE_MINUTES = 30;
/** Where NGOs reach the Tele-Upchaar team. */
export const TEAM_EMAIL = "teleupchaar@gmail.com";
export const CODE_ATTEMPTS = 5;
/** A new code can be asked for this many minutes after the last one. */
export const CODE_RESEND_MINUTES = 10;

/** Hides an address except its first character and domain: "s****@gmail.com". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "****";
  return `${email[0]}****${email.slice(at)}`;
}

/**
 * A wa.me link that opens the sender's WhatsApp with the number and text filled in.
 * Takes an Indian mobile number in any common format; returns null when it is not one.
 */
export function whatsappUrl(phone: string, text: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length !== 12 || !digits.startsWith("91")) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export type ReferralStatus = "ok" | "used_up" | "not_open";

/** Whether a referral link can take one more use. A null cap means an uncapped team link. */
export function referralStatus(
  link: { uses_cap: number | null; opens_at: string },
  used: number,
  now: Date,
): ReferralStatus {
  if (new Date(link.opens_at).getTime() > now.getTime()) return "not_open";
  if (link.uses_cap !== null && used >= link.uses_cap) return "used_up";
  return "ok";
}

/** The state code for a state name as government records spell it, or null. */
export function stateCodeFor(name: string | null | undefined): string | null {
  const wanted = (name ?? "").trim().toLowerCase().replace(/\s+and\s+/g, " & ");
  return STATES.find((s) => s.name.toLowerCase() === wanted)?.code ?? null;
}

/** Reads the NGO type of a government record ("Trust", "Registered Societies…", "…Sec 8/25)"). */
export function entityTypeFor(ngoType: string | null | undefined): EntityType {
  const t = (ngoType ?? "").toLowerCase();
  if (t.includes("trust")) return "trust";
  if (t.includes("societ")) return "society";
  if (t.includes("sec 8") || t.includes("section 8") || t.includes("compan")) return "section_8";
  return "other";
}

/** A referral code made from the NGO's name: "aashray-7k3m". */
export function referralCode(name: string, random: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/, "");
  return `${base || "ngo"}-${random}`;
}

export const REFERRAL_CODE_PATTERN = /^[a-z0-9-]{4,40}$/;
