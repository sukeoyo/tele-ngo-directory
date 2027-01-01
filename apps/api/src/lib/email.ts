import type { Env } from "../env.js";
import { isDemo } from "./demo.js";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends one email through Resend. Returns false when it was not sent.
 * In demo mode with no RESEND_API_KEY it prints the email instead, so a code can be read locally, and returns true.
 */
export async function sendEmail(env: Env, email: Email): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    if (isDemo(env)) {
      console.log(`demo email to ${email.to}: ${email.subject}\n${email.text}`);
      return true;
    }
    console.warn("email skipped: RESEND_API_KEY or MAIL_FROM is not set");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [email.to], subject: email.subject, text: email.text }),
  });
  if (!res.ok) console.warn(`email failed with status ${res.status}`);
  return res.ok;
}
