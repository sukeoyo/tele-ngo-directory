-- tele-ngo-directory — trust through government records and referral links, sign-up without a PAN.
-- Safe to re-run. Paste into the Supabase SQL editor after 0001 and 0002.
--
-- Two separate facts:
--   * "Verified NGO": the listing matches a government record (registry_record_id is set).
--   * "Contact confirmed": the person who registered showed they belong (contact_confirmed_at is set).

-- ---------------------------------------------------------------------------
-- Government records (NGO Darpan, the company register, FCRA), loaded by scripts/import-registry.mjs
-- ---------------------------------------------------------------------------

create table if not exists registry_records (
  id                     uuid primary key default gen_random_uuid(),
  source                 text not null check (source in ('darpan','mca','fcra')),
  source_id              text not null,
  name                   text not null,
  city                   text,
  district               text,
  state_name             text,
  ngo_type               text,
  registration_authority text,
  registration_number    text,
  registered_on          date,
  fields_of_work         text[] not null default '{}',
  -- Never returned unmasked. Used only to send a confirmation code.
  email                  citext,
  refreshed_at           timestamptz not null default now(),
  unique (source, source_id)
);

create index if not exists idx_registry_name_trgm on registry_records using gin (name gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Organisations: link to a record, contact confirmation, what the NGO is open to
-- ---------------------------------------------------------------------------

alter table organizations add column if not exists registry_record_id uuid references registry_records(id) on delete set null;
alter table organizations add column if not exists city                text;
alter table organizations add column if not exists contact_confirmed_at timestamptz;
alter table organizations add column if not exists contact_confirmed_via text;
alter table organizations add column if not exists open_to             text[] not null default '{}';
alter table organizations add column if not exists open_to_other       text;
alter table organizations add column if not exists looking_for         text;
alter table organizations add column if not exists contact_role        text;
alter table organizations add column if not exists contact_whatsapp    text;
alter table organizations add column if not exists terms_accepted_at   timestamptz;
alter table organizations add column if not exists contact_consent_at  timestamptz;

-- One listing per record.
create unique index if not exists idx_org_registry on organizations(registry_record_id);

alter table organizations drop constraint if exists organizations_contact_confirmed_via_check;
alter table organizations add constraint organizations_contact_confirmed_via_check
  check (contact_confirmed_via is null
         or contact_confirmed_via in ('referral','darpan_email','team','work_email','vouch'));

alter table organizations drop constraint if exists organizations_open_to_check;
alter table organizations add constraint organizations_open_to_check
  check (open_to <@ array['collaborations','volunteers','partnerships','implementation-partner','referrals',
                          'knowledge-sharing','joint-funding','training','equipment','venue','technology',
                          'research','other']::text[]);

alter table organizations drop constraint if exists organizations_looking_for_check;
alter table organizations add constraint organizations_looking_for_check
  check (looking_for is null or char_length(looking_for) <= 200);

-- No PAN is asked, and the contact's email comes from their sign-in.
alter table organizations alter column contact_email drop not null;

-- 'active' listings follow the visibility rule in search_ngos; 'hidden' and 'suspended' never show.
alter table organizations drop constraint if exists organizations_status_check;
update organizations set status = 'active' where status in ('pending','flagged');
alter table organizations add constraint organizations_status_check
  check (status in ('active','hidden','suspended'));
alter table organizations alter column status set default 'active';

-- ---------------------------------------------------------------------------
-- People: who belongs to which listing. owner_id stays for 0001/0002 to re-run, and is not read.
-- ---------------------------------------------------------------------------

create table if not exists organization_members (
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  email           citext,
  joined_via      text not null check (joined_via in ('creator','teammate_link','referral_takeover','team')),
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);

-- A person belongs to one listing.
create unique index if not exists idx_member_user on organization_members(user_id);

insert into organization_members (organization_id, user_id, joined_via)
  select id, owner_id, 'creator' from organizations where owner_id is not null
  on conflict do nothing;

create table if not exists admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Referral links: one per confirmed NGO (10 uses), and uncapped links for the team
-- ---------------------------------------------------------------------------

create table if not exists referral_links (
  code            text primary key check (code ~ '^[a-z0-9-]{4,40}$'),
  organization_id uuid unique references organizations(id) on delete cascade,
  admin_user_id   uuid references auth.users(id) on delete cascade,
  uses_cap        int check (uses_cap is null or uses_cap >= 0),
  opens_at        timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  check ((organization_id is null) <> (admin_user_id is null))
);

create table if not exists referrals (
  id              uuid primary key default gen_random_uuid(),
  code            text not null references referral_links(code) on delete cascade,
  referred_org_id uuid not null references organizations(id) on delete cascade,
  created_at      timestamptz not null default now(),
  removed_at      timestamptz
);

create index if not exists idx_referrals_code on referrals(code);
-- One live referral per NGO. A removed one stays, as a used place on the link, and frees the NGO.
create unique index if not exists uq_referrals_live on referrals(referred_org_id) where removed_at is null;

-- The cap is checked here, with the link's row locked, so sign-ups that arrive together cannot pass it.
create or replace function enforce_referral_cap() returns trigger
language plpgsql as $$
declare
  cap  int;
  used int;
begin
  select uses_cap into cap from referral_links where code = new.code for update;
  if cap is not null then
    select count(*) into used from referrals where code = new.code;
    if used >= cap then
      raise exception 'referral link used up' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists referral_cap on referrals;
create trigger referral_cap before insert on referrals for each row execute function enforce_referral_cap();

-- A link a member sends to a teammate. Stored as a hash; works once, for 7 days.
create table if not exists member_invites (
  token_hash      text primary key,
  organization_id uuid not null references organizations(id) on delete cascade,
  created_by      uuid not null references auth.users(id) on delete cascade,
  expires_at      timestamptz not null,
  used_at         timestamptz,
  used_by         uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- The latest code sent to the email on a listing's government record. Stored as a hash.
create table if not exists contact_codes (
  organization_id uuid primary key references organizations(id) on delete cascade,
  code_hash       text not null,
  sent_to         citext not null,
  expires_at      timestamptz not null,
  attempts        int not null default 0,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

drop function if exists claim_organization(uuid, citext);

-- Records whose name contains the query, best matches first, at most 10. No email.
create or replace function search_registry(p_query text, p_limit int default 10)
returns table (id uuid, name text, city text, state_name text, ngo_type text, listed_org_id uuid)
language sql stable as $$
  with q as (
    select trim(coalesce(p_query, '')) as raw,
           replace(replace(replace(trim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') as esc
  )
  select r.id, r.name, r.city, r.state_name, r.ngo_type,
         (select o.id from organizations o where o.registry_record_id = r.id)
  from registry_records r, q
  where char_length(q.raw) >= 2
    and r.name ilike '%' || q.esc || '%'
  order by (r.name ilike q.esc || '%') desc, similarity(r.name, q.raw) desc, r.name
  limit least(greatest(coalesce(p_limit, 10), 1), 10);
$$;

drop function if exists search_ngos(text, text[], text, text, boolean, int, int);
drop function if exists search_ngos(text, text[], text[], text, boolean, boolean, int, int);

-- Visible: active, and either matched to a record or with a confirmed contact.
-- Until the contact is confirmed only the record's facts show: the registered name, place and areas of work.
-- Ranked: confirmed contact, then Verified NGO, then endorsements, then name.
create function search_ngos(
  p_query        text    default null,
  p_sectors      text[]  default null,
  p_open_to      text[]  default null,
  p_state        text    default null,
  p_verified_ngo boolean default false,
  p_confirmed    boolean default false,
  p_limit        int     default 20,
  p_offset       int     default 0
)
returns table (
  id uuid,
  display_name text,
  city text,
  district text,
  state_code text,
  operates_pan_india boolean,
  sectors text[],
  open_to text[],
  verified_ngo boolean,
  contact_confirmed boolean,
  endorsement_count bigint,
  mission text,
  total_count bigint
)
language sql stable as $$
  with q as (
    select replace(replace(replace(trim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') as esc
  ),
  visible as (
    select o.*,
           (o.contact_confirmed_at is not null) as confirmed,
           (o.registry_record_id is not null)   as verified
    from organizations o
    where o.status = 'active'
      and (o.contact_confirmed_at is not null or o.registry_record_id is not null)
  ),
  filtered as (
    select v.* from visible v, q
    where (q.esc = ''
           or v.legal_name ilike '%' || q.esc || '%'
           or (v.confirmed and (v.display_name ilike '%' || q.esc || '%' or v.mission ilike '%' || q.esc || '%')))
      and (p_state is null or v.state_code = p_state or v.operates_pan_india)
      and (p_sectors is null or cardinality(p_sectors) = 0 or exists (
            select 1 from organization_sectors os
            where os.organization_id = v.id and os.sector_slug = any(p_sectors)))
      and (p_open_to is null or cardinality(p_open_to) = 0 or (v.confirmed and v.open_to && p_open_to))
      and (not coalesce(p_verified_ngo, false) or v.verified)
      and (not coalesce(p_confirmed, false) or v.confirmed)
  )
  select
    f.id,
    case when f.confirmed then f.display_name else f.legal_name end,
    f.city,
    f.district,
    f.state_code,
    f.operates_pan_india,
    coalesce((select array_agg(os.sector_slug order by os.sector_slug)
              from organization_sectors os where os.organization_id = f.id), '{}'),
    case when f.confirmed then f.open_to else '{}'::text[] end,
    f.verified,
    f.confirmed,
    (select count(*) from endorsements e where e.endorsed_id = f.id),
    case when f.confirmed then f.mission end,
    (select count(*) from filtered)
  from filtered f
  order by
    f.confirmed desc,
    f.verified desc,
    (select count(*) from endorsements e where e.endorsed_id = f.id) desc,
    2 asc
  limit  least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------
-- Row level security. The Worker uses the service role key. Nothing here is readable with the
-- anon key: contact details and unconfirmed text must never leak through a direct query.
-- ---------------------------------------------------------------------------

drop policy if exists org_public_read on organizations;
drop policy if exists org_owner_write on organizations;
drop policy if exists collab_own on collaboration_requests;
drop policy if exists orgsec_public_read on organization_sectors;
drop policy if exists verif_public_read on verifications;
drop policy if exists endorse_public_read on endorsements;

alter table registry_records     enable row level security;
alter table organization_members enable row level security;
alter table admins               enable row level security;
alter table referral_links       enable row level security;
alter table referrals            enable row level security;
alter table member_invites       enable row level security;
alter table contact_codes        enable row level security;

revoke execute on function search_registry(text, int) from public, anon, authenticated;
revoke execute on function search_ngos(text, text[], text[], text, boolean, boolean, int, int) from public, anon, authenticated;
