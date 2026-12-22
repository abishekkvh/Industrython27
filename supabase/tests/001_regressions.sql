BEGIN;
CREATE FUNCTION public.test_assert(ok BOOLEAN, message TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END $$;
CREATE FUNCTION public.test_fails(statement TEXT, expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT ILIKE '%' || expected || '%' THEN RAISE EXCEPTION 'Unexpected failure: % (expected %)', SQLERRM, expected; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Expected failure: %', statement;
END $$;
CREATE FUNCTION public.test_user(n INTEGER) RETURNS UUID LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-' || lpad(n::TEXT,12,'0'))::UUID $$;
CREATE FUNCTION public.test_login(n INTEGER) RETURNS VOID LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', public.test_user(n)::TEXT, false) $$;
GRANT EXECUTE ON FUNCTION public.test_assert(BOOLEAN,TEXT), public.test_fails(TEXT,TEXT), public.test_user(INTEGER), public.test_login(INTEGER) TO authenticated;
INSERT INTO auth.users(id,email) SELECT public.test_user(n), 'student' || n || '@mepcoeng.ac.in' FROM generate_series(1,40) n;
INSERT INTO public.student_profiles(id,email,full_name,roll_number,department_code,section_code,year_of_study)
  SELECT id,email,'Student '||n,'25T'||lpad(n::TEXT,3,'0'),'CSE','A',2 FROM generate_series(1,19) n JOIN auth.users ON id=public.test_user(n);
INSERT INTO public.admin_users(user_id,role) VALUES(public.test_user(19),'super_admin');
UPDATE public.event_settings SET registration_enabled=true, registration_opens_at=NULL, registration_closes_at=NULL WHERE id=1;

SET ROLE authenticated;
SELECT public.test_login(20);
SELECT public.complete_student_profile('Student Twenty','25T020','CSE','A');
SELECT public.test_assert((SELECT roster_verified = false FROM public.student_profiles WHERE id=public.test_user(20)), 'empty roster produces false');
RESET ROLE;
INSERT INTO public.student_eligibility_roster(email,roll_number,full_name,year_of_study) VALUES
  ('student21@mepcoeng.ac.in','25T021','Student Twenty One',2), ('student22@mepcoeng.ac.in','25T022','Student Twenty Two',2);
SET ROLE authenticated;
SELECT public.test_login(21);
SELECT public.test_fails($q$SELECT public.complete_student_profile('Wrong','25T022','CSE','A')$q$, 'does not match');
SELECT public.test_fails($q$SELECT public.complete_student_profile('Wrong','25T022','CSE','A',NULL)$q$, 'does not match');
SELECT public.complete_student_profile('Matched','25T021','CSE','A',NULL);
SELECT public.test_assert((SELECT roster_verified FROM public.student_profiles WHERE id=public.test_user(21)), 'matched roster verified');
SELECT public.test_login(23);
SELECT public.test_fails($q$SELECT public.complete_student_profile('Wrong','25T022','CSE','A')$q$, 'assigned to another');
SELECT public.complete_student_profile('Unknown','25T023','CSE','A',NULL);
SELECT public.test_assert((SELECT roster_verified = false FROM public.student_profiles WHERE id=public.test_user(23)), 'unmatched roster never inserts null');
SELECT public.test_login(24);
SELECT public.complete_student_profile('Legacy compatible','25T024','CSE','A');
SELECT public.test_assert((SELECT roster_verified = false FROM public.student_profiles WHERE id=public.test_user(24)), 'legacy delegates safely');
SELECT public.test_fails($q$SELECT public.complete_student_profile('Duplicate','25T024','CSE','A')$q$, 'already completed');
SELECT public.test_login(25);
SELECT public.test_fails($q$SELECT public.complete_student_profile('Invalid','23T025','CSE','A')$q$, 'must start');
SELECT public.test_assert(NOT has_function_privilege('anon','public.complete_student_profile(text,text,text,text)','execute'), 'anon denied legacy profile RPC');
SELECT public.test_assert(NOT has_function_privilege('anon','public.complete_student_profile(text,text,text,text,text)','execute'), 'anon denied canonical profile RPC');

-- Single-member disband, name reuse, and immediate new team creation.
SELECT public.test_login(1);
SELECT (public.create_team('Solo Crew')).id AS solo_id \gset
SELECT public.rename_draft_team(:'solo_id','Renamed Crew');
SELECT public.test_assert((SELECT team_name='Renamed Crew' FROM public.teams WHERE id=:'solo_id'), 'rename draft');
SELECT public.disband_draft_team(:'solo_id');
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.team_members WHERE student_id=public.test_user(1)), 'solo released');
SELECT (public.create_team('Renamed Crew')).id AS team_id \gset
SELECT public.send_team_invitation(:'team_id','25T002');
SELECT public.test_login(2);
SELECT id AS invite_id FROM public.team_invitations WHERE team_id=:'team_id' AND status='pending' \gset
SELECT public.respond_team_invitation(:'invite_id',true);
SELECT public.test_fails(format('SELECT public.disband_draft_team(%L)', :'team_id'), 'Only the leader');
SELECT public.test_fails(format('SELECT public.transfer_team_leadership(%L,%L)', :'team_id',public.test_user(2)), 'Only the leader');
SELECT public.test_fails($q$SELECT public.create_team('Second membership')$q$, 'already belong');
SELECT public.leave_team(:'team_id');
SELECT public.test_login(1);
SELECT public.send_team_invitation(:'team_id','25T002');
SELECT public.test_login(2);
SELECT id AS reinvite_id FROM public.team_invitations WHERE team_id=:'team_id' AND status='pending' \gset
SELECT public.respond_team_invitation(:'reinvite_id',true);
SELECT public.test_login(1);
SELECT public.remove_team_member(:'team_id',public.test_user(2));
SELECT public.send_team_invitation(:'team_id','25T002');
SELECT public.test_login(2);
SELECT id AS third_invite_id FROM public.team_invitations WHERE team_id=:'team_id' AND status='pending' \gset
SELECT public.respond_team_invitation(:'third_invite_id',true);
SELECT public.test_login(1);
SELECT public.transfer_team_leadership(:'team_id',public.test_user(2));
SELECT public.test_assert((SELECT count(*)=1 FROM public.team_members WHERE team_id=:'team_id' AND role='leader'), 'exactly one leader after transfer');
SELECT public.leave_team(:'team_id');
SELECT public.test_login(2);
SELECT public.send_team_invitation(:'team_id','25T003');
SELECT public.test_login(3);
SELECT id AS member_invite FROM public.team_invitations WHERE team_id=:'team_id' AND status='pending' \gset
SELECT public.respond_team_invitation(:'member_invite',true);
SELECT public.test_login(2);
SELECT public.send_team_invitation(:'team_id','25T004');
SELECT public.disband_draft_team(:'team_id');
RESET ROLE;
SELECT public.test_assert((SELECT status='cancelled' FROM public.teams WHERE id=:'team_id'), 'soft deletion retains history');
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.team_members WHERE team_id=:'team_id'), 'all members released');
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.team_invitations WHERE team_id=:'team_id' AND status='pending'), 'pending invites cancelled');
SELECT public.test_assert((SELECT count(*)=3 FROM public.notifications WHERE title='Team disbanded' AND metadata->>'team_id'=:'team_id'), 'members and invitee notified');
SELECT public.test_assert((SELECT count(*)=1 FROM public.audit_logs WHERE action='team_disbanded' AND entity_id=:'team_id'), 'audit preserved');

-- Registration at each allowed size, reject undersize/oversize and post-lock edits.
DO $$ DECLARE t public.teams; n INTEGER; i INTEGER;
BEGIN
 FOR n IN 4..6 LOOP
  PERFORM public.test_login(1);
  t := public.create_team('Registration ' || n);
  UPDATE public.teams SET selected_ps_id=1 WHERE id=t.id;
  BEGIN
    PERFORM public.submit_final_registration(t.id,'Accepted event declaration',true);
    RAISE EXCEPTION 'undersize accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%between 4 and 6%' THEN RAISE; END IF; END;
  FOR i IN 2..n LOOP INSERT INTO public.team_members(team_id,student_id,role) VALUES(t.id,public.test_user(i),'member'); END LOOP;
  IF n=6 THEN
   INSERT INTO public.team_members(team_id,student_id,role) VALUES(t.id,public.test_user(7),'member');
   BEGIN PERFORM public.submit_final_registration(t.id,'Accepted event declaration',true); RAISE EXCEPTION 'oversize accepted';
   EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%between 4 and 6%' THEN RAISE; END IF; END;
   DELETE FROM public.team_members WHERE student_id=public.test_user(7);
  END IF;
  PERFORM public.submit_final_registration(t.id,'Accepted event declaration',true);
  PERFORM public.submit_final_registration(t.id,'Accepted event declaration',true);
  PERFORM public.test_assert((SELECT count(*)=1 FROM public.registration_declarations WHERE team_id=t.id), 'idempotent declaration');
  PERFORM public.test_fails(format('SELECT public.rename_draft_team(%L,%L)',t.id,'Locked Name'), 'Only the leader');
  PERFORM public.test_fails(format('SELECT public.disband_draft_team(%L)',t.id), 'Only the leader');
  PERFORM public.test_fails(format('SELECT public.transfer_team_leadership(%L,%L)',t.id,public.test_user(2)), 'Only the leader');
  PERFORM public.test_fails(format('SELECT public.remove_team_member(%L,%L)',t.id,public.test_user(2)), 'Only the leader');
  PERFORM public.test_login(2);
  PERFORM public.test_fails(format('SELECT public.leave_team(%L)',t.id), 'draft');
  PERFORM public.test_fails(format('SELECT public.submit_final_registration(%L,%L,true)',t.id,'Accepted event declaration'), 'Only the team leader');
  DELETE FROM public.team_members WHERE team_id=t.id;
 END LOOP;
END $$;

-- Admin approvals implement actual operations or leave requests pending on failure.
SELECT public.test_login(1);
SELECT (public.create_team('Admin Changes')).id AS registered_id \gset
INSERT INTO public.team_members(team_id,student_id,role) SELECT :'registered_id',public.test_user(n),'member' FROM generate_series(2,4) n;
UPDATE public.teams SET selected_ps_id=1 WHERE id=:'registered_id';
SELECT public.submit_final_registration(:'registered_id','Accepted event declaration',true);
SELECT (public.submit_change_request(:'registered_id','member_replacement',jsonb_build_object('old_student_id',public.test_user(2),'new_member_roll_number','25T005'),'Replace member')).id AS request_id \gset
SELECT public.test_login(3);
SET ROLE authenticated;
SELECT public.test_fails(format('SELECT public.admin_review_change_request(%L,%L,NULL)',:'request_id','approved'), 'Admin privileges');
SELECT public.test_login(19);
SELECT public.admin_review_change_request(:'request_id','approved',NULL);
RESET ROLE;
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.team_members WHERE team_id=:'registered_id' AND student_id=public.test_user(5)) AND NOT EXISTS(SELECT 1 FROM public.team_members WHERE student_id=public.test_user(2)), 'replacement actually applied');
SELECT public.test_login(1);
SELECT (public.submit_change_request(:'registered_id','leadership_change',jsonb_build_object('new_leader_id',public.test_user(3)),'Transfer leader')).id AS leadership_request \gset
SELECT public.test_login(19);
SELECT public.admin_review_change_request(:'leadership_request','approved',NULL);
SELECT public.test_assert((SELECT leader_id=public.test_user(3) FROM public.teams WHERE id=:'registered_id'), 'leadership applied');
SELECT public.test_login(3);
SELECT (public.submit_change_request(:'registered_id','member_replacement','{"requested_details":"ambiguous old request"}','Legacy request')).id AS bad_request \gset
SELECT public.test_login(19);
SELECT public.test_fails(format('SELECT public.admin_review_change_request(%L,%L,NULL)',:'bad_request','approved'), 'Specify an outgoing');
SELECT public.test_assert((SELECT status='pending' FROM public.post_registration_change_requests WHERE id=:'bad_request'), 'failed approval remains pending');
SELECT public.test_assert((SELECT count(*)=4 FROM public.team_members WHERE team_id=:'registered_id'), 'failed approval preserved members');
SELECT public.test_login(3);
SELECT (public.submit_change_request(:'registered_id','cancellation','{}','Cancel registration')).id AS cancel_request \gset
SELECT public.test_login(19);
SELECT public.admin_review_change_request(:'cancel_request','approved',NULL);
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.team_members WHERE team_id=:'registered_id'), 'approved cancellation releases all');
SELECT public.test_assert((SELECT count(*)=4 FROM public.notifications WHERE type='change_request_reviewed' AND metadata->>'request_id'=:'cancel_request'), 'cancellation notifies former members');

-- Invalid profiles and registration eligibility are rejected on the server too.
SELECT public.test_login(25);
SELECT public.test_fails($q$SELECT public.complete_student_profile('', '25T025','CSE','A')$q$, 'complete name');
UPDATE auth.users SET email_confirmed_at=NULL WHERE id=public.test_user(25);
SELECT public.test_fails($q$SELECT public.complete_student_profile('Unverified', '25T025','CSE','A')$q$, '@mepcoeng.ac.in');

SELECT public.test_login(1);
SELECT (public.create_team('Approval Rollback')).id AS rollback_team \gset
INSERT INTO public.team_members(team_id,student_id,role) SELECT :'rollback_team',public.test_user(n),'member' FROM generate_series(2,4) n;
UPDATE public.teams SET selected_ps_id=1 WHERE id=:'rollback_team';
UPDATE public.student_profiles SET is_suspended=true WHERE id=public.test_user(2);
SELECT public.test_fails(format('SELECT public.submit_final_registration(%L,%L,true)',:'rollback_team','Accepted event declaration'), 'ineligible');
UPDATE public.student_profiles SET is_suspended=false WHERE id=public.test_user(2);
UPDATE public.problem_statements SET is_active=false WHERE id=1;
SELECT public.test_fails(format('SELECT public.submit_final_registration(%L,%L,true)',:'rollback_team','Accepted event declaration'), 'not currently active');
UPDATE public.problem_statements SET is_active=true WHERE id=1;
SELECT public.submit_final_registration(:'rollback_team','Accepted event declaration',true);
SELECT (public.submit_change_request(:'rollback_team','team_name','{"new_team_name":"Changed By Admin"}','Rename the team')).id AS name_request \gset
SELECT public.test_login(19);
SELECT public.admin_review_change_request(:'name_request','approved',NULL);
SELECT public.test_assert((SELECT team_name='Changed By Admin' FROM public.teams WHERE id=:'rollback_team'), 'approved name change applied');
SELECT public.test_login(1);
SELECT (public.submit_change_request(:'rollback_team','problem_statement','{"new_ps_id":2}','Change challenge')).id AS ps_request \gset
SELECT public.test_login(19);
SELECT public.admin_review_change_request(:'ps_request','approved',NULL);
SELECT public.test_assert((SELECT selected_ps_id=2 FROM public.teams WHERE id=:'rollback_team'), 'approved challenge change applied');
SELECT public.test_login(1);
SELECT (public.submit_change_request(:'rollback_team','leadership_change',jsonb_build_object('new_leader_id',public.test_user(1)),'No op leadership')).id AS noop_request \gset
SELECT public.test_login(19);
SELECT public.test_fails(format('SELECT public.admin_review_change_request(%L,%L,NULL)',:'noop_request','approved'), 'different confirmed');
SELECT public.test_assert((SELECT status='pending' FROM public.post_registration_change_requests WHERE id=:'noop_request'), 'no-op never approved');
SELECT public.test_login(5);
SELECT public.create_team('Already Assigned');
SELECT public.test_login(1);
SELECT (public.submit_change_request(:'rollback_team','member_replacement',jsonb_build_object('old_student_id',public.test_user(2),'new_member_roll_number','25T005'),'Invalid replacement')).id AS assigned_request \gset
SELECT public.test_login(19);
SELECT public.test_fails(format('SELECT public.admin_review_change_request(%L,%L,NULL)',:'assigned_request','approved'), 'already belongs');
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.team_members WHERE team_id=:'rollback_team' AND student_id=public.test_user(2)), 'invalid replacement preserves outgoing member');
SELECT public.test_login(1);
SELECT (public.submit_change_request(:'rollback_team','member_replacement',jsonb_build_object('old_student_id',public.test_user(2),'new_member_roll_number','25T006'),'Atomic replacement')).id AS atomic_request \gset
CREATE FUNCTION public.test_notification_failure() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test notification failure'; END $$;
CREATE TRIGGER test_notification_failure BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.test_notification_failure();
SELECT public.test_login(19);
SELECT public.test_fails(format('SELECT public.admin_review_change_request(%L,%L,NULL)',:'atomic_request','approved'), 'test notification failure');
SELECT public.test_assert((SELECT status='pending' FROM public.post_registration_change_requests WHERE id=:'atomic_request'), 'failed notification rolls back approval');
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.team_members WHERE team_id=:'rollback_team' AND student_id=public.test_user(2)) AND NOT EXISTS(SELECT 1 FROM public.team_members WHERE student_id=public.test_user(6)), 'failed notification rolls back member replacement');
DROP TRIGGER test_notification_failure ON public.notifications;
SELECT public.admin_review_change_request(:'atomic_request','approved',NULL);

-- Exercise RLS independently by temporarily granting INSERT in this rollback-only test.
-- Normal clients have no INSERT privilege on teams after 009.
GRANT INSERT ON public.teams TO authenticated;
GRANT USAGE ON SEQUENCE public.team_code_seq TO authenticated;
SET ROLE authenticated;
SELECT public.test_login(1);
SELECT public.test_fails($q$INSERT INTO public.teams(team_name,leader_id) VALUES('RLS bypass',public.test_user(1))$q$, 'row-level security');
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.notifications WHERE recipient_id <> public.test_user(1)), 'notification recipients isolated');
RESET ROLE;
REVOKE INSERT ON public.teams FROM authenticated;
REVOKE USAGE ON SEQUENCE public.team_code_seq FROM authenticated;
DELETE FROM public.team_members WHERE team_id=:'rollback_team';

-- Registration window enforced for all draft settings mutations.
SELECT public.test_login(1);
SELECT (public.create_team('Window Tests')).id AS window_team \gset
UPDATE public.event_settings SET registration_enabled=false WHERE id=1;
SELECT public.test_fails(format('SELECT public.disband_draft_team(%L)',:'window_team'), 'window');
SELECT public.test_fails(format('SELECT public.rename_draft_team(%L,%L)',:'window_team','Window closed'), 'window');
SELECT public.test_fails(format('SELECT public.transfer_team_leadership(%L,%L)',:'window_team',public.test_user(2)), 'window');
SELECT public.test_fails(format('SELECT public.remove_team_member(%L,%L)',:'window_team',public.test_user(2)), 'window');
SELECT public.test_fails(format('SELECT public.cancel_team_invitation(%L)',gen_random_uuid()), 'window');
SELECT public.test_fails(format('SELECT public.leave_team(%L)',:'window_team'), 'window');
SELECT public.test_assert((SELECT count(*)=15 FROM pg_tables WHERE schemaname='public' AND rowsecurity), 'RLS retained on every application table');

-- MCA department supports 1st Year (26...) only and blocks 24.../25... (and blocks 26... for BE/BTech)
RESET ROLE;
UPDATE public.event_settings SET registration_enabled=true WHERE id=1;
SET ROLE authenticated;
SELECT public.test_login(26);
SELECT public.test_fails($q$SELECT public.complete_student_profile('MCA Third','24MCA026','MCA','A')$q$, '1st Year');
SELECT public.test_fails($q$SELECT public.complete_student_profile('MCA Second','25MCA026','MCA','A')$q$, '1st Year');
SELECT public.test_fails($q$SELECT public.complete_student_profile('CSE First','26CS026','CSE','A')$q$, '24 or 25');
SELECT public.complete_student_profile('MCA First','26MCA026','MCA','A');
SELECT public.test_assert((SELECT year_of_study=1 AND department_code='MCA' FROM public.student_profiles WHERE id=public.test_user(26)), 'MCA 1st year profile saved');
SELECT (public.create_team('MCA Sprint')).id AS mca_team \gset
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.teams WHERE id=:'mca_team'), 'MCA 1st year student can create a team');
SELECT public.test_assert((SELECT (b->'settings'->>'id')='1' AND (b->'profile'->>'department_code')='MCA' AND (b->'team'->>'id')=:'mca_team' AND jsonb_array_length(b->'members')=1 AND NOT (b->>'is_admin')::boolean FROM public.get_my_workspace_bootstrap() b), 'single-RPC workspace bootstrap returns complete MCA team payload');

-- Pre-approved faculty coordinator auto-promotes on first sign-in without a student profile
RESET ROLE;
INSERT INTO auth.users(id,email) VALUES ('90000000-0000-0000-0000-000000000001'::uuid, 'priyanka@mepcoeng.ac.in');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', false);
SELECT public.test_assert((SELECT (b->>'is_admin')::boolean AND (b->'profile') = 'null'::jsonb AND (b->'admin_profile'->>'full_name') = 'Dr. G. Priyanka' AND (b->'admin_profile'->>'designation') = 'AP(Sl.G.)' FROM public.get_my_workspace_bootstrap() b), 'pre-approved faculty email claims admin access without student profile');
SELECT public.test_assert((public.admin_grant_coordinator('faculty2@mepcoeng.ac.in', 'Dr. R. Faculty', 'Professor', 'PhD', '10 Years', '04562-235000', 'organizer')->>'status') = 'pending_login', 'faculty can pre-approve future coordinator before login');
SELECT public.test_assert(EXISTS(SELECT 1 FROM jsonb_array_elements(public.admin_list_coordinators()) c WHERE c->>'email' = 'faculty2@mepcoeng.ac.in' AND NOT (c->>'is_active')::boolean), 'pending faculty coordinator appears in coordinator list');
SELECT public.admin_revoke_coordinator('faculty2@mepcoeng.ac.in');
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.admin_list_coordinators()) c WHERE c->>'email' = 'faculty2@mepcoeng.ac.in'), 'revoked faculty coordinator removed cleanly');
SELECT public.test_fails($q$SELECT public.admin_revoke_coordinator('priyanka@mepcoeng.ac.in')$q$, 'cannot revoke your own');
ROLLBACK;
