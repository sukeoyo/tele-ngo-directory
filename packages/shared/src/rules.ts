export const REFERRAL_CAP = 10;
export const REFERRAL_WAIT_DAYS = 30;
export const INVITE_DAYS = 7;
export const CODE_MINUTES = 30;
export const CODE_ATTEMPTS = 5;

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
