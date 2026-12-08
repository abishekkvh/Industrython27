-- Draft mutations serialize on the team row; existing RLS remains unchanged.

CREATE OR REPLACE FUNCTION public.remove_team_member(p_team_id UUID, p_member_student_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.leave_team(p_team_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_profile public.student_profiles;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.transfer_team_leadership(p_team_id UUID, p_new_leader_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Authentication required and registration window must be open.';
  END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.cancel_team_invitation(p_invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_invited_id UUID;
  v_team_name TEXT;
  v_team_id UUID;
BEGIN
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

CREATE OR REPLACE FUNCTION public.respond_team_invitation(p_invitation_id UUID, p_accept BOOLEAN)
RETURNS public.team_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_inv public.team_invitations;
  v_team public.teams;
  v_profile public.student_profiles;
  v_count INTEGER;
  v_team_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_accept IS NULL THEN RAISE EXCEPTION 'Specify accept or decline.'; END IF;
  SELECT team_id INTO v_team_id FROM public.team_invitations WHERE id = p_invitation_id AND invited_student_id = v_uid;
  SELECT * INTO v_team FROM public.teams WHERE id = v_team_id FOR UPDATE;
  SELECT * INTO v_inv FROM public.team_invitations WHERE id = p_invitation_id FOR UPDATE;
  IF NOT FOUND OR v_inv.invited_student_id <> v_uid THEN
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

  IF v_team.id IS NULL OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.submit_final_registration(
  p_team_id UUID,
  p_declaration_text TEXT,
  p_cancel_pending_invites BOOLEAN DEFAULT false
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_member_count INTEGER;
  v_pending_count INTEGER;
  v_ineligible_count INTEGER;
  v_member_rec RECORD;
BEGIN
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

  IF v_team.leader_id <> v_uid THEN RAISE EXCEPTION 'Only the team leader can finalize registration.'; END IF;

  IF v_team.status = 'registered' THEN
    RETURN v_team;
  END IF;

  IF v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.rename_draft_team(p_team_id UUID, p_team_name TEXT)
RETURNS public.teams LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE v_team public.teams;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN RAISE EXCEPTION 'Registration window must be open.'; END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> auth.uid() OR v_team.status <> 'draft' THEN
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

CREATE OR REPLACE FUNCTION public.disband_draft_team(p_team_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE v_team public.teams; v_recipient UUID; v_members JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_registration_open() THEN RAISE EXCEPTION 'Registration window must be open.'; END IF;
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> auth.uid() OR v_team.status <> 'draft' THEN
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
REVOKE ALL ON FUNCTION public.rename_draft_team(UUID, TEXT), public.disband_draft_team(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_draft_team(UUID, TEXT), public.disband_draft_team(UUID) TO authenticated;
NOTIFY pgrst, 'reload schema';
