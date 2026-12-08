-- No data rewrites, registration-window changes, or auth configuration changes.
-- Remove the old overload before recreating it as a compatibility wrapper.
DROP FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT);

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
SET search_path = public, auth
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

GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;


REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
CREATE FUNCTION public.complete_student_profile(
  p_full_name TEXT, p_roll_number TEXT, p_department_code TEXT, p_section_code TEXT
)
RETURNS public.student_profiles
LANGUAGE sql SECURITY DEFINER SET search_path = public, auth
AS $$
  SELECT public.complete_student_profile(p_full_name, p_roll_number, p_department_code, p_section_code, NULL::TEXT);
$$;
REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Lock the team before the request, matching other team mutation lock order.
-- A failed validation or constraint aborts both the change and its approval.
CREATE OR REPLACE FUNCTION public.admin_review_change_request(
  p_request_id UUID, p_decision TEXT, p_admin_notes TEXT DEFAULT NULL
)
RETURNS public.post_registration_change_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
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
    IF v_team.status <> 'registered' THEN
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
REVOKE ALL ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) TO authenticated;
NOTIFY pgrst, 'reload schema';
