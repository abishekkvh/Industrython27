-- Synthetic authorization matrix; transactional and never executed against production.
BEGIN;
CREATE FUNCTION public.security_assert(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Security assertion failed: %', message; END IF; END $$;
CREATE FUNCTION public.security_denied(statement text, expected_state text DEFAULT '42501') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN
  IF expected_state IS NOT NULL AND SQLSTATE <> expected_state THEN RAISE EXCEPTION 'Wrong denial %: % for %',SQLSTATE,SQLERRM,statement; END IF;
  RETURN;
 END;
 RAISE EXCEPTION 'Unauthorized call succeeded: %',statement;
END $$;
GRANT EXECUTE ON FUNCTION public.security_assert(boolean,text), public.security_denied(text,text) TO anon,authenticated;
CREATE TEMP TABLE security_rpc(signature text, call text, callers text[], category text, mode text);
INSERT INTO security_rpc VALUES('public.admin_grant_coordinator(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)','SELECT public.admin_grant_coordinator(NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_list_coordinators()','SELECT public.admin_list_coordinators()',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_review_change_request(UUID, TEXT, TEXT)','SELECT public.admin_review_change_request(NULL::UUID,NULL::TEXT,NULL::TEXT)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_revoke_coordinator(TEXT)','SELECT public.admin_revoke_coordinator(NULL::TEXT)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_set_student_suspended(UUID, BOOLEAN)','SELECT public.admin_set_student_suspended(NULL::UUID,NULL::BOOLEAN)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_set_team_gform_status(UUID, BOOLEAN, TEXT)','SELECT public.admin_set_team_gform_status(NULL::UUID,NULL::BOOLEAN,NULL::TEXT)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_toggle_problem_statement(INTEGER, BOOLEAN)','SELECT public.admin_toggle_problem_statement(NULL::INTEGER,NULL::BOOLEAN)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_update_event_settings(BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ)','SELECT public.admin_update_event_settings(NULL::BOOLEAN,NULL::TIMESTAMPTZ,NULL::TIMESTAMPTZ)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.admin_update_resource(TEXT, TEXT, TEXT, TEXT)','SELECT public.admin_update_resource(NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT)',ARRAY['authenticated']::text[],'admin','DEFINER');
INSERT INTO security_rpc VALUES('public.cancel_team_invitation(UUID)','SELECT public.cancel_team_invitation(NULL::UUID)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.complete_student_profile(TEXT, TEXT, TEXT, TEXT)','SELECT public.complete_student_profile(NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT)',ARRAY['authenticated']::text[],'verified account','INVOKER');
INSERT INTO security_rpc VALUES('public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT)','SELECT public.complete_student_profile(NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::TEXT)',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.create_notification(UUID, TEXT, TEXT, TEXT, JSONB, TEXT)','SELECT public.create_notification(NULL::UUID,NULL::TEXT,NULL::TEXT,NULL::TEXT,NULL::JSONB,NULL::TEXT)',ARRAY[]::text[],'internal','DEFINER');
INSERT INTO security_rpc VALUES('public.create_team(TEXT)','SELECT public.create_team(NULL::TEXT)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.disband_draft_team(UUID)','SELECT public.disband_draft_team(NULL::UUID)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.enforce_mepco_email_domain()','SELECT public.enforce_mepco_email_domain()',ARRAY[]::text[],'internal','DEFINER');
INSERT INTO security_rpc VALUES('public.get_my_incoming_invitations()','SELECT public.get_my_incoming_invitations()',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.get_my_workspace_bootstrap()','SELECT public.get_my_workspace_bootstrap()',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.get_team_invitations_with_details(UUID)','SELECT public.get_team_invitations_with_details(NULL::UUID)',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.has_pending_invite_for_team(UUID)','SELECT public.has_pending_invite_for_team(NULL::UUID)',ARRAY['authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.is_admin()','SELECT public.is_admin()',ARRAY['anon','authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.is_registration_open()','SELECT public.is_registration_open()',ARRAY['anon','authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.is_team_leader(UUID)','SELECT public.is_team_leader(NULL::UUID)',ARRAY['authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.is_team_member(UUID)','SELECT public.is_team_member(NULL::UUID)',ARRAY['authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.leave_team(UUID)','SELECT public.leave_team(NULL::UUID)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.lookup_student_by_roll(TEXT)','SELECT public.lookup_student_by_roll(NULL::TEXT)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.record_site_view()','SELECT public.record_site_view()',ARRAY['anon','authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.mark_all_notifications_read()','SELECT public.mark_all_notifications_read()',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.mark_notification_read(UUID)','SELECT public.mark_notification_read(NULL::UUID)',ARRAY['authenticated']::text[],'verified account','DEFINER');
INSERT INTO security_rpc VALUES('public.remove_team_member(UUID, UUID)','SELECT public.remove_team_member(NULL::UUID,NULL::UUID)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.rename_draft_team(UUID, TEXT)','SELECT public.rename_draft_team(NULL::UUID,NULL::TEXT)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.respond_team_invitation(UUID, BOOLEAN)','SELECT public.respond_team_invitation(NULL::UUID,NULL::BOOLEAN)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.select_team_problem_statement(UUID, INTEGER)','SELECT public.select_team_problem_statement(NULL::UUID,NULL::INTEGER)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.send_team_invitation(UUID, TEXT)','SELECT public.send_team_invitation(NULL::UUID,NULL::TEXT)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.shares_team_with(UUID)','SELECT public.shares_team_with(NULL::UUID)',ARRAY['authenticated']::text[],'RLS helper','DEFINER');
INSERT INTO security_rpc VALUES('public.submit_change_request(UUID, TEXT, JSONB, TEXT)','SELECT public.submit_change_request(NULL::UUID,NULL::TEXT,NULL::JSONB,NULL::TEXT)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.submit_final_registration(UUID, TEXT, BOOLEAN)','SELECT public.submit_final_registration(NULL::UUID,NULL::TEXT,NULL::BOOLEAN)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
INSERT INTO security_rpc VALUES('public.touch_updated_at()','SELECT public.touch_updated_at()',ARRAY[]::text[],'internal','INVOKER');
INSERT INTO security_rpc VALUES('public.transfer_team_leadership(UUID, UUID)','SELECT public.transfer_team_leadership(NULL::UUID,NULL::UUID)',ARRAY['authenticated']::text[],'eligible student','DEFINER');
GRANT SELECT ON security_rpc TO anon, authenticated;
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc LOOP
  PERFORM public.security_assert(has_function_privilege('anon',r.signature,'EXECUTE')=('anon'=ANY(r.callers)),r.signature||' anonymous ACL');
  PERFORM public.security_assert(has_function_privilege('authenticated',r.signature,'EXECUTE')=('authenticated'=ANY(r.callers)),r.signature||' authenticated ACL');
  PERFORM public.security_assert(has_function_privilege('service_role',r.signature,'EXECUTE'),r.signature||' service-role compatibility');
  PERFORM public.security_assert((SELECT p.prosecdef=(r.mode='DEFINER') AND p.proconfig=ARRAY['search_path=pg_catalog, pg_temp'] AND pg_get_userbyid(p.proowner)='postgres' FROM pg_proc p WHERE p.oid=r.signature::regprocedure),r.signature||' safe execution configuration');
  PERFORM public.security_assert(NOT EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a WHERE p.oid=r.signature::regprocedure AND a.grantee=0 AND a.privilege_type='EXECUTE'),r.signature||' no PUBLIC execute');
 END LOOP;
END $$;
-- Independent NULL-auth guards even if a future ACL mistake re-exposes a client RPC.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','',false);
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE category NOT IN ('RLS helper','internal') LOOP
  PERFORM public.security_denied(r.call);
 END LOOP;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE NOT ('anon'=ANY(callers)) LOOP PERFORM public.security_denied(r.call); END LOOP;
END $$;
SELECT public.security_assert(NOT public.is_admin(),'anonymous admin helper is false');
SELECT public.security_assert((SELECT count(*)=22 FROM public.problem_statements WHERE is_active),'public challenge reads preserved');
SELECT public.security_denied('SELECT * FROM public.teams');
SELECT public.security_denied('SELECT * FROM public.student_profiles');
SELECT public.security_denied('SELECT industrython_private.require_actor(false)');
RESET ROLE;
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE category NOT IN ('RLS helper','internal') LOOP EXECUTE 'GRANT EXECUTE ON FUNCTION '||r.signature||' TO anon'; END LOOP;
END $$;
SET ROLE anon;
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE category NOT IN ('RLS helper','internal') LOOP PERFORM public.security_denied(r.call); END LOOP;
END $$;
RESET ROLE;
-- Restore exact ACLs before remaining checks.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE category NOT IN ('RLS helper','internal') LOOP EXECUTE 'REVOKE EXECUTE ON FUNCTION '||r.signature||' FROM anon'; END LOOP;
END $$;
-- All table paths: no privileged operations; no client writes except admin roster import.
DO $$ DECLARE r record; role_name text; priv text; BEGIN
 FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH priv IN ARRAY ARRAY['TRUNCATE','REFERENCES','TRIGGER','DELETE'] LOOP
    PERFORM public.security_assert(NOT has_table_privilege(role_name,'public.'||r.tablename,priv),role_name||' '||priv||' '||r.tablename);
   END LOOP;
   IF r.tablename <> 'student_eligibility_roster' THEN
    PERFORM public.security_assert(NOT has_table_privilege(role_name,'public.'||r.tablename,'INSERT,UPDATE'),role_name||' no direct writes '||r.tablename);
   END IF;
  END LOOP;
  PERFORM public.security_assert(has_table_privilege('service_role','public.'||r.tablename,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),'service grants preserved '||r.tablename);
 END LOOP;
END $$;
CREATE FUNCTION public.future_private_rpc() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
CREATE TABLE public.future_private_table(id serial);
SELECT public.security_assert(NOT has_function_privilege('anon','public.future_private_rpc()','EXECUTE') AND NOT has_function_privilege('authenticated','public.future_private_rpc()','EXECUTE'),'future RPC defaults deny clients');
SELECT public.security_assert(NOT has_table_privilege('anon','public.future_private_table','SELECT') AND NOT has_table_privilege('authenticated','public.future_private_table','SELECT'),'future table defaults deny clients');
SELECT public.security_assert(NOT has_sequence_privilege('authenticated','public.future_private_table_id_seq','USAGE'),'future sequence defaults deny clients');
SELECT public.security_assert(has_function_privilege('service_role','public.future_private_rpc()','EXECUTE') AND has_table_privilege('service_role','public.future_private_table','SELECT'),'future service defaults preserved');
INSERT INTO auth.users(id,email) SELECT ('20000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'security'||n||'@mepcoeng.ac.in' FROM generate_series(1,8) n;
INSERT INTO public.student_profiles(id,email,full_name,roll_number,department_code,section_code,year_of_study)
 SELECT id,email,'Security Student','25S'||lpad(n::text,3,'0'),'CSE','A',2 FROM generate_series(1,6) n JOIN auth.users ON id=('20000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid;
INSERT INTO public.admin_users(user_id,role) VALUES('20000000-0000-0000-0000-000000000008','super_admin');
UPDATE public.event_settings SET registration_enabled=true,registration_opens_at=NULL,registration_closes_at=NULL;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000007',false);
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM security_rpc WHERE category IN ('eligible student','admin') LOOP PERFORM public.security_denied(r.call); END LOOP;
END $$;
-- Hydration and notifications remain available before onboarding.
SELECT public.get_my_incoming_invitations();
SELECT public.mark_all_notifications_read();
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
SELECT (public.create_team('Security matrix crew')).id AS matrix_team \gset
SELECT public.send_team_invitation(:'matrix_team','25S002');
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
SELECT id AS matrix_invite FROM public.team_invitations WHERE team_id=:'matrix_team' AND status='pending' \gset
SELECT public.respond_team_invitation(:'matrix_invite',true);
RESET ROLE;
CREATE TEMP TABLE matrix_target AS SELECT :'matrix_team'::uuid id;
GRANT SELECT ON matrix_target TO authenticated;
-- Member, outsider, former member and admin cannot exercise leader privileges.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.rename_draft_team(%L,%L)',id,'Stolen Name'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.disband_draft_team(%L)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.transfer_team_leadership(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.remove_team_member(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.submit_final_registration(%L,%L,true)',id,'Accepted declaration'),NULL) FROM matrix_target;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.rename_draft_team(%L,%L)',id,'Stolen Name'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.disband_draft_team(%L)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.transfer_team_leadership(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.remove_team_member(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.submit_final_registration(%L,%L,true)',id,'Accepted declaration'),NULL) FROM matrix_target;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',false);
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.rename_draft_team(%L,%L)',id,'Stolen Name'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.disband_draft_team(%L)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.transfer_team_leadership(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.remove_team_member(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.submit_final_registration(%L,%L,true)',id,'Accepted declaration'),NULL) FROM matrix_target;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000008',false);
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.rename_draft_team(%L,%L)',id,'Stolen Name'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.disband_draft_team(%L)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.transfer_team_leadership(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.remove_team_member(%L,%L)',id,'20000000-0000-0000-0000-000000000002'),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.submit_final_registration(%L,%L,true)',id,'Accepted declaration'),NULL) FROM matrix_target;
RESET ROLE;
-- Actual former member has no visibility or authority.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
SELECT public.leave_team(:'matrix_team');
SELECT public.security_assert(NOT EXISTS(SELECT 1 FROM public.teams WHERE id=:'matrix_team'),'former member cannot read team');
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
-- Direct writes denied even to current leader; no role elevation or cross-recipient notification writes.
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
SELECT public.security_denied('UPDATE public.teams SET leader_id=auth.uid()');
SELECT public.security_denied('UPDATE public.team_members SET role=''leader''');
SELECT public.security_denied('INSERT INTO public.admin_users(user_id) VALUES(auth.uid())');
SELECT public.security_denied('UPDATE public.notifications SET is_read=true');
SELECT public.security_denied('TRUNCATE public.teams CASCADE');
SELECT public.security_denied('INSERT INTO public.student_eligibility_roster(email,roll_number,full_name,year_of_study) VALUES(''intruder@mepcoeng.ac.in'',''25S099'',''Intruder'',2)');
-- Temp-schema shadow objects cannot impersonate ownership or settings.
CREATE TEMP TABLE teams(id uuid,leader_id uuid,status text);
INSERT INTO teams VALUES(:'matrix_team',auth.uid(),'draft');
SELECT public.select_team_problem_statement(:'matrix_team',1);
RESET ROLE;
SELECT public.security_assert((SELECT selected_ps_id=1 FROM public.teams WHERE id=:'matrix_team'),'qualified table updated, temp shadow ignored');
-- Admin with verified email, no student profile can read/manage settings; invalid/null settings rejected.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000008',false);
SELECT public.admin_set_student_suspended('20000000-0000-0000-0000-000000000006',true);
SELECT public.security_assert((SELECT is_suspended FROM public.student_profiles WHERE id='20000000-0000-0000-0000-000000000006'),'admin can suspend target');
SELECT public.admin_set_student_suspended('20000000-0000-0000-0000-000000000006',false);
SELECT public.admin_toggle_problem_statement(1,false);
SELECT public.security_assert((SELECT NOT is_active FROM public.problem_statements WHERE id=1),'admin can toggle statement');
SELECT public.admin_toggle_problem_statement(1,true);
SELECT public.admin_update_resource('guidelines_pdf','https://example.com/synthetic.pdf',NULL,'synthetic.pdf');
SELECT public.security_denied('SELECT public.admin_set_student_suspended(NULL,true)',NULL);
SELECT public.security_denied('SELECT public.admin_set_student_suspended(''20000000-0000-0000-0000-000000000006'',NULL)',NULL);
SELECT public.security_denied('SELECT public.admin_toggle_problem_statement(NULL,true)',NULL);
SELECT public.security_denied('SELECT public.admin_toggle_problem_statement(1,NULL)',NULL);
SELECT public.security_denied('SELECT public.admin_update_resource(NULL,NULL,NULL,NULL)',NULL);
SELECT public.admin_update_event_settings(false,NULL,NULL);
SELECT public.security_denied('SELECT public.admin_update_event_settings(NULL,NULL,NULL)',NULL);
SELECT public.security_denied('SELECT public.admin_update_event_settings(true,''2030-02-02'',''2030-01-01'')',NULL);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
SELECT public.security_denied(format('SELECT public.select_team_problem_statement(%L,1)',id),NULL) FROM matrix_target;
SELECT public.security_denied(format('SELECT public.submit_final_registration(%L,%L,true)',id,'Accepted declaration'),NULL) FROM matrix_target;
RESET ROLE;
UPDATE public.event_settings SET registration_enabled=true;
-- Suspended, unverified, foreign-domain and missing Auth records cannot act even with a profile/JWT subject.
UPDATE public.student_profiles SET is_suspended=true WHERE id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT public.security_denied('SELECT public.create_team(''Suspended'')');
RESET ROLE;
UPDATE public.student_profiles SET is_suspended=false WHERE id='20000000-0000-0000-0000-000000000001';
UPDATE auth.users SET email_confirmed_at=NULL WHERE id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT public.security_denied('SELECT public.create_team(''Unverified'')');
RESET ROLE;
UPDATE auth.users SET email_confirmed_at=now(),email='outside@example.com' WHERE id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT public.security_denied('SELECT public.create_team(''Foreign'')');
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000099',false);
SELECT public.security_denied('SELECT public.complete_student_profile(''Missing Actor'',''25S099'',''CSE'',''A'')');
RESET ROLE;
ROLLBACK;
