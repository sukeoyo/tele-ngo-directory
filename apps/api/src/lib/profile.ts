import type { ConfirmedVia, EntityType, NgoProfile, OrgStatus } from "@tele/shared";
import type { Env } from "../env.js";
import { eq, select } from "./db.js";
import { canContact, type Viewer } from "./auth.js";
import { referredBy } from "./referrals.js";

export interface OrgRow {
  id: string;
  display_name: string;
  legal_name: string;
  entity_type: EntityType;
  mission: string | null;
  website: string | null;
  city: string | null;
  district: string | null;
  state_code: string | null;
  operates_pan_india: boolean;
  status: OrgStatus;
  open_to_contact: boolean;
  registry_record_id: string | null;
  contact_confirmed_at: string | null;
  contact_confirmed_via: ConfirmedVia | null;
  open_to: string[];
  open_to_other: string | null;
  looking_for: string | null;
  contact_email: string | null;
  contact_person: string | null;
  contact_role: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  created_at: string;
  organization_sectors: { sector_slug: string }[];
  endorsements: {
    id: string;
    endorser_id: string;
    note: string | null;
    created_at: string;
    endorser: { display_name: string } | null;
  }[];
}

export const ORG_SELECT =
  "id,display_name,legal_name,entity_type,mission,website,city,district,state_code,operates_pan_india,status," +
  "open_to_contact,registry_record_id,contact_confirmed_at,contact_confirmed_via,open_to,open_to_other,looking_for," +
  "contact_email,contact_person,contact_role,contact_phone,contact_whatsapp,created_at," +
  "organization_sectors(sector_slug)," +
  "endorsements!endorsed_id(id,endorser_id,note,created_at,endorser:organizations!endorser_id(display_name))";

export async function loadOrgRow(env: Env, id: string): Promise<OrgRow | null> {
  const rows = await select<OrgRow[]>(env, "organizations", `id=${eq(id)}&select=${ORG_SELECT}`);
  return rows[0] ?? null;
}

/** Whether anyone but a member may see this listing: active, and matched to a record or confirmed. */
export const isPublic = (row: OrgRow) =>
  row.status === "active" && (row.contact_confirmed_at != null || row.registry_record_id != null);

/**
 * The profile as this viewer may see it. Until the contact is confirmed, others see only the record's facts.
 * Contact details go to members, and to a confirmed NGO looking at another confirmed NGO.
 */
export async function toProfile(env: Env, row: OrgRow, viewer: Viewer | null): Promise<NgoProfile> {
  const isMember = viewer?.org?.id === row.id;
  const confirmed = row.contact_confirmed_at != null;
  const ownWords = confirmed || isMember;
  const reachable = confirmed && row.status === "active" && row.open_to_contact;
  const canReach = canContact(viewer) && !isMember && reachable;
  const endorsements = row.endorsements.map((e) => ({
    id: e.id,
    endorser_id: e.endorser_id,
    endorser_name: e.endorser?.display_name ?? "An organisation",
    note: e.note,
    created_at: e.created_at,
  }));

  return {
    id: row.id,
    display_name: ownWords ? row.display_name : row.legal_name,
    city: row.city,
    district: row.district,
    state_code: row.state_code,
    operates_pan_india: row.operates_pan_india,
    sectors: row.organization_sectors.map((s) => s.sector_slug).sort(),
    open_to: ownWords ? row.open_to : [],
    verified_ngo: row.registry_record_id != null,
    contact_confirmed: confirmed,
    endorsement_count: row.endorsements.length,
    mission: ownWords ? row.mission : null,
    entity_type: row.entity_type,
    website: ownWords ? row.website : null,
    looking_for: ownWords ? row.looking_for : null,
    open_to_other: ownWords ? row.open_to_other : null,
    referred_by: confirmed ? await referredBy(env, row.id) : null,
    member_since: row.created_at,
    endorsements: confirmed ? endorsements : [],
    ...(isMember || canReach
      ? {
          contact: {
            name: row.contact_person,
            role: row.contact_role,
            email: row.contact_email,
            phone: row.contact_phone,
            whatsapp: row.contact_whatsapp,
          },
        }
      : {}),
    viewer: {
      signed_in: Boolean(viewer),
      can_contact: canReach,
      can_endorse: canContact(viewer) && !isMember && confirmed,
      has_endorsed: Boolean(viewer?.org && row.endorsements.some((e) => e.endorser_id === viewer.org!.id)),
      is_member: isMember,
    },
  };
}
