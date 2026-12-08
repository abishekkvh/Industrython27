-- Authoritative grants, independent caller validation, and least-privilege defaults.
-- Additive hardening after 007/008. No production records or event/Auth settings are rewritten.
-- Existing public RPC names/parameters/results are retained for deployed-client compatibility.
-- Application objects/migrations are owned by postgres in the verified hosted baseline.
DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS industrython_private;
REVOKE ALL ON SCHEMA industrython_private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION industrython_private.require_actor(p_require_profile BOOLEAN DEFAULT true)
RETURNS UUID LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_uid UUID := auth.uid(); v_email TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Authentication required.'; END IF;
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u
    WHERE u.id=v_uid AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL OR v_email !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='A verified @mepcoeng.ac.in account is required.';
  END IF;
  IF p_require_profile AND NOT EXISTS (
    SELECT 1 FROM public.student_profiles p WHERE p.id=v_uid AND NOT p.is_suspended
      AND p.email=v_email AND p.year_of_study IN (2,3)
      AND p.roll_number ~ '^(24|25)[A-Z0-9]{1,6}$'
      AND p.year_of_study=CASE left(p.roll_number,2) WHEN '24' THEN 3 ELSE 2 END
      AND char_length(trim(p.full_name)) BETWEEN 2 AND 80
  ) THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Complete an eligible, unsuspended student profile first.'; END IF;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION industrython_private.require_admin()
RETURNS UUID LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_uid UUID := industrython_private.require_actor(false);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id=v_uid) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Admin privileges required.';
  END IF;
  RETURN v_uid;
END;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA industrython_private FROM PUBLIC, anon, authenticated;

-- Affect only the verified migration/object-creating role. Keep service_role defaults intact.
-- Global PUBLIC execute must be revoked globally: a schema-level revoke cannot undo it.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA industrython_private REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
-- Platform-owned supabase_admin defaults are not ours to alter. Do not create app objects as that role.



CREATE OR REPLACE FUNCTION public.admin_review_change_request(
  p_request_id UUID, p_decision TEXT, p_admin_notes TEXT DEFAULT NULL
)
RETURNS public.post_registration_change_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.post_registration_change_requests;
  v_team public.teams;
  v_team_id UUID;
  v_old_member UUID;
  v_new_member UUID;
  v_new_leader UUID;
  v_new_name TEXT;
  v_new_ps INTEGER;
  v_recipients UUID[];
  v_recipient UUID;
BEGIN
  PERFORM industrython_private.require_admin();
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision.';
  END IF;
  SELECT team_id INTO v_team_id FROM public.post_registration_change_requests WHERE id = p_request_id;
  SELECT * INTO v_team FROM public.teams WHERE id = v_team_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Team not found.'; END IF;
  SELECT * INTO v_req FROM public.post_registration_change_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Pending change request not found.';
  END IF;
  SELECT array_agg(student_id) INTO v_recipients FROM public.team_members WHERE team_id = v_team.id;

  IF p_decision = 'approved' THEN
    IF v_team.status IS DISTINCT FROM 'registered' THEN
      RAISE EXCEPTION 'Only registered teams can have changes approved.';
    END IF;
    CASE v_req.request_type
      WHEN 'team_name' THEN
        v_new_name := NULLIF(trim(v_req.payload->>'new_team_name'), '');
        IF v_new_name IS NULL OR v_new_name = v_team.team_name THEN
          RAISE EXCEPTION 'Specify a different team name.';
        END IF;
        UPDATE public.teams SET team_name = v_new_name WHERE id = v_team.id;
      WHEN 'problem_statement' THEN
        v_new_ps := (v_req.payload->>'new_ps_id')::INTEGER;
        IF v_new_ps IS NULL OR v_new_ps IS NOT DISTINCT FROM v_team.selected_ps_id OR NOT EXISTS (
          SELECT 1 FROM public.problem_statements WHERE id = v_new_ps AND is_active
        ) THEN RAISE EXCEPTION 'Specify a different active problem statement.'; END IF;
        UPDATE public.teams SET selected_ps_id = v_new_ps WHERE id = v_team.id;
      WHEN 'leadership_change' THEN
        v_new_leader := (v_req.payload->>'new_leader_id')::UUID;
        IF v_new_leader IS NULL OR v_new_leader = v_team.leader_id THEN
          RAISE EXCEPTION 'Specify a different confirmed member as leader.';
        END IF;
        PERFORM 1 FROM public.student_profiles WHERE id = v_new_leader AND NOT is_suspended FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'New leader must be eligible.'; END IF;
        PERFORM 1 FROM public.team_members WHERE team_id = v_team.id AND student_id = v_new_leader AND role = 'member' FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'New leader must be a confirmed team member.'; END IF;
        UPDATE public.team_members SET role = 'member' WHERE team_id = v_team.id AND student_id = v_team.leader_id AND role = 'leader';
        IF NOT FOUND THEN RAISE EXCEPTION 'Current leader membership is inconsistent.'; END IF;
        UPDATE public.team_members SET role = 'leader' WHERE team_id = v_team.id AND student_id = v_new_leader;
        UPDATE public.teams SET leader_id = v_new_leader WHERE id = v_team.id;
      WHEN 'member_replacement' THEN
        v_old_member := (v_req.payload->>'old_student_id')::UUID;
        SELECT id INTO v_new_member FROM public.student_profiles
          WHERE roll_number = upper(trim(v_req.payload->>'new_member_roll_number'))
            AND NOT is_suspended AND year_of_study IN (2, 3) FOR UPDATE;
        IF v_old_member IS NULL OR v_new_member IS NULL OR v_old_member = v_new_member THEN
          RAISE EXCEPTION 'Specify an outgoing member and an eligible replacement roll number.';
        END IF;
        IF v_old_member = v_team.leader_id THEN
          RAISE EXCEPTION 'Transfer leadership before replacing the leader.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.team_members WHERE student_id = v_new_member) THEN
          RAISE EXCEPTION 'Replacement student already belongs to a team.';
        END IF;
        DELETE FROM public.team_members WHERE team_id = v_team.id AND student_id = v_old_member AND role = 'member';
        IF NOT FOUND THEN RAISE EXCEPTION 'Outgoing member is no longer on this team.'; END IF;
        INSERT INTO public.team_members(team_id, student_id, role) VALUES(v_team.id, v_new_member, 'member');
        -- UNIQUE(student_id) protects against concurrent joins to another team.
        UPDATE public.team_invitations SET status = 'cancelled', responded_at = now()
          WHERE invited_student_id = v_new_member AND status = 'pending';
        v_recipients := array_append(v_recipients, v_new_member);
      WHEN 'cancellation' THEN
        UPDATE public.teams SET status = 'cancelled' WHERE id = v_team.id;
        DELETE FROM public.team_members WHERE team_id = v_team.id;
        UPDATE public.team_invitations SET status = 'cancelled', responded_at = now()
          WHERE team_id = v_team.id AND status = 'pending';
      ELSE
        RAISE EXCEPTION 'Unsupported change request type.';
    END CASE;
    IF v_req.request_type <> 'cancellation' AND (
      (SELECT count(*) FROM public.team_members WHERE team_id = v_team.id) NOT BETWEEN 4 AND 6
      OR (SELECT count(*) FROM public.team_members WHERE team_id = v_team.id AND role = 'leader') <> 1
      OR NOT EXISTS (SELECT 1 FROM public.team_members m JOIN public.teams t ON t.id = m.team_id
        WHERE t.id = v_team.id AND m.student_id = t.leader_id AND m.role = 'leader')
    ) THEN RAISE EXCEPTION 'Registered team must retain 4–6 members and exactly one matching leader.'; END IF;
  END IF;

  UPDATE public.post_registration_change_requests SET status = p_decision, admin_notes = p_admin_notes,
    reviewed_by = v_uid, reviewed_at = now() WHERE id = p_request_id RETURNING * INTO v_req;
  FOR v_recipient IN SELECT DISTINCT unnest(v_recipients) LOOP
    PERFORM public.create_notification(v_recipient, 'change_request_reviewed',
      format('Change Request %s', initcap(p_decision)),
      format('Your %s request for team "%s" was %s.%s', replace(v_req.request_type, '_', ' '), v_team.team_name, p_decision, CASE WHEN NULLIF(trim(p_admin_notes), '') IS NULL THEN '' ELSE ' Note: ' || trim(p_admin_notes) END),
      jsonb_build_object('request_id', v_req.id, 'team_id', v_team.id, 'decision', p_decision), '/dashboard');
  END LOOP;
  INSERT INTO public.audit_logs(actor_id, actor_role, action, entity_type, entity_id, details)
    VALUES(v_uid, 'admin', 'change_request_' || p_decision, 'change_request', p_request_id::TEXT,
      jsonb_build_object('team_id', v_team.id, 'type', v_req.request_type, 'payload', v_req.payload));
  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_student_suspended(p_student_id UUID, p_is_suspended BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  PERFORM industrython_private.require_admin();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_is_suspended IS NULL THEN RAISE EXCEPTION 'Specify the suspension state.'; END IF;
  UPDATE public.student_profiles SET is_suspended = p_is_suspended WHERE id = p_student_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile not found.'; END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'admin', CASE WHEN p_is_suspended THEN 'student_suspended' ELSE 'student_unsuspended' END, 'student_profile', p_student_id::text, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_student_suspended(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_set_student_suspended(UUID, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_toggle_problem_statement(p_ps_id INTEGER, p_is_active BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  PERFORM industrython_private.require_admin();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_is_active IS NULL THEN RAISE EXCEPTION 'Specify the active state.'; END IF;
  UPDATE public.problem_statements SET is_active = p_is_active WHERE id = p_ps_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Problem statement not found.'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_toggle_problem_statement(INTEGER, BOOLEAN) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_toggle_problem_statement(INTEGER, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_event_settings(
  p_registration_enabled BOOLEAN,
  p_opens_at TIMESTAMPTZ,
  p_closes_at TIMESTAMPTZ
)
RETURNS public.event_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.event_settings;
BEGIN
  PERFORM industrython_private.require_admin();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_registration_enabled IS NULL OR (p_opens_at IS NOT NULL AND p_closes_at IS NOT NULL AND p_opens_at > p_closes_at) THEN
    RAISE EXCEPTION 'Enter a valid registration window.';
  END IF;

  UPDATE public.event_settings
    SET registration_enabled = p_registration_enabled,
        registration_opens_at = p_opens_at,
        registration_closes_at = p_closes_at
    WHERE id = 1
    RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event settings not found.'; END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'admin', 'event_settings_updated', 'event_settings', '1', jsonb_build_object('enabled', p_registration_enabled, 'opens_at', p_opens_at, 'closes_at', p_closes_at));

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_event_settings(BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_update_event_settings(BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_resource(
  p_resource_key TEXT,
  p_public_url TEXT,
  p_storage_path TEXT,
  p_filename TEXT
)
RETURNS public.official_resources
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row public.official_resources;
BEGIN
  PERFORM industrython_private.require_admin();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.official_resources
    SET public_url = NULLIF(trim(p_public_url), ''),
        storage_path = NULLIF(trim(p_storage_path), ''),
        filename = COALESCE(NULLIF(trim(p_filename), ''), filename)
    WHERE resource_key = p_resource_key
    RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Resource not found.'; END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_resource(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_update_resource(TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_team_invitation(p_invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_invited_id UUID;
  v_team_name TEXT;
  v_team_id UUID;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT t.id INTO v_team_id FROM public.teams t
    JOIN public.team_invitations ti ON ti.team_id = t.id
    WHERE ti.id = p_invitation_id FOR UPDATE OF t;

  UPDATE public.team_invitations ti
    SET status = 'cancelled', responded_at = now()
    FROM public.teams t
    WHERE ti.id = p_invitation_id
      AND ti.team_id = t.id
      AND t.leader_id = v_uid
      AND t.status = 'draft'
      AND ti.status = 'pending'
    RETURNING ti.invited_student_id, t.team_name, t.id INTO v_invited_id, v_team_name, v_team_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unable to cancel invitation.';
  END IF;

  PERFORM public.create_notification(
    v_invited_id,
    'invitation_cancelled',
    'Invitation Cancelled',
    format('Your invitation to join "%s" was cancelled by the team leader.', v_team_name),
    jsonb_build_object('invitation_id', p_invitation_id, 'team_id', v_team_id),
    '/dashboard'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_team_invitation(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.cancel_team_invitation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_student_profile(
  p_full_name TEXT, p_roll_number TEXT, p_department_code TEXT, p_section_code TEXT
)
RETURNS public.student_profiles
LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT public.complete_student_profile(p_full_name, p_roll_number, p_department_code, p_section_code, NULL::TEXT);
$$;

REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_student_profile(
  p_full_name TEXT,
  p_roll_number TEXT,
  p_department_code TEXT,
  p_section_code TEXT,
  p_avatar_url TEXT
)
RETURNS public.student_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_roll TEXT := upper(regexp_replace(trim(p_roll_number), '\s+', '', 'g'));
  v_year SMALLINT;
  v_has_roster BOOLEAN := false;
  v_roster_email_roll TEXT;
  v_roster_roll_email TEXT;
  v_roster_match BOOLEAN := false;
  v_profile public.student_profiles;
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = v_uid AND email_confirmed_at IS NOT NULL;
  IF v_email IS NULL OR v_email !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION 'Only @mepcoeng.ac.in accounts are permitted.';
  END IF;

  IF p_full_name IS NULL OR char_length(trim(p_full_name)) NOT BETWEEN 2 AND 80
    OR NOT EXISTS (SELECT 1 FROM public.academic_departments WHERE code = p_department_code AND is_active)
    OR NOT EXISTS (SELECT 1 FROM public.academic_sections WHERE code = p_section_code AND is_active) THEN
    RAISE EXCEPTION 'A complete name, active department and section are required.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.student_profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'Student profile is already completed and locked.';
  END IF;

  IF v_roll !~ '^(24|25)[A-Z0-9]{1,6}$' THEN
    RAISE EXCEPTION 'Roll number must start with 24 or 25 and be up to 8 alphanumeric characters.';
  END IF;

  v_year := CASE WHEN left(v_roll, 2) = '24' THEN 3 ELSE 2 END;

  SELECT EXISTS (SELECT 1 FROM public.student_eligibility_roster) INTO v_has_roster;

  IF v_has_roster THEN
    SELECT r.roll_number INTO v_roster_email_roll
    FROM public.student_eligibility_roster r
    WHERE lower(r.email) = v_email
    LIMIT 1;

    IF v_roster_email_roll IS NOT NULL AND v_roster_email_roll <> v_roll THEN
      RAISE EXCEPTION 'Your roll number (%) does not match the official college roster record for %.', v_roll, v_email;
    END IF;

    SELECT lower(r.email) INTO v_roster_roll_email
    FROM public.student_eligibility_roster r
    WHERE r.roll_number = v_roll
    LIMIT 1;

    IF v_roster_roll_email IS NOT NULL AND v_roster_roll_email <> v_email THEN
      RAISE EXCEPTION 'Roll number % is assigned to another college email in the official eligibility roster.', v_roll;
    END IF;

    v_roster_match := COALESCE(v_roster_email_roll = v_roll, false);
  END IF;

  INSERT INTO public.student_profiles (
    id, email, full_name, roll_number, department_code, section_code, year_of_study, roster_verified, avatar_url
  ) VALUES (
    v_uid, v_email, trim(p_full_name), v_roll, p_department_code, p_section_code, v_year, v_roster_match, NULLIF(trim(COALESCE(p_avatar_url, '')), '')
  )
  RETURNING * INTO v_profile;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'profile_completed', 'student_profile', v_uid::text, jsonb_build_object('roll_number', v_roll, 'roster_verified', v_roster_match));

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_notification(
  p_recipient_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_action_url TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.notifications (recipient_id, type, title, message, metadata, action_url)
  VALUES (p_recipient_id, p_type, p_title, p_message, COALESCE(p_metadata, '{}'::jsonb), p_action_url)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_notification(UUID, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_team(p_team_name TEXT)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.student_profiles;
  v_clean_name TEXT := trim(p_team_name);
  v_team public.teams;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is currently closed.';
  END IF;

  SELECT * INTO v_profile FROM public.student_profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complete your student profile before creating a team.';
  END IF;
  IF v_profile.is_suspended THEN
    RAISE EXCEPTION 'Your account is currently suspended.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE student_id = v_uid) THEN
    RAISE EXCEPTION 'You already belong to an active team.';
  END IF;

  IF v_clean_name IS NULL OR char_length(v_clean_name) NOT BETWEEN 3 AND 50 THEN
    RAISE EXCEPTION 'Team name must be between 3 and 50 characters.';
  END IF;

  INSERT INTO public.teams (team_name, leader_id, status)
  VALUES (v_clean_name, v_uid, 'draft')
  RETURNING * INTO v_team;

  INSERT INTO public.team_members (team_id, student_id, role)
  VALUES (v_team.id, v_uid, 'leader');

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'team_created', 'team', v_team.id::text, jsonb_build_object('team_code', v_team.team_code, 'team_name', v_team.team_name));

  RETURN v_team;
END;
$$;

REVOKE ALL ON FUNCTION public.create_team(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_team(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.disband_draft_team(p_team_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_team public.teams; v_recipient UUID; v_members JSONB;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN RAISE EXCEPTION 'Registration window must be open.'; END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM auth.uid() OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader can delete a draft team.';
  END IF;
  SELECT jsonb_agg(jsonb_build_object('student_id', student_id, 'role', role)) INTO v_members FROM public.team_members WHERE team_id = p_team_id;
  FOR v_recipient IN
    SELECT student_id FROM public.team_members WHERE team_id = p_team_id
    UNION SELECT invited_student_id FROM public.team_invitations WHERE team_id = p_team_id AND status = 'pending'
  LOOP
    PERFORM public.create_notification(v_recipient, 'membership_removed', 'Team disbanded',
      format('Draft team "%s" (%s) was disbanded. You can create or join another team.', v_team.team_name, v_team.team_code),
      jsonb_build_object('team_id', p_team_id), '/team');
  END LOOP;
  UPDATE public.teams SET status = 'cancelled' WHERE id = p_team_id;
  UPDATE public.team_invitations SET status = 'cancelled', responded_at = now() WHERE team_id = p_team_id AND status = 'pending';
  DELETE FROM public.team_members WHERE team_id = p_team_id;
  INSERT INTO public.audit_logs(actor_id, actor_role, action, entity_type, entity_id, details)
    VALUES(auth.uid(), 'student', 'team_disbanded', 'team', p_team_id::TEXT, jsonb_build_object('team_code', v_team.team_code, 'former_members', v_members));
END;
$$;

REVOKE ALL ON FUNCTION public.disband_draft_team(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.disband_draft_team(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_mepco_email_domain()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.email IS NULL OR lower(trim(NEW.email)) !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION 'Only official @mepcoeng.ac.in email addresses are permitted.';
  END IF;
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_mepco_email_domain() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_incoming_invitations()
RETURNS TABLE (
  id UUID,
  team_id UUID,
  team_code TEXT,
  team_name TEXT,
  leader_name TEXT,
  invited_by UUID,
  invited_student_id UUID,
  invited_roll_number TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  RETURN QUERY
  SELECT
    ti.id,
    ti.team_id,
    t.team_code,
    t.team_name,
    sp.full_name AS leader_name,
    ti.invited_by,
    ti.invited_student_id,
    ti.invited_roll_number,
    ti.status,
    ti.created_at,
    ti.responded_at
  FROM public.team_invitations ti
  JOIN public.teams t ON t.id = ti.team_id
  LEFT JOIN public.student_profiles sp ON sp.id = ti.invited_by
  WHERE ti.invited_student_id = v_uid
    AND ti.status = 'pending'
  ORDER BY ti.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_incoming_invitations() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_my_incoming_invitations() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_team_invitations_with_details(p_team_id UUID)
RETURNS TABLE (
  id UUID,
  team_id UUID,
  invited_by UUID,
  invited_student_id UUID,
  invited_roll_number TEXT,
  invited_student_name TEXT,
  invited_department TEXT,
  invited_year SMALLINT,
  status TEXT,
  created_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (public.is_admin() OR public.is_team_leader(p_team_id) OR public.is_team_member(p_team_id)) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  RETURN QUERY
  SELECT
    ti.id,
    ti.team_id,
    ti.invited_by,
    ti.invited_student_id,
    ti.invited_roll_number,
    sp.full_name AS invited_student_name,
    sp.department_code AS invited_department,
    sp.year_of_study AS invited_year,
    ti.status,
    ti.created_at,
    ti.responded_at
  FROM public.team_invitations ti
  LEFT JOIN public.student_profiles sp ON sp.id = ti.invited_student_id
  WHERE ti.team_id = p_team_id
  ORDER BY ti.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_team_invitations_with_details(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_team_invitations_with_details(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_pending_invite_for_team(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_invitations
    WHERE team_id = p_team_id
      AND invited_student_id = auth.uid()
      AND status = 'pending'
  );
$$;

REVOKE ALL ON FUNCTION public.has_pending_invite_for_team(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.has_pending_invite_for_team(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_registration_open()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.event_settings
    WHERE id = 1
      AND registration_enabled = true
      AND (registration_opens_at IS NULL OR now() >= registration_opens_at)
      AND (registration_closes_at IS NULL OR now() <= registration_closes_at)
  );
$$;

REVOKE ALL ON FUNCTION public.is_registration_open() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_registration_open() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_team_leader(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.teams
    WHERE id = p_team_id
      AND leader_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_team_leader(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_team_leader(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_team_member(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_members
    WHERE team_id = p_team_id
      AND student_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_team_member(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_team_member(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_team(p_team_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_profile public.student_profiles;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'You can only leave a draft team.';
  END IF;

  IF v_team.leader_id = v_uid THEN
    RAISE EXCEPTION 'Transfer leadership to another member before leaving the team.';
  END IF;

  DELETE FROM public.team_members WHERE team_id = p_team_id AND student_id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this team.';
  END IF;

  SELECT * INTO v_profile FROM public.student_profiles WHERE id = v_uid;

  PERFORM public.create_notification(
    v_team.leader_id,
    'membership_removed',
    'Member Left Team',
    format('%s (%s) left your draft team "%s".', COALESCE(v_profile.full_name, 'A member'), COALESCE(v_profile.roll_number, ''), v_team.team_name),
    jsonb_build_object('team_id', p_team_id, 'student_roll', v_profile.roll_number),
    '/team'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'member_left', 'team', p_team_id::text, jsonb_build_object('student_id', v_uid, 'roll_number', v_profile.roll_number));
END;
$$;

REVOKE ALL ON FUNCTION public.leave_team(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.leave_team(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.lookup_student_by_roll(p_roll_number TEXT)
RETURNS TABLE (
  student_id UUID,
  full_name TEXT,
  roll_number TEXT,
  department_code TEXT,
  section_code TEXT,
  year_of_study SMALLINT,
  already_in_team BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_roll TEXT := upper(regexp_replace(trim(p_roll_number), '\s+', '', 'g'));
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.teams WHERE leader_id = v_uid AND status = 'draft') THEN
    RAISE EXCEPTION 'Only a draft team leader can look up students by roll number.';
  END IF;

  RETURN QUERY
  SELECT
    sp.id,
    sp.full_name,
    sp.roll_number,
    sp.department_code,
    sp.section_code,
    sp.year_of_study,
    EXISTS (SELECT 1 FROM public.team_members tm WHERE tm.student_id = sp.id) AS already_in_team
  FROM public.student_profiles sp
  WHERE sp.roll_number = v_roll
    AND sp.is_suspended = false
    AND sp.id <> v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_student_by_roll(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.lookup_student_by_roll(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.notifications
    SET is_read = true,
        read_at = COALESCE(read_at, now())
    WHERE recipient_id = v_uid
      AND is_read = false;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.notifications
    SET is_read = true,
        read_at = COALESCE(read_at, now())
    WHERE id = p_notification_id
      AND recipient_id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_notification_read(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_team_member(p_team_id UUID, p_member_student_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can remove members.';
  END IF;

  IF p_member_student_id = v_uid THEN
    RAISE EXCEPTION 'Transfer leadership before leaving the team.';
  END IF;

  DELETE FROM public.team_members
  WHERE team_id = p_team_id AND student_id = p_member_student_id AND role = 'member';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found.';
  END IF;

  PERFORM public.create_notification(
    p_member_student_id,
    'membership_removed',
    'Removed from Team',
    format('You were removed from draft team "%s" (%s) by the team leader.', v_team.team_name, v_team.team_code),
    jsonb_build_object('team_id', p_team_id, 'team_code', v_team.team_code),
    '/dashboard'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'member_removed', 'team', p_team_id::text, jsonb_build_object('removed_student_id', p_member_student_id));
END;
$$;

REVOKE ALL ON FUNCTION public.remove_team_member(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.remove_team_member(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.rename_draft_team(p_team_id UUID, p_team_name TEXT)
RETURNS public.teams LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_team public.teams;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN RAISE EXCEPTION 'Registration window must be open.'; END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM auth.uid() OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader can rename a draft team.';
  END IF;
  IF p_team_name IS NULL OR char_length(trim(p_team_name)) NOT BETWEEN 3 AND 50
    OR trim(p_team_name) !~ '^[a-zA-Z0-9[:space:]_&.''-]+$' THEN RAISE EXCEPTION 'Enter a valid team name (3–50 characters).'; END IF;
  UPDATE public.teams SET team_name = trim(p_team_name) WHERE id = p_team_id RETURNING * INTO v_team;
  INSERT INTO public.audit_logs(actor_id, actor_role, action, entity_type, entity_id, details)
    VALUES(auth.uid(), 'student', 'team_renamed', 'team', p_team_id::TEXT, jsonb_build_object('team_name', v_team.team_name));
  RETURN v_team;
END;
$$;

REVOKE ALL ON FUNCTION public.rename_draft_team(UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.rename_draft_team(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_team_invitation(p_invitation_id UUID, p_accept BOOLEAN)
RETURNS public.team_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_inv public.team_invitations;
  v_team public.teams;
  v_profile public.student_profiles;
  v_count INTEGER;
  v_team_id UUID;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_accept IS NULL THEN RAISE EXCEPTION 'Specify accept or decline.'; END IF;
  SELECT team_id INTO v_team_id FROM public.team_invitations WHERE id = p_invitation_id AND invited_student_id = v_uid;
  SELECT * INTO v_team FROM public.teams WHERE id = v_team_id FOR UPDATE;
  SELECT * INTO v_inv FROM public.team_invitations WHERE id = p_invitation_id FOR UPDATE;
  IF NOT FOUND OR v_inv.invited_student_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Invitation not found.';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'This invitation is no longer pending.';
  END IF;

  SELECT * INTO v_profile FROM public.student_profiles WHERE id = v_uid FOR UPDATE;

  IF NOT p_accept THEN
    UPDATE public.team_invitations
      SET status = 'rejected', responded_at = now()
      WHERE id = p_invitation_id
      RETURNING * INTO v_inv;

    IF v_team.id IS NOT NULL THEN
      PERFORM public.create_notification(
        v_team.leader_id,
        'invitation_declined',
        'Invitation Declined',
        format('%s (%s) declined your invitation to join "%s".', COALESCE(v_profile.full_name, 'A student'), COALESCE(v_profile.roll_number, ''), v_team.team_name),
        jsonb_build_object('invitation_id', p_invitation_id, 'team_id', v_team.id, 'student_roll', v_profile.roll_number),
        '/team'
      );
    END IF;

    RETURN v_inv;
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  IF v_profile.id IS NULL OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Complete an eligible student profile before joining a team.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE student_id = v_uid) THEN
    RAISE EXCEPTION 'You already belong to an active team.';
  END IF;

  IF v_team.id IS NULL OR v_team.status IS DISTINCT FROM 'draft' THEN
    UPDATE public.team_invitations SET status = 'expired', responded_at = now() WHERE id = p_invitation_id;
    RAISE EXCEPTION 'This team is no longer accepting members.';
  END IF;

  SELECT count(*) INTO v_count FROM public.team_members WHERE team_id = v_team.id;
  IF v_count >= 6 THEN
    UPDATE public.team_invitations SET status = 'cancelled', responded_at = now() WHERE id = p_invitation_id;
    RAISE EXCEPTION 'This team has already reached 6 confirmed members.';
  END IF;

  INSERT INTO public.team_members (team_id, student_id, role)
  VALUES (v_team.id, v_uid, 'member');

  UPDATE public.team_invitations
    SET status = 'accepted', responded_at = now()
    WHERE id = p_invitation_id
    RETURNING * INTO v_inv;

  -- Cancel all other pending invitations for this student
  UPDATE public.team_invitations
    SET status = 'cancelled', responded_at = now()
    WHERE invited_student_id = v_uid AND status = 'pending' AND id <> p_invitation_id;

  -- If team now reached 6 confirmed members, cancel remaining pending invitations for the team
  IF v_count + 1 >= 6 THEN
    UPDATE public.team_invitations
      SET status = 'cancelled', responded_at = now()
      WHERE team_id = v_team.id AND status = 'pending';
  END IF;

  PERFORM public.create_notification(
    v_team.leader_id,
    'invitation_accepted',
    'Teammate Joined!',
    format('%s (%s) accepted your invitation and joined "%s".', v_profile.full_name, v_profile.roll_number, v_team.team_name),
    jsonb_build_object('invitation_id', p_invitation_id, 'team_id', v_team.id, 'student_roll', v_profile.roll_number),
    '/team'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'invitation_accepted', 'team', v_team.id::text, jsonb_build_object('invitation_id', p_invitation_id));

  RETURN v_inv;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_team_invitation(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.respond_team_invitation(UUID, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.select_team_problem_statement(p_team_id UUID, p_ps_id INTEGER)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can change the Problem Statement.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.problem_statements WHERE id = p_ps_id AND is_active = true) THEN
    RAISE EXCEPTION 'Selected Problem Statement is unavailable.';
  END IF;

  UPDATE public.teams SET selected_ps_id = p_ps_id WHERE id = p_team_id RETURNING * INTO v_team;
  RETURN v_team;
END;
$$;

REVOKE ALL ON FUNCTION public.select_team_problem_statement(UUID, INTEGER) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.select_team_problem_statement(UUID, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.send_team_invitation(p_team_id UUID, p_roll_number TEXT)
RETURNS public.team_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_leader public.student_profiles;
  v_target public.student_profiles;
  v_roll TEXT := upper(regexp_replace(trim(p_roll_number), '\s+', '', 'g'));
  v_member_count INTEGER;
  v_invite public.team_invitations;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader of an editable draft team can send invitations.';
  END IF;

  SELECT * INTO v_leader FROM public.student_profiles WHERE id = v_uid;

  SELECT count(*) INTO v_member_count FROM public.team_members WHERE team_id = p_team_id;
  IF v_member_count >= 6 THEN
    RAISE EXCEPTION 'Your team has already reached the maximum of 6 confirmed members.';
  END IF;

  SELECT * INTO v_target FROM public.student_profiles WHERE roll_number = v_roll;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No student with roll number % has signed in and completed their profile yet. Ask them to sign in with Google first.', v_roll;
  END IF;

  IF v_target.is_suspended THEN
    RAISE EXCEPTION 'This student account is not eligible for invitations.';
  END IF;

  IF v_target.id = v_uid THEN
    RAISE EXCEPTION 'You cannot invite yourself.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE student_id = v_target.id) THEN
    RAISE EXCEPTION 'This student already belongs to another active team.';
  END IF;

  INSERT INTO public.team_invitations (team_id, invited_by, invited_student_id, invited_roll_number, status)
  VALUES (p_team_id, v_uid, v_target.id, v_target.roll_number, 'pending')
  RETURNING * INTO v_invite;

  PERFORM public.create_notification(
    v_target.id,
    'invitation_received',
    'Team Invitation Received',
    format('%s (%s) invited you to join team "%s" (%s).', COALESCE(v_leader.full_name, 'Team Leader'), COALESCE(v_leader.roll_number, ''), v_team.team_name, v_team.team_code),
    jsonb_build_object(
      'invitation_id', v_invite.id,
      'team_id', v_team.id,
      'team_code', v_team.team_code,
      'team_name', v_team.team_name,
      'leader_name', v_leader.full_name,
      'leader_roll', v_leader.roll_number
    ),
    '/dashboard'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'invitation_sent', 'team_invitation', v_invite.id::text, jsonb_build_object('team_id', p_team_id, 'target_roll', v_target.roll_number));

  RETURN v_invite;
END;
$$;

REVOKE ALL ON FUNCTION public.send_team_invitation(UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.send_team_invitation(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.shares_team_with(p_other_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_members tm_self
    JOIN public.team_members tm_other ON tm_self.team_id = tm_other.team_id
    WHERE tm_self.student_id = auth.uid()
      AND tm_other.student_id = p_other_student_id
  );
$$;

REVOKE ALL ON FUNCTION public.shares_team_with(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.shares_team_with(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_change_request(
  p_team_id UUID,
  p_request_type TEXT,
  p_payload JSONB,
  p_reason TEXT
)
RETURNS public.post_registration_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_req public.post_registration_change_requests;
  v_member_rec RECORD;
BEGIN
  PERFORM industrython_private.require_actor(true);
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'registered' THEN
    RAISE EXCEPTION 'Only the leader of a registered team can submit a change request.';
  END IF;

  INSERT INTO public.post_registration_change_requests (team_id, requested_by, request_type, payload, reason)
  VALUES (p_team_id, v_uid, p_request_type, COALESCE(p_payload, '{}'::jsonb), trim(p_reason))
  RETURNING * INTO v_req;

  FOR v_member_rec IN
    SELECT student_id FROM public.team_members WHERE team_id = p_team_id
  LOOP
    PERFORM public.create_notification(
      v_member_rec.student_id,
      'change_request_submitted',
      'Change Request Submitted',
      format('A %s change request was submitted for team "%s" (%s) and is pending admin review.', replace(p_request_type, '_', ' '), v_team.team_name, v_team.team_code),
      jsonb_build_object('request_id', v_req.id, 'team_id', v_team.id, 'request_type', p_request_type),
      '/dashboard'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'change_request_submitted', 'change_request', v_req.id::text, jsonb_build_object('team_id', p_team_id, 'type', p_request_type));

  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_change_request(UUID, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_change_request(UUID, TEXT, JSONB, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_final_registration(
  p_team_id UUID,
  p_declaration_text TEXT,
  p_cancel_pending_invites BOOLEAN DEFAULT false
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_member_count INTEGER;
  v_pending_count INTEGER;
  v_ineligible_count INTEGER;
  v_member_rec RECORD;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found.';
  END IF;

  IF v_team.leader_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'Only the team leader can finalize registration.'; END IF;

  IF v_team.status = 'registered' THEN
    RETURN v_team;
  END IF;

  IF v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can finalize registration.';
  END IF;

  IF v_team.selected_ps_id IS NULL THEN
    RAISE EXCEPTION 'Select a problem statement before submitting registration.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.problem_statements WHERE id = v_team.selected_ps_id AND is_active = true) THEN
    RAISE EXCEPTION 'The selected problem statement is not currently active.';
  END IF;

  SELECT count(*) INTO v_member_count FROM public.team_members WHERE team_id = p_team_id;
  IF v_member_count < 4 OR v_member_count > 6 THEN
    RAISE EXCEPTION 'Teams must have between 4 and 6 confirmed members (currently %).', v_member_count;
  END IF;

  SELECT count(*) INTO v_pending_count FROM public.team_invitations WHERE team_id = p_team_id AND status = 'pending';
  IF v_pending_count > 0 THEN
    IF p_cancel_pending_invites THEN
      UPDATE public.team_invitations
        SET status = 'cancelled', responded_at = now()
        WHERE team_id = p_team_id AND status = 'pending';
    ELSE
      RAISE EXCEPTION 'Cancel or resolve all pending invitations before submitting.';
    END IF;
  END IF;

  PERFORM sp.id FROM public.student_profiles sp JOIN public.team_members tm ON tm.student_id = sp.id
    WHERE tm.team_id = p_team_id ORDER BY sp.id FOR SHARE OF sp;

  SELECT count(*) INTO v_ineligible_count
    FROM public.team_members tm
    LEFT JOIN public.student_profiles sp ON sp.id = tm.student_id
    LEFT JOIN auth.users u ON u.id = sp.id
    WHERE tm.team_id = p_team_id AND (sp.id IS NULL OR sp.is_suspended = true OR sp.year_of_study NOT IN (2, 3) OR sp.roll_number IS NULL OR char_length(trim(sp.full_name)) < 2 OR u.email_confirmed_at IS NULL OR lower(u.email) IS DISTINCT FROM sp.email);

  IF v_ineligible_count > 0 THEN
    RAISE EXCEPTION 'One or more team members are currently ineligible.';
  END IF;

  IF (SELECT count(*) FROM public.team_members WHERE team_id = p_team_id AND role = 'leader') <> 1
    OR NOT EXISTS (SELECT 1 FROM public.team_members WHERE team_id = p_team_id AND student_id = v_uid AND role = 'leader') THEN
    RAISE EXCEPTION 'Exactly one matching team leader is required.';
  END IF;

  IF p_declaration_text IS NULL OR char_length(trim(p_declaration_text)) < 10 THEN
    RAISE EXCEPTION 'Accept the event declaration before submitting.';
  END IF;

  INSERT INTO public.registration_declarations (team_id, accepted_by, declaration_text)
  VALUES (p_team_id, v_uid, trim(p_declaration_text))
  ON CONFLICT (team_id) DO NOTHING;

  UPDATE public.teams
    SET status = 'registered',
        declaration_accepted_at = now(),
        registered_at = now()
    WHERE id = p_team_id
    RETURNING * INTO v_team;

  FOR v_member_rec IN
    SELECT student_id FROM public.team_members WHERE team_id = p_team_id
  LOOP
    PERFORM public.create_notification(
      v_member_rec.student_id,
      'registration_completed',
      'Registration Confirmed!',
      format('Team "%s" (%s) is officially registered for MEPCO INDUSTRYTHON 2027.', v_team.team_name, v_team.team_code),
      jsonb_build_object('team_id', v_team.id, 'team_code', v_team.team_code),
      '/registration-success'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'team_registered', 'team', p_team_id::text, jsonb_build_object('team_code', v_team.team_code, 'member_count', v_member_count));

  RETURN v_team;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_final_registration(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_final_registration(UUID, TEXT, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.transfer_team_leadership(p_team_id UUID, p_new_leader_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  PERFORM industrython_private.require_actor(true);
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id IS DISTINCT FROM v_uid OR v_team.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can transfer leadership.';
  END IF;

  IF p_new_leader_id = v_uid THEN
    RAISE EXCEPTION 'You are already the team leader.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.student_profiles WHERE id = p_new_leader_id AND NOT is_suspended) THEN
    RAISE EXCEPTION 'New leader must be eligible.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.team_members WHERE team_id = p_team_id AND student_id = p_new_leader_id) THEN
    RAISE EXCEPTION 'Selected student must be a confirmed team member.';
  END IF;

  UPDATE public.team_members SET role = 'member' WHERE team_id = p_team_id AND student_id = v_uid;
  UPDATE public.team_members SET role = 'leader' WHERE team_id = p_team_id AND student_id = p_new_leader_id;
  UPDATE public.teams SET leader_id = p_new_leader_id WHERE id = p_team_id;

  PERFORM public.create_notification(v_uid, 'change_request_reviewed', 'Leadership transferred', 'You are now a regular member of ' || v_team.team_name, jsonb_build_object('team_id', p_team_id), '/team');
  PERFORM public.create_notification(p_new_leader_id, 'change_request_reviewed', 'You are now team leader', 'Leadership of ' || v_team.team_name || ' was transferred to you.', jsonb_build_object('team_id', p_team_id), '/team');

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'leadership_transferred', 'team', p_team_id::text, jsonb_build_object('new_leader_id', p_new_leader_id));
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_team_leadership(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.transfer_team_leadership(UUID, UUID) TO authenticated;

-- RLS policies are unchanged; only unnecessary SQL privileges are removed.
REVOKE ALL ON TABLE public.academic_departments, public.academic_sections, public.student_eligibility_roster, public.student_profiles, public.admin_users, public.problem_statements, public.teams, public.team_members, public.team_invitations, public.registration_declarations, public.post_registration_change_requests, public.event_settings, public.official_resources, public.audit_logs, public.notifications FROM anon, authenticated;
GRANT SELECT ON TABLE public.academic_departments, public.academic_sections, public.problem_statements, public.event_settings, public.official_resources TO anon;
GRANT SELECT ON TABLE public.academic_departments, public.academic_sections, public.student_eligibility_roster, public.student_profiles, public.admin_users, public.problem_statements, public.teams, public.team_members, public.team_invitations, public.registration_declarations, public.post_registration_change_requests, public.event_settings, public.official_resources, public.audit_logs, public.notifications TO authenticated;
GRANT INSERT, UPDATE ON TABLE public.student_eligibility_roster TO authenticated;
REVOKE ALL ON SEQUENCE public.team_code_seq FROM anon, authenticated;
-- Existing service_role grants, owner privileges, RLS policies, triggers and Realtime publication are preserved.
NOTIFY pgrst, 'reload schema';
