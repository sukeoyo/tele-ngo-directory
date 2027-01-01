export type OrgStatus = "active" | "hidden" | "suspended";
export type EntityType = "trust" | "society" | "section_8" | "other";
export type RequestStatus = "sent" | "read" | "accepted" | "declined";
export type ConfirmedVia = "referral" | "darpan_email" | "team" | "work_email" | "vouch";
export type JoinStatus = "ok" | "used_up" | "not_open" | "unknown";

/** A government record offered in the "Find your NGO" step. Never carries the record's email. */
export interface RegistryMatch {
  id: string;
  name: string;
  city: string | null;
  state_name: string | null;
  ngo_type: string | null;
  listed_org_id: string | null;
}

/**
 * One row of search. Until the contact is confirmed, `display_name` is the registered name
 * and `mission` and `open_to` are empty, so nobody can write under a real NGO's name.
 */
export interface NgoSummary {
  id: string;
  display_name: string;
  city: string | null;
  district: string | null;
  state_code: string | null;
  operates_pan_india: boolean;
  sectors: string[];
  open_to: string[];
  verified_ngo: boolean;
  contact_confirmed: boolean;
  endorsement_count: number;
  mission: string | null;
}

export interface SearchResponse {
  results: NgoSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface EndorsementSummary {
  id: string;
  endorser_id: string;
  endorser_name: string;
  note: string | null;
  created_at: string;
}

export interface NgoContact {
  name: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
}

export interface NgoProfile extends NgoSummary {
  entity_type: EntityType;
  website: string | null;
  looking_for: string | null;
  open_to_other: string | null;
  referred_by: string | null;
  member_since: string;
  endorsements: EndorsementSummary[];
  /** Present only for members, and for a confirmed NGO looking at another confirmed NGO. */
  contact?: NgoContact;
  viewer: {
    signed_in: boolean;
    can_contact: boolean;
    can_endorse: boolean;
    has_endorsed: boolean;
    is_member: boolean;
  };
}

export interface JoinInfo {
  referrer: string | null;
  status: JoinStatus;
}

export interface PublishResponse {
  id: string;
  contact_confirmed: boolean;
  /** What became of the referral code sent with the listing, or null when none was sent. */
  referral_status: JoinStatus | null;
}

export interface ReferralInfo {
  code: string;
  url: string;
  /** Null for the team's uncapped links. */
  uses_left: number | null;
  opens_at: string;
  referred: { id: string; display_name: string; contact_confirmed: boolean; created_at: string }[];
}

export interface MemberSummary {
  email: string | null;
  joined_via: "creator" | "teammate_link" | "referral_takeover" | "team";
  created_at: string;
}

export interface CollaborationRequest {
  id: string;
  from_org_id: string;
  from_org_name: string;
  to_org_id: string;
  to_org_name: string;
  subject: string;
  message: string;
  status: RequestStatus;
  created_at: string;
}

export interface MyOrg extends NgoProfile {
  status: OrgStatus;
  open_to_contact: boolean;
  contact_confirmed_via: ConfirmedVia | null;
  /** The email on the government record, masked, when a code can be sent to it. */
  darpan_email_masked: string | null;
  members: MemberSummary[];
  referral: ReferralInfo | null;
}

export interface MeResponse {
  email: string;
  org: MyOrg | null;
  inbox: CollaborationRequest[];
  sent: CollaborationRequest[];
}

export interface InviteInfo {
  org_name: string;
  /** The inviting member's email, masked. */
  invited_by: string | null;
}
