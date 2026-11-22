-- Isolated synthetic Supabase only: dhlhlasnaapzckjyvffn.
-- Read-only snapshot; never interpret grant absence as proof of runtime authorization.
-- Do not run against production. Changes to legitimate grants require separate acceptance.
WITH public_crm AS (
  SELECT c.oid, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r'
)
SELECT count(*) AS public_tables,
 count(*) FILTER (WHERE relrowsecurity AND relforcerowsecurity) AS forced_rls_tables,
 count(*) FILTER (WHERE has_table_privilege('anon',oid,'SELECT')) AS anon_select_grants,
 count(*) FILTER (WHERE has_table_privilege('anon',oid,'INSERT')) AS anon_insert_grants,
 count(*) FILTER (WHERE has_table_privilege('authenticated',oid,'SELECT')) AS authenticated_select_grants,
 count(*) FILTER (WHERE has_table_privilege('authenticated',oid,'UPDATE')) AS authenticated_update_grants,
 bool_and(relrowsecurity AND relforcerowsecurity
   AND NOT has_table_privilege('anon',oid,'SELECT')
   AND NOT has_table_privilege('anon',oid,'INSERT')) AS current_anon_lockdown
FROM public_crm;
