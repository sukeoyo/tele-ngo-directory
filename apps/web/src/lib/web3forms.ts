import { TEAM_EMAIL } from "./format.js";

// Report and feedback messages go to the team's inbox through Web3Forms, as on the main website.
const KEY = import.meta.env.VITE_WEB3FORMS_KEY;

export const formsEnabled = Boolean(KEY);

/** Sends a message to the team. Returns false when it was not sent. */
export async function sendToTeam(subject: string, fields: Record<string, string>): Promise<boolean> {
  if (!KEY) return false;
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ access_key: KEY, subject, from_name: "NGO Directory", ...fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** A mailto link to the team, for when the form cannot send. */
export const mailTeam = (subject: string, body = "") =>
  `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
