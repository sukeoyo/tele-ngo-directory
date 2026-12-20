import { OPEN_TO, SECTORS, STATES } from "@tele/shared";

const sectorLabels = new Map(SECTORS.map((s) => [s.slug, s.label]));
const openToLabels = new Map<string, string>(OPEN_TO.map((o) => [o.slug, o.label]));
const stateNames = new Map(STATES.map((s) => [s.code, s.name]));

export const sectorLabel = (slug: string) => sectorLabels.get(slug) ?? slug;
export const openToLabel = (slug: string) => openToLabels.get(slug) ?? slug;
export const stateName = (code: string | null | undefined) => (code ? stateNames.get(code) ?? code : null);

/** "Jaipur, Rajasthan", or "Works across India". */
export function place(o: { city?: string | null; district?: string | null; state_code: string | null; operates_pan_india?: boolean }): string {
  const parts = [o.city || o.district, stateName(o.state_code)].filter(Boolean);
  if (parts.length) return parts.join(", ");
  return o.operates_pan_india ? "Works across India" : "";
}

/** Two letters for an avatar. */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "N";
}

export const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The team's inbox, until teleupchaar.com receives mail. */
export const TEAM_EMAIL = "teleupchaar@gmail.com";
