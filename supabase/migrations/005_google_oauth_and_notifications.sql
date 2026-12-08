-- ============================================================================
-- MEPCO INDUSTRYTHON 2027 - Google OAuth Profile Support & In-App Notifications
-- ============================================================================

-- 1. Add Google profile picture column to student_profiles
ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. Persistent In-App Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'invitation_received',
    'invitation_accepted',
    'invitation_declined',
    'invitation_cancelled',
    'membership_removed',
    'registration_completed',
    'change_request_submitted',
    'change_request_reviewed'
  )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications(recipient_id, is_read)
  WHERE is_read = false;

-- Enable strict deny-by-default RLS on notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT
  USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS "Users mark own notifications read" ON public.notifications;
CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- Enable Supabase Realtime for notifications
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;

-- 3. Trusted Internal Helper to Insert Notifications (Not callable directly by clients)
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
SET search_path = public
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

-- 4. Client RPCs to Mark Notifications Read
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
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

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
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

GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

-- 5. Update complete_student_profile to support avatar_url and strict roster verification when roster exists
CREATE OR REPLACE FUNCTION public.complete_student_profile(
  p_full_name TEXT,
  p_roll_number TEXT,
  p_department_code TEXT,
  p_section_code TEXT,
  p_avatar_url TEXT DEFAULT NULL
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

  SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL OR v_email !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION 'Only @mepcoeng.ac.in accounts are permitted.';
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

    v_roster_match := (v_roster_email_roll = v_roll);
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

-- 6. Update Transactional Team & Admin RPCs to Emit Persistent In-App Notifications

CREATE OR REPLACE FUNCTION public.send_team_invitation(p_team_id UUID, p_roll_number TEXT)
RETURNS public.team_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_inv FROM public.team_invitations WHERE id = p_invitation_id FOR UPDATE;
  IF NOT FOUND OR v_inv.invited_student_id <> v_uid THEN
    RAISE EXCEPTION 'Invitation not found.';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'This invitation is no longer pending.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = v_inv.team_id FOR UPDATE;
  SELECT * INTO v_profile FROM public.student_profiles WHERE id = v_uid;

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

  SELECT count(*) INTO v_ineligible_count
    FROM public.team_members tm
    JOIN public.student_profiles sp ON sp.id = tm.student_id
    WHERE tm.team_id = p_team_id AND (sp.is_suspended = true OR sp.year_of_study NOT IN (2, 3));

  IF v_ineligible_count > 0 THEN
    RAISE EXCEPTION 'One or more team members are currently ineligible.';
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

CREATE OR REPLACE FUNCTION public.submit_change_request(
  p_team_id UUID,
  p_request_type TEXT,
  p_payload JSONB,
  p_reason TEXT
)
RETURNS public.post_registration_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
  v_req public.post_registration_change_requests;
  v_member_rec RECORD;
BEGIN
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'registered' THEN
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

CREATE OR REPLACE FUNCTION public.admin_review_change_request(
  p_request_id UUID,
  p_decision TEXT,
  p_admin_notes TEXT DEFAULT NULL
)
RETURNS public.post_registration_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.post_registration_change_requests;
  v_team public.teams;
  v_new_name TEXT;
  v_new_ps INTEGER;
  v_member_rec RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision.';
  END IF;

  SELECT * INTO v_req FROM public.post_registration_change_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Pending change request not found.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = v_req.team_id;

  IF p_decision = 'approved' THEN
    IF v_req.request_type = 'team_name' THEN
      v_new_name := trim(v_req.payload->>'new_team_name');
      UPDATE public.teams SET team_name = v_new_name WHERE id = v_req.team_id;
    ELSIF v_req.request_type = 'problem_statement' THEN
      v_new_ps := (v_req.payload->>'new_ps_id')::integer;
      UPDATE public.teams SET selected_ps_id = v_new_ps WHERE id = v_req.team_id;
    ELSIF v_req.request_type = 'cancellation' THEN
      UPDATE public.teams SET status = 'cancelled' WHERE id = v_req.team_id;
      DELETE FROM public.team_members WHERE team_id = v_req.team_id;
    END IF;
  END IF;

  UPDATE public.post_registration_change_requests
    SET status = p_decision,
        admin_notes = p_admin_notes,
        reviewed_by = v_uid,
        reviewed_at = now()
    WHERE id = p_request_id
    RETURNING * INTO v_req;

  FOR v_member_rec IN
    SELECT student_id FROM public.team_members WHERE team_id = v_req.team_id
  LOOP
    PERFORM public.create_notification(
      v_member_rec.student_id,
      'change_request_reviewed',
      format('Change Request %s', initcap(p_decision)),
      format('Your %s request for team "%s" was %s.%s',
        replace(v_req.request_type, '_', ' '),
        COALESCE(v_team.team_name, 'your team'),
        p_decision,
        CASE WHEN NULLIF(trim(COALESCE(p_admin_notes, '')), '') IS NOT NULL THEN ' Note: ' || trim(p_admin_notes) ELSE '' END
      ),
      jsonb_build_object('request_id', v_req.id, 'team_id', v_req.team_id, 'decision', p_decision),
      '/dashboard'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'admin', 'change_request_' || p_decision, 'change_request', p_request_id::text, jsonb_build_object('team_id', v_req.team_id));

  RETURN v_req;
END;
$$;
