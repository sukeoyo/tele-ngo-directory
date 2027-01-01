-- The project is created with automatic Data API access off, so the Worker's role needs explicit
-- grants. The browser's roles get nothing. Safe to re-run.

alter table states  enable row level security;
alter table sectors enable row level security;

revoke all on all tables in schema public from anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on function search_registry(text, int) to service_role;
grant execute on function search_ngos(text, text[], text[], text, boolean, boolean, int, int) to service_role;

-- Tables added by later migrations.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
