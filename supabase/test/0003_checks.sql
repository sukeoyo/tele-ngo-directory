-- Checks for 0003. Runs on a throwaway database after every migration has run twice.
do $$
declare
  rec uuid;
  org uuid;
  hits int;
begin
  insert into registry_records (source, source_id, name, city, state_name, ngo_type, email)
  values ('darpan', 'CHECK/1', 'Check Aarogya Trust', 'Jaipur', 'Rajasthan', 'Trust', 'a@example.org')
  returning id into rec;

  select count(*) into hits from search_registry('aarogya');
  if hits <> 1 then raise exception 'search_registry found % rows, expected 1', hits; end if;

  select count(*) into hits from search_registry('a');
  if hits <> 0 then raise exception 'search_registry answered a one-letter query'; end if;

  select count(*) into hits from search_registry('%');
  if hits <> 0 then raise exception 'search_registry treated %% as a wildcard'; end if;

  insert into organizations (legal_name, display_name, entity_type, registry_record_id, mission)
  values ('Check Aarogya Trust', 'Aarogya', 'trust', rec, 'Our own words') returning id into org;

  begin
    insert into organizations (legal_name, display_name, entity_type, registry_record_id)
    values ('Check Aarogya Trust', 'Copy', 'trust', rec);
    raise exception 'a second listing of one record was accepted';
  exception when unique_violation then null;
  end;

  -- Unconfirmed: shown with the registered name and no mission.
  select count(*) into hits from search_ngos(p_query => 'aarogya') s
   where s.display_name = 'Check Aarogya Trust' and s.mission is null and not s.contact_confirmed;
  if hits <> 1 then raise exception 'unconfirmed listing not shown as record facts only'; end if;

  -- Its own words are not searchable until confirmed.
  select count(*) into hits from search_ngos(p_query => 'own words');
  if hits <> 0 then raise exception 'unconfirmed mission was searchable'; end if;

  update organizations set contact_confirmed_at = now(), contact_confirmed_via = 'team', open_to = '{volunteers}' where id = org;
  select count(*) into hits from search_ngos(p_open_to => '{volunteers}') s where s.display_name = 'Aarogya';
  if hits <> 1 then raise exception 'confirmed listing not found by open_to'; end if;

  -- No record and no confirmation: hidden.
  insert into organizations (legal_name, display_name, entity_type) values ('Check Hidden Trust', 'Hidden', 'trust');
  select count(*) into hits from search_ngos(p_query => 'hidden');
  if hits <> 0 then raise exception 'a listing with no record and no confirmation was shown'; end if;

  begin
    update organizations set open_to = '{money}' where id = org;
    raise exception 'an unknown open_to tag was accepted';
  exception when check_violation then null;
  end;

  delete from organizations where legal_name like 'Check %';
  delete from registry_records where source_id = 'CHECK/1';
end $$;

-- The browser holds the anon key, and every read goes through the Worker, so no table may have a policy.
do $$
declare
  leaks text;
begin
  select string_agg(tablename || '.' || policyname, ', ') into leaks from pg_policies where schemaname = 'public';
  if leaks is not null then raise exception 'row-level security policies still open tables to the browser: %', leaks; end if;
end $$;

-- The referral cap holds in the database, and a removed referral frees the NGO for a new one.
do $$
declare
  a uuid;
  b uuid;
  u uuid;
begin
  insert into auth.users (id) values (gen_random_uuid()) returning id into u;
  insert into organizations (legal_name, display_name, entity_type) values ('Cap Check A', 'A', 'trust') returning id into a;
  insert into organizations (legal_name, display_name, entity_type) values ('Cap Check B', 'B', 'trust') returning id into b;
  insert into referral_links (code, admin_user_id, uses_cap, opens_at) values ('cap-check', u, 1, now());
  insert into referrals (code, referred_org_id) values ('cap-check', a);
  begin
    insert into referrals (code, referred_org_id) values ('cap-check', b);
    raise exception 'a referral link went past its cap';
  exception when check_violation then null;
  end;

  insert into referral_links (code, admin_user_id, uses_cap, opens_at) values ('cap-check-2', u, null, now());
  update referrals set removed_at = now() where referred_org_id = a;
  insert into referrals (code, referred_org_id) values ('cap-check-2', a);
  begin
    insert into referrals (code, referred_org_id) values ('cap-check-2', a);
    raise exception 'an NGO got two live referrals';
  exception when unique_violation then null;
  end;
end $$;
