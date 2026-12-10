-- Edge Functions and trusted scripts use the service_role key. Hosted projects created recently no longer
-- grant table privileges to service_role by default, so grant them explicitly (service_role bypasses RLS
-- and is never exposed to browsers).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
