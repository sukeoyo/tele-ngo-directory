import { REFERRAL_CAP, SAMPLE_ORGS, SAMPLE_REGISTRY, referralCode } from "@tele/shared";
import type { Env } from "../env.js";
import { DbError } from "./errors.js";

// In-memory stand-in for PostgREST so the app runs with no accounts. Resets when the Worker restarts.
// search_ngos and search_registry mirror supabase/migrations/0003_trust_and_signup.sql.

type Row = Record<string, unknown>;

const TABLES = [
  "organizations",
  "organization_sectors",
  "endorsements",
  "collaboration_requests",
  "registry_records",
  "organization_members",
  "admins",
  "referral_links",
  "referrals",
  "member_invites",
  "contact_codes",
] as const;

type Table = (typeof TABLES)[number];
type Store = Record<Table, Row[]>;

const DEFAULTS: Partial<Record<Table, Row>> = {
  organizations: {
    owner_id: null,
    open_to_contact: true,
    registration_number: null,
    darpan_id: null,
    pan: null,
    contact_email: null,
    contact_person: null,
    contact_phone: null,
    contact_role: null,
    contact_whatsapp: null,
    website: null,
    district: null,
    city: null,
    other_sector_note: null,
    registry_record_id: null,
    contact_confirmed_at: null,
    contact_confirmed_via: null,
    open_to: [],
    open_to_other: null,
    looking_for: null,
    status: "active",
    operates_pan_india: false,
    year_established: null,
  },
  endorsements: { note: null },
  collaboration_requests: { status: "sent", read_at: null },
  referral_links: { organization_id: null, admin_user_id: null, uses_cap: null },
  referrals: { removed_at: null },
  member_invites: { used_at: null, used_by: null },
  contact_codes: { attempts: 0 },
};

// Columns that are unique when not null, as in the migrations.
const UNIQUE: Partial<Record<Table, string[][]>> = {
  organizations: [["pan"], ["registry_record_id"]],
  organization_sectors: [["organization_id", "sector_slug"]],
  endorsements: [["endorser_id", "endorsed_id"]],
  registry_records: [["source", "source_id"]],
  organization_members: [["organization_id", "user_id"], ["user_id"]],
  referral_links: [["code"], ["organization_id"]],
  referrals: [["referred_org_id"]],
  member_invites: [["token_hash"]],
  contact_codes: [["organization_id"]],
};

// Unique indexes that cover only some rows, as in the migrations.
const UNIQUE_WHERE: Partial<Record<Table, (row: Row) => boolean>> = {
  referrals: (row) => row.removed_at == null,
};

const SAMPLE_OPEN_TO = [["collaborations", "volunteers"], ["partnerships", "knowledge-sharing"], ["training", "referrals"]];

/** The uncapped team link in demo mode: /join/tele-upchaar. */
export const DEMO_TEAM_CODE = "tele-upchaar";

let store: Store | null = null;

export const isDemo = (env: Env) => !env.SUPABASE_URL;

function seed(): Store {
  const s = Object.fromEntries(TABLES.map((t) => [t, [] as Row[]])) as Store;
  const now = new Date().toISOString();

  for (const r of SAMPLE_REGISTRY) {
    s.registry_records.push({ id: crypto.randomUUID(), source: "darpan", fields_of_work: [], refreshed_at: now, ...r });
  }

  SAMPLE_ORGS.forEach(({ sectors, in_registry, ...org }, i) => {
    const id = crypto.randomUUID();
    let registry_record_id: string | null = null;
    if (in_registry) {
      registry_record_id = crypto.randomUUID();
      s.registry_records.push({
        id: registry_record_id,
        source: "darpan",
        source_id: `DEMO/S${i}`,
        name: org.legal_name,
        city: org.district,
        state_name: null,
        ngo_type: org.entity_type,
        email: null,
        fields_of_work: [],
        refreshed_at: now,
      });
    }
    s.organizations.push({
      ...DEFAULTS.organizations,
      id,
      ...org,
      city: org.district,
      registry_record_id,
      contact_confirmed_at: now,
      contact_confirmed_via: "team",
      open_to: SAMPLE_OPEN_TO[i % SAMPLE_OPEN_TO.length],
      created_at: now,
      updated_at: now,
    });
    for (const sector_slug of sectors) s.organization_sectors.push({ organization_id: id, sector_slug });
    s.organization_members.push({ organization_id: id, user_id: `demo-${org.contact_email}`, email: org.contact_email, joined_via: "team", created_at: now });
    s.referral_links.push({ code: referralCode(org.display_name, "demo"), organization_id: id, admin_user_id: null, uses_cap: REFERRAL_CAP, opens_at: now, created_at: now });
  });

  s.referral_links.push({ code: DEMO_TEAM_CODE, organization_id: null, admin_user_id: "demo-admin", uses_cap: null, opens_at: now, created_at: now });

  const [pratham, goonj, sewa] = s.organizations;
  if (pratham && goonj && sewa) {
    s.endorsements.push({ id: crypto.randomUUID(), endorser_id: pratham.id, endorsed_id: goonj.id, note: "Ran joint relief camps in Bihar in 2024.", created_at: now });
    s.endorsements.push({ id: crypto.randomUUID(), endorser_id: sewa.id, endorsed_id: goonj.id, note: null, created_at: now });
  }
  return s;
}

const db = () => (store ??= seed());

/** Clears the in-memory store so the next request reseeds it. For tests. */
export function resetDemoStore(): void {
  store = null;
}

/** The live rows of one demo table. For tests. */
export function demoRows(table: string): Row[] {
  return db()[table as Table] ?? [];
}

const name = (s: Store, id: unknown) => {
  const org = s.organizations.find((o) => o.id === id);
  return org ? { display_name: org.display_name } : null;
};

function embed(s: Store, table: Table, row: Row): Row {
  if (table === "organizations") {
    return {
      ...row,
      organization_sectors: s.organization_sectors.filter((x) => x.organization_id === row.id),
      endorsements: s.endorsements
        .filter((x) => x.endorsed_id === row.id)
        .map((e) => ({ ...e, endorser: name(s, e.endorser_id) })),
    };
  }
  if (table === "collaboration_requests") {
    return { ...row, from: name(s, row.from_org_id), to: name(s, row.to_org_id) };
  }
  return row;
}

function matcher(params: URLSearchParams): (row: Row) => boolean {
  const tests: ((row: Row) => boolean)[] = [];
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    const dot = raw.indexOf(".");
    const op = raw.slice(0, dot);
    const value = raw.slice(dot + 1);
    if (op === "eq") tests.push((r) => String(r[key] ?? "") === value);
    else if (op === "in") {
      const set = new Set(value.replace(/^\(|\)$/g, "").split(","));
      tests.push((r) => set.has(String(r[key])));
    } else if (op === "is" && value === "null") tests.push((r) => r[key] == null);
    else throw new DbError(`Demo store does not support ${op}`, 400);
  }
  return (row) => tests.every((t) => t(row));
}

function checkUnique(rows: Row[], table: Table, row: Row, self?: Row) {
  const covered = UNIQUE_WHERE[table] ?? (() => true);
  if (!covered(row)) return;
  for (const cols of UNIQUE[table] ?? []) {
    if (cols.some((c) => row[c] == null)) continue;
    if (rows.some((r) => r !== self && covered(r) && cols.every((c) => r[c] === row[c]))) {
      throw new DbError("duplicate key value violates unique constraint", 409);
    }
  }
}

/** Mirrors the `referral_cap` trigger of migration 0003. */
function checkReferralCap(s: Store, referrals: Row[], row: Row) {
  const cap = s.referral_links.find((l) => l.code === row.code)?.uses_cap;
  if (cap != null && referrals.filter((r) => r.code === row.code).length >= Number(cap)) {
    throw new DbError("referral link used up", 400);
  }
}

const contains = (value: unknown, q: string) => String(value ?? "").toLowerCase().includes(q);

function searchRegistry(s: Store, a: Record<string, unknown>): Row[] {
  const q = String(a.p_query ?? "").trim().toLowerCase();
  if (q.length < 2) return [];
  return s.registry_records
    .filter((r) => contains(r.name, q))
    .sort(
      (x, y) =>
        Number(String(y.name).toLowerCase().startsWith(q)) - Number(String(x.name).toLowerCase().startsWith(q)) ||
        String(x.name).localeCompare(String(y.name)),
    )
    .slice(0, Math.min(Math.max(Number(a.p_limit ?? 10), 1), 10))
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city ?? null,
      state_name: r.state_name ?? null,
      ngo_type: r.ngo_type ?? null,
      listed_org_id: s.organizations.find((o) => o.registry_record_id === r.id)?.id ?? null,
    }));
}

function searchNgos(s: Store, a: Record<string, unknown>): Row[] {
  const q = String(a.p_query ?? "").trim().toLowerCase();
  const list = (v: unknown) => (Array.isArray(v) && v.length ? new Set(v as string[]) : null);
  const sectors = list(a.p_sectors);
  const openTo = list(a.p_open_to);
  const confirmed = (o: Row) => o.contact_confirmed_at != null;
  const verified = (o: Row) => o.registry_record_id != null;
  const endorsements = (id: unknown) => s.endorsements.filter((e) => e.endorsed_id === id).length;
  const shownName = (o: Row) => String(confirmed(o) ? o.display_name : o.legal_name);

  const rows = s.organizations
    .filter((o) => o.status === "active" && (confirmed(o) || verified(o)))
    .filter((o) => !q || contains(o.legal_name, q) || (confirmed(o) && (contains(o.display_name, q) || contains(o.mission, q))))
    .filter((o) => !a.p_state || o.state_code === a.p_state || o.operates_pan_india === true)
    .filter((o) => !sectors || s.organization_sectors.some((x) => x.organization_id === o.id && sectors.has(String(x.sector_slug))))
    .filter((o) => !openTo || (confirmed(o) && (o.open_to as string[]).some((t) => openTo.has(t))))
    .filter((o) => !a.p_verified_ngo || verified(o))
    .filter((o) => !a.p_confirmed || confirmed(o))
    .sort(
      (x, y) =>
        Number(confirmed(y)) - Number(confirmed(x)) ||
        Number(verified(y)) - Number(verified(x)) ||
        endorsements(y.id) - endorsements(x.id) ||
        shownName(x).localeCompare(shownName(y)),
    );

  const limit = Math.min(Math.max(Number(a.p_limit ?? 20), 1), 100);
  const offset = Math.max(Number(a.p_offset ?? 0), 0);
  return rows.slice(offset, offset + limit).map((o) => ({
    id: o.id,
    display_name: shownName(o),
    city: o.city ?? null,
    district: o.district ?? null,
    state_code: o.state_code ?? null,
    operates_pan_india: o.operates_pan_india ?? false,
    sectors: s.organization_sectors.filter((x) => x.organization_id === o.id).map((x) => x.sector_slug).sort(),
    open_to: confirmed(o) ? o.open_to : [],
    verified_ngo: verified(o),
    contact_confirmed: confirmed(o),
    endorsement_count: endorsements(o.id),
    mission: confirmed(o) ? o.mission : null,
    total_count: rows.length,
  }));
}

export async function demoRequest(path: string, init: RequestInit): Promise<unknown> {
  const s = db();
  const [rawPath = "", qs = ""] = path.split("?");
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ? (JSON.parse(String(init.body)) as unknown) : null;
  const params = new URLSearchParams(qs);
  const returning = String((init.headers as Record<string, string> | undefined)?.prefer ?? "").includes("representation");

  if (rawPath.startsWith("/rpc/")) {
    const fn = rawPath.slice(5);
    const args = (body ?? {}) as Record<string, unknown>;
    if (fn === "search_ngos") return searchNgos(s, args);
    if (fn === "search_registry") return searchRegistry(s, args);
    throw new DbError(`Unknown function ${fn}`, 404);
  }

  const table = rawPath.slice(1) as Table;
  if (!(table in s)) throw new DbError(`Unknown table ${table}`, 404);
  const matches = matcher(params);

  if (method === "GET") {
    let rows = s[table].filter(matches);
    if (params.get("order")?.endsWith(".desc")) rows = [...rows].reverse();
    const limit = Number(params.get("limit") ?? 0);
    if (limit) rows = rows.slice(0, limit);
    return rows.map((r) => embed(s, table, r));
  }

  if (method === "POST") {
    const now = new Date().toISOString();
    const incoming = (Array.isArray(body) ? body : [body]) as Row[];
    const created: Row[] = [];
    for (const r of incoming) {
      const row: Row = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...DEFAULTS[table], ...r };
      checkUnique([...s[table], ...created], table, row);
      if (table === "referrals") checkReferralCap(s, [...s.referrals, ...created], row);
      created.push(row);
    }
    s[table].push(...created);
    return returning ? created : null;
  }

  if (method === "PATCH") {
    const rows = s[table].filter(matches);
    for (const r of rows) checkUnique(s[table], table, { ...r, ...(body as Row) }, r);
    for (const r of rows) Object.assign(r, body as Row, { updated_at: new Date().toISOString() });
    return rows.map((r) => embed(s, table, r));
  }

  if (method === "DELETE") {
    s[table] = s[table].filter((r) => !matches(r));
    return null;
  }

  throw new DbError(`Unsupported method ${method}`, 405);
}
