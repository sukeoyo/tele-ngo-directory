import type { EntityType } from "./types.js";

export interface SampleOrg {
  legal_name: string;
  display_name: string;
  entity_type: EntityType;
  year_established: number;
  state_code: string;
  district: string;
  operates_pan_india: boolean;
  website: string | null;
  contact_email: string;
  contact_person: string | null;
  mission: string;
  sectors: string[];
  /** Whether demo mode gives it a government record, and so the Verified NGO badge. */
  in_registry: boolean;
}

// Real, publicly listed organisations with placeholder contact details. Used by the seed script and demo mode.
export const SAMPLE_ORGS: SampleOrg[] = [
  {
    legal_name: "Pratham Education Foundation",
    display_name: "Pratham",
    entity_type: "trust",
    year_established: 1995,
    state_code: "MH",
    district: "Mumbai",
    operates_pan_india: true,
    website: "https://www.pratham.org",
    contact_email: "info@example-pratham.org",
    contact_person: "Partnerships desk",
    mission:
      "Improves the quality of education for children in under-served communities, with a focus on foundational reading and arithmetic. Runs teaching-at-the-right-level programmes in partnership with state governments and measures learning outcomes at scale.",
    sectors: ["education", "children", "youth"],
    in_registry: true,
  },
  {
    legal_name: "Goonj Foundation",
    display_name: "Goonj",
    entity_type: "society",
    year_established: 1999,
    state_code: "DL",
    district: "New Delhi",
    operates_pan_india: true,
    website: "https://goonj.org",
    contact_email: "info@example-goonj.org",
    contact_person: "Collaborations team",
    mission:
      "Treats urban surplus material as a development resource, channelling it to rural communities as a reward for village-led infrastructure work. Also runs disaster relief and menstrual hygiene programmes.",
    sectors: ["rural", "disaster", "women", "livelihoods"],
    in_registry: false,
  },
  {
    legal_name: "SEWA Bharat",
    display_name: "SEWA Bharat",
    entity_type: "society",
    year_established: 1984,
    state_code: "GJ",
    district: "Ahmedabad",
    operates_pan_india: false,
    website: null,
    contact_email: "info@example-sewa.org",
    contact_person: null,
    mission:
      "A federation of Self-Employed Women's Associations organising women in the informal economy. Works on livelihood security, social protection and access to credit for workers who fall outside formal labour law.",
    sectors: ["women", "livelihoods", "microfinance", "human-rights"],
    in_registry: false,
  },
  {
    legal_name: "Wildlife Trust of India",
    display_name: "Wildlife Trust of India",
    entity_type: "trust",
    year_established: 1998,
    state_code: "UP",
    district: "Noida",
    operates_pan_india: true,
    website: null,
    contact_email: "info@example-wti.org",
    contact_person: null,
    mission:
      "Conserves wildlife and its habitat, working on elephant corridors, rapid response to animal emergencies and anti-poaching enforcement alongside state forest departments.",
    sectors: ["animal-welfare", "environment"],
    in_registry: false,
  },
  {
    legal_name: "Arghyam Foundation",
    display_name: "Arghyam",
    entity_type: "trust",
    year_established: 2001,
    state_code: "KA",
    district: "Bengaluru",
    operates_pan_india: false,
    website: null,
    contact_email: "info@example-arghyam.org",
    contact_person: null,
    mission:
      "Works on groundwater and sanitation, funding and building open data systems that let communities and local government manage aquifers rather than individual borewells.",
    sectors: ["water", "environment", "governance"],
    in_registry: false,
  },
  {
    legal_name: "Sightsavers India Trust",
    display_name: "Sightsavers India",
    entity_type: "trust",
    year_established: 1966,
    state_code: "MH",
    district: "Mumbai",
    operates_pan_india: true,
    website: null,
    contact_email: "info@example-sightsavers.org",
    contact_person: null,
    mission:
      "Prevents avoidable blindness and supports people with visual impairment into education and employment. Runs eye health programmes in partnership with district hospitals.",
    sectors: ["health", "disability", "education"],
    in_registry: false,
  },
];

export interface SampleRecord {
  source_id: string;
  name: string;
  city: string;
  state_name: string;
  ngo_type: string;
  email: string | null;
}

// Made-up government records, for demo mode and tests. Every name starts with "Sample".
export const SAMPLE_REGISTRY: SampleRecord[] = [
  { source_id: "DEMO/0001", name: "Sample Aarogya Trust", city: "Jaipur", state_name: "Rajasthan", ngo_type: "Trust", email: "aarogya.sample@example.org" },
  { source_id: "DEMO/0002", name: "Sample Saathi Foundation", city: "Lucknow", state_name: "Uttar Pradesh", ngo_type: "Private Sector Companies (Sec 8/25)", email: "saathi.sample@example.org" },
  { source_id: "DEMO/0003", name: "Sample Jan Seva Samiti", city: "Varanasi", state_name: "Uttar Pradesh", ngo_type: "Registered Societies (Non-Government)", email: null },
  { source_id: "DEMO/0004", name: "Sample Gramin Vikas Society", city: "Patna", state_name: "Bihar", ngo_type: "Registered Societies (Non-Government)", email: "gramin.sample@example.org" },
  { source_id: "DEMO/0005", name: "Sample Shiksha Sahyog Trust", city: "Pune", state_name: "Maharashtra", ngo_type: "Trust", email: null },
  { source_id: "DEMO/0006", name: "Sample Nari Shakti Sangathan", city: "Bhopal", state_name: "Madhya Pradesh", ngo_type: "Registered Societies (Non-Government)", email: "narishakti.sample@example.org" },
  { source_id: "DEMO/0007", name: "Sample Swasthya Seva Foundation", city: "Khalilabad", state_name: "Uttar Pradesh", ngo_type: "Private Sector Companies (Sec 8/25)", email: "swasthya.sample@example.org" },
  { source_id: "DEMO/0008", name: "Sample Bal Vikas Trust", city: "Kolkata", state_name: "West Bengal", ngo_type: "Trust", email: null },
  { source_id: "DEMO/0009", name: "Sample Hariyali Society", city: "Dehradun", state_name: "Uttarakhand", ngo_type: "Registered Societies (Non-Government)", email: "hariyali.sample@example.org" },
  { source_id: "DEMO/0010", name: "Sample Disha Foundation", city: "Ahmedabad", state_name: "Gujarat", ngo_type: "Private Sector Companies (Sec 8/25)", email: null },
  { source_id: "DEMO/0011", name: "Sample Sahyog Trust", city: "Udaipur", state_name: "Rajasthan", ngo_type: "Trust", email: "sahyog.sample@example.org" },
  { source_id: "DEMO/0012", name: "Sample Asha Kiran Society", city: "Chennai", state_name: "Tamil Nadu", ngo_type: "Registered Societies (Non-Government)", email: null },
];
