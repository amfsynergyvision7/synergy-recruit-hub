-- Isolated synthetic Supabase project dhlhlasnaapzckjyvffn only.
-- Read-only evidence; zero exposed functions is the passing condition.
SELECT count(*) AS expected_guard_functions,
       count(*) FILTER (WHERE has_function_privilege('anon',p.oid,'EXECUTE')) AS anon_execute_exposures,
       count(*) FILTER (WHERE has_function_privilege('authenticated',p.oid,'EXECUTE')) AS authenticated_execute_exposures,
       count(*) FILTER (WHERE p.prosecdef) AS security_definer_functions
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='security_lab'
  AND p.proname IN ('sec04_guard','sec11_guard_outbox_transition');
-- Expected: 2, 0, 0, 0. This does not replace trigger runtime testing.
