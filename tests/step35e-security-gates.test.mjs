import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const layout = readFileSync(new URL('../src/routes/_app.tsx', import.meta.url), 'utf8');
const middleware = readFileSync(new URL('../src/integrations/supabase/auth-middleware.ts', import.meta.url), 'utf8');

test('SEC-01 missing profiles fail closed in CRM layout', () => {
  assert.match(layout, /!profile\s*\|\|\s*profile\.status\s*!==\s*"approved"\s*\|\|\s*!profile\.is_active/);
});
test('SEC-01 notification subscription requires approved active profile', () => {
  assert.match(layout, /if\s*\(!session\s*\|\|\s*!profile\s*\|\|\s*profile\.status\s*!==\s*"approved"\s*\|\|\s*!profile\.is_active\)\s*return/);
});
test('SEC-03 server rechecks approved active profile on each request', () => {
  assert.match(middleware, /\.from\('profiles'\)/);
  assert.match(middleware, /profileError\s*\|\|\s*!profile\s*\|\|\s*profile\.status\s*!==\s*'approved'\s*\|\|\s*profile\.is_active\s*!==\s*true/);
  assert.match(middleware, /status:\s*403/);
});
test('SEC-01 server uses canonical URL validation before auth', () => {
  assert.match(middleware, /assertMatchingSupabaseProject\(SUPABASE_URL, expectedProject\)/);
  assert.ok(middleware.indexOf('assertMatchingSupabaseProject(SUPABASE_URL, expectedProject)') < middleware.indexOf('const request = getRequest()'));
  assert.match(middleware, /Invalid or mismatched Supabase endpoint/);
});

const candidateFixture = readFileSync(new URL('./fixtures/batch04_candidate_mutations_isolated.sql', import.meta.url), 'utf8');

test('SEC-35E candidate fixture binds role checks to the authenticated subject', () => {
  assert.match(candidateFixture, /create or replace function security_lab\.batch04_has_role\(desired text\)/);
  assert.match(candidateFixture, /r\.user_id=\(select auth\.uid\(\)\)/);
  assert.doesNotMatch(candidateFixture, /batch04_has_role\(uid uuid/);
  assert.match(candidateFixture, /revoke all on function security_lab\.batch04_has_role\(text\) from public, anon/);
});
test('SEC-35E candidate fixture encodes approved read and ownership mutation boundaries', () => {
  assert.match(candidateFixture, /batch04_has_role\('recruiter'\).*batch04_has_role\('operations'\).*batch04_has_role\('finance'\)/s);
  assert.match(candidateFixture, /assigned_recruiter=\(select auth\.uid\(\)\)/);
  assert.match(candidateFixture, /pending admin mutation allowed/);
  assert.match(candidateFixture, /approved admin reassignment failed/);
  assert.match(candidateFixture, /rollback;/i);
});

test('SEC-35E candidate role helper uses a pinned definer search_path and explicit execution grants', () => {
  assert.match(candidateFixture, /returns boolean language sql stable security definer\s+set search_path=security_lab,pg_temp as/);
  assert.match(candidateFixture, /revoke all on function security_lab\.batch04_has_role\(text\) from public, anon/);
  assert.match(candidateFixture, /grant execute on function security_lab\.batch04_has_role\(text\) to authenticated/);
  assert.doesNotMatch(candidateFixture, /execute\s+format|\bdynamic\s+sql/i);
});

test('SEC-35E viewer is explicitly read-only in the candidate RLS fixture', () => {
  assert.match(candidateFixture, /or security_lab\.batch04_has_role\('viewer'\)/);
  assert.match(candidateFixture, /if n<>2 then raise exception 'viewer read access missing'/);
  assert.match(candidateFixture, /if n<>0 then raise exception 'viewer mutation allowed'/);
});

const sixRoleFixture = readFileSync(new URL('./sql/step35e-six-role-synthetic-read-regression.sql', import.meta.url), 'utf8');

test('SEC-35E six-role fixture binds supplied identity to auth.uid()', () => {
  assert.match(sixRoleFixture, /where uid=auth\.uid\(\) and r\.user_id=uid/);
  assert.match(sixRoleFixture, /set local role authenticated/i);
  assert.match(sixRoleFixture, /reset role/i);
  assert.match(sixRoleFixture, /rollback;/i);
});

test('SEC-35E six-role fixture denies pending and inactive identities', () => {
  assert.match(sixRoleFixture, /pending expected 0 got/);
  assert.match(sixRoleFixture, /inactive expected 0 got/);
  assert.match(sixRoleFixture, /revoke execute on function security_lab\.batch_has_role\(uuid,text\) from public,anon/);
});


const rlsInventory = readFileSync(new URL('./sql/step35e-isolated-public-crm-rls-inventory.sql', import.meta.url), 'utf8');
const grantInventory = readFileSync(new URL('./sql/step35e-isolated-public-crm-grant-inventory.sql', import.meta.url), 'utf8');

test('SEC-35E public CRM RLS inventory covers the complete 19-table expected set', () => {
  const expectedTables = [
    'app_settings', 'audit_logs', 'billing', 'candidate_activities',
    'candidate_stage_history', 'candidates', 'clients', 'email_log',
    'google_integrations', 'integrations', 'interviews', 'job_openings',
    'notifications', 'offers', 'profiles', 'submissions', 'sync_logs',
    'user_roles', 'workflow_rules'
  ];
  assert.match(rlsInventory, /WITH expected\(table_name\) AS/);
  for (const table of expectedTables) {
    assert.match(rlsInventory, new RegExp(`['"]${table}['"]`));
  }
  assert.match(rlsInventory, /count\(\*\) AS expected_tables/);
  assert.match(rlsInventory, /bool_and\(oid IS NOT NULL AND relrowsecurity AND relforcerowsecurity\)/);
  assert.doesNotMatch(rlsInventory, /^\s*(insert|update|delete|alter|drop|grant|revoke|truncate)\b/im);
});

test('SEC-35E public CRM grant inventory remains read-only and checks anonymous lockdown', () => {
  assert.match(grantInventory, /has_table_privilege\('anon',oid,'SELECT'\)/);
  assert.match(grantInventory, /has_table_privilege\('anon',oid,'INSERT'\)/);
  assert.match(grantInventory, /has_table_privilege\('authenticated',oid,'UPDATE'\)/);
  assert.match(grantInventory, /current_anon_lockdown/);
  assert.doesNotMatch(grantInventory, /^\s*(insert|update|delete|alter|drop|grant|revoke|truncate)\b/im);
});
