-- ============================================================================
-- Add MCA department (1st Year only, roll prefix 25) and keep BE/BTech 2nd & 3rd Year
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

INSERT INTO public.academic_departments (code, name, is_active)
VALUES ('MCA', 'Master of Computer Applications', true)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    is_active = true;

ALTER TABLE public.student_eligibility_roster
  DROP CONSTRAINT IF EXISTS student_eligibility_roster_year_of_study_check,
  ADD CONSTRAINT student_eligibility_roster_year_of_study_check CHECK (year_of_study IN (1, 2, 3));

ALTER TABLE public.student_profiles
  DROP CONSTRAINT IF EXISTS student_profiles_year_of_study_check,
  ADD CONSTRAINT student_profiles_year_of_study_check CHECK (year_of_study IN (1, 2, 3)),
  DROP CONSTRAINT IF EXISTS chk_profile_roll_year_match,
  ADD CONSTRAINT chk_profile_roll_year_match CHECK (
    (department_code = 'MCA' AND left(roll_number, 2) = '25' AND year_of_study = 1) OR
    (department_code <> 'MCA' AND (
      (left(roll_number, 2) = '24' AND year_of_study = 3) OR
      (left(roll_number, 2) = '25' AND year_of_study = 2)
    ))
  );

CREATE OR REPLACE FUNCTION industrython_private.is_eligible_profile(
  p_department_code TEXT,
  p_roll_number TEXT,
  p_year SMALLINT
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT (
    p_department_code = 'MCA'
    AND p_roll_number ~ '^25[A-Z0-9]{1,6}$'
    AND p_year = 1
  ) OR (
    p_department_code <> 'MCA'
    AND p_roll_number ~ '^(24|25)[A-Z0-9]{1,6}$'
    AND p_year = CASE left(p_roll_number, 2) WHEN '24' THEN 3 ELSE 2 END
  );
$$;

REVOKE ALL ON FUNCTION industrython_private.is_eligible_profile(TEXT, TEXT, SMALLINT) FROM PUBLIC, anon, authenticated;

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
      AND p.email=v_email
      AND industrython_private.is_eligible_profile(p.department_code, p.roll_number, p.year_of_study)
      AND char_length(trim(p.full_name)) BETWEEN 2 AND 80
  ) THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Complete an eligible, unsuspended student profile first.'; END IF;
  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION industrython_private.require_actor(BOOLEAN) FROM PUBLIC, anon, authenticated;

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

  IF p_department_code = 'MCA' AND left(v_roll, 2) <> '25' THEN
    RAISE EXCEPTION 'MCA eligibility is open to 1st Year (25...) students only.';
  END IF;

  v_year := CASE
    WHEN p_department_code = 'MCA' THEN 1
    WHEN left(v_roll, 2) = '24' THEN 3
    ELSE 2
  END;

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
  v_new_name TEXT;
  v_new_ps INTEGER;
  v_new_leader UUID;
  v_old_member UUID;
  v_new_member UUID;
  v_recipients UUID[] := ARRAY[]::UUID[];
  v_recipient UUID;
BEGIN
  PERFORM industrython_private.require_admin();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.';
  END IF;

  SELECT * INTO v_req FROM public.post_registration_change_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Change request not found.';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been reviewed.';
  END IF;

  IF p_decision = 'approved' THEN
    SELECT * INTO v_team FROM public.teams WHERE id = v_req.team_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Team not found.';
    END IF;
    IF v_team.status <> 'registered' THEN
      RAISE EXCEPTION 'Only registered teams can apply post-registration changes.';
    END IF;

    SELECT COALESCE(array_agg(student_id), ARRAY[]::UUID[]) INTO v_recipients
    FROM public.team_members WHERE team_id = v_team.id;

    CASE v_req.request_type
      WHEN 'team_name' THEN
        v_new_name := trim(COALESCE(v_req.payload->>'new_team_name', ''));
        IF char_length(v_new_name) NOT BETWEEN 3 AND 50 THEN
          RAISE EXCEPTION 'Replacement team name must be 3–50 characters.';
        END IF;
        UPDATE public.teams SET team_name = v_new_name WHERE id = v_team.id;
      WHEN 'problem_statement' THEN
        v_new_ps := (v_req.payload->>'new_ps_id')::INTEGER;
        IF NOT EXISTS (SELECT 1 FROM public.problem_statements WHERE id = v_new_ps AND is_active) THEN
          RAISE EXCEPTION 'Selected problem statement is not active.';
        END IF;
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
            AND NOT is_suspended
            AND industrython_private.is_eligible_profile(department_code, roll_number, year_of_study)
          FOR UPDATE;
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
  ELSE
    SELECT COALESCE(array_agg(student_id), ARRAY[]::UUID[]) INTO v_recipients
    FROM public.team_members WHERE team_id = v_req.team_id;
  END IF;

  UPDATE public.post_registration_change_requests
  SET status = p_decision, admin_notes = NULLIF(trim(COALESCE(p_admin_notes, '')), ''), reviewed_by = v_uid, reviewed_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  FOREACH v_recipient IN ARRAY v_recipients LOOP
    PERFORM public.create_notification(
      v_recipient,
      'change_request_reviewed',
      format('Change Request %s', initcap(p_decision)),
      format('Your team''s %s request was %s by an admin.', replace(v_req.request_type, '_', ' '), p_decision),
      jsonb_build_object('request_id', v_req.id, 'team_id', v_req.team_id, 'decision', p_decision),
      '/team'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'admin', 'change_request_' || p_decision, 'change_request', p_request_id::text, jsonb_build_object('request_type', v_req.request_type));

  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_final_registration(
  p_team_id UUID, p_declaration_text TEXT, p_cancel_pending_invites BOOLEAN DEFAULT false
)
RETURNS public.teams LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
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
    WHERE tm.team_id = p_team_id
      AND (
        sp.id IS NULL
        OR sp.is_suspended = true
        OR NOT industrython_private.is_eligible_profile(sp.department_code, sp.roll_number, sp.year_of_study)
        OR sp.roll_number IS NULL
        OR char_length(trim(sp.full_name)) < 2
        OR u.email_confirmed_at IS NULL
        OR lower(u.email) IS DISTINCT FROM sp.email
      );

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
      format('Team "%s" (%s) is officially registered for Mepco TechSprint.', v_team.team_name, v_team.team_code),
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

NOTIFY pgrst, 'reload schema';
