import { publishSchema } from "@tele/shared";
import type { EntityType, PublishInput, RegistryMatch } from "@tele/shared";

// The sign-up draft lives in localStorage so it survives the trip to Google or to an email link.

export interface Draft {
  record: RegistryMatch | null;
  manual: { legal_name: string; entity_type: EntityType; state_code: string; city: string } | null;
  display_name: string;
  mission: string;
  website: string;
  sectors: string[];
  open_to: string[];
  open_to_other: string;
  looking_for: string;
  contact_mode: "me" | "teammate";
  contact: { name: string; role: string; phone: string; whatsapp: string };
}

export const EMPTY_DRAFT: Draft = {
  record: null,
  manual: null,
  display_name: "",
  mission: "",
  website: "",
  sectors: [],
  open_to: [],
  open_to_other: "",
  looking_for: "",
  contact_mode: "me",
  contact: { name: "", role: "", phone: "", whatsapp: "" },
};

const DRAFT_KEY = "tu_draft";
const REFERRAL_KEY = "tu_referral";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the draft lasts as long as the page */
  }
}

export const loadDraft = (): Draft => ({ ...EMPTY_DRAFT, ...read<Draft>(DRAFT_KEY) });
export const saveDraft = (d: Draft) => write(DRAFT_KEY, d);
export const clearDraft = () => write(DRAFT_KEY, null);

/** The referral code from a /join link, with the name of who referred. */
export const loadReferral = () => read<{ code: string; referrer: string }>(REFERRAL_KEY);
export const saveReferral = (r: { code: string; referrer: string } | null) => write(REFERRAL_KEY, r);

export function toPublishInput(d: Draft, referral: string | undefined, consents: { adult: boolean; contact: boolean }): unknown {
  return {
    ...(d.record ? { registry_record_id: d.record.id } : {}),
    ...(d.manual ? { manual: d.manual } : {}),
    display_name: d.display_name,
    mission: d.mission,
    website: d.website,
    sectors: d.sectors,
    open_to: d.open_to,
    open_to_other: d.open_to_other,
    looking_for: d.looking_for,
    contact: d.contact,
    confirm_adult: consents.adult,
    contact_consent: consents.contact,
    ...(referral ? { referral_code: referral } : {}),
  };
}

/** Which step of the wizard owns each field. */
export const STEP_FIELDS: string[][] = [
  ["registry_record_id", "manual"],
  ["display_name", "mission", "website"],
  ["sectors", "open_to", "open_to_other", "looking_for"],
  ["contact"],
  ["confirm_adult", "contact_consent"],
];

/** Field errors for one step, keyed by dotted path. */
export function stepErrors(d: Draft, step: number): Record<string, string> {
  const parsed = publishSchema.safeParse(toPublishInput(d, undefined, { adult: true, contact: true }));
  if (parsed.success) return {};
  const fields = STEP_FIELDS[step] ?? [];
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".");
    if (fields.some((f) => path === f || path.startsWith(`${f}.`)) && !errors[path]) errors[path] = issue.message;
  }
  return errors;
}

/** The step that holds a server-reported field. */
export const stepOf = (field: string) => Math.max(STEP_FIELDS.findIndex((fs) => fs.some((f) => field === f || field.startsWith(`${f}.`))), 0);

export type { PublishInput };
