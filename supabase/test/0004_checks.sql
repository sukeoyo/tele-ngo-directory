-- Checks for 0004: the Worker's role can use every table, and the browser's roles can use none.
do $$
declare
  t record;
  r text;
  p text;
begin
  for t in select c.oid, c.relname, c.relrowsecurity from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') loop
    if not t.relrowsecurity then raise exception 'row-level security is off on %', t.relname; end if;
    foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if not has_table_privilege('service_role', t.oid, p) then
        raise exception 'service_role cannot % on %', p, t.relname;
      end if;
      foreach r in array array['anon', 'authenticated'] loop
        if has_table_privilege(r, t.oid, p) then raise exception '% can % on %', r, p, t.relname; end if;
      end loop;
    end loop;
  end loop;
end $$;

-- Run the searches as the Worker does.
set role service_role;
select count(*) from search_ngos(p_query => 'aarogya');
select count(*) from search_registry('aarogya');
reset role;

-- A table added later is usable by the Worker and closed to the browser.
begin;
create table later_table (id int);
do $$ begin
  if not has_table_privilege('service_role', 'later_table', 'SELECT') then raise exception 'service_role cannot read a later table'; end if;
  if has_table_privilege('anon', 'later_table', 'SELECT') then raise exception 'anon can read a later table'; end if;
end $$;
rollback;
