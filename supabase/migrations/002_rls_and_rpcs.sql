-- ============================================================================
-- MEPCO INDUSTRYTHON 2027 - Row Level Security & Transactional RPCs
-- ============================================================================

-- Enable RLS on all tables (Deny-by-Default)
ALTER TABLE public.academic_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_eligibility_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problem_statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_declarations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_registration_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper Functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_registration_open()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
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

-- Public Read Policies (Non-sensitive reference tables)
CREATE POLICY "Public read active departments"
  ON public.academic_departments FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read active sections"
  ON public.academic_sections FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read problem statements"
  ON public.problem_statements FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read event settings"
  ON public.event_settings FOR SELECT
  USING (true);

CREATE POLICY "Public read active resources"
  ON public.official_resources FOR SELECT
  USING (is_active = true OR public.is_admin());

-- Admin-only Read/Write Policies
CREATE POLICY "Admins manage roster"
  ON public.student_eligibility_roster FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins read admin_users"
  ON public.admin_users FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins read audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_admin());

-- Student Profile Policies (Own profile or admin; no public directory)
CREATE POLICY "Students read own or teammate profile"
  ON public.student_profiles FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.team_members tm_self
      JOIN public.team_members tm_other ON tm_self.team_id = tm_other.team_id
      WHERE tm_self.student_id = auth.uid()
        AND tm_other.student_id = student_profiles.id
    )
  );

-- Teams & Memberships Read Policies (Mutations go strictly through RPCs)
CREATE POLICY "Students read own team"
  ON public.teams FOR SELECT
  USING (
    public.is_admin()
    OR leader_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = teams.id AND tm.student_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.team_invitations ti
      WHERE ti.team_id = teams.id AND ti.invited_student_id = auth.uid() AND ti.status = 'pending'
    )
  );

CREATE POLICY "Students read own team members"
  ON public.team_members FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = team_members.team_id AND tm.student_id = auth.uid()
    )
  );

CREATE POLICY "Students read relevant invitations"
  ON public.team_invitations FOR SELECT
  USING (
    public.is_admin()
    OR invited_student_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_invitations.team_id AND t.leader_id = auth.uid()
    )
  );

CREATE POLICY "Students read own team declarations"
  ON public.registration_declarations FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = registration_declarations.team_id AND tm.student_id = auth.uid()
    )
  );

CREATE POLICY "Students read own team change requests"
  ON public.post_registration_change_requests FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = post_registration_change_requests.team_id AND tm.student_id = auth.uid()
    )
  );

-- ============================================================================
-- Transactional RPCs
-- ============================================================================

-- 1. Complete Student Profile (First-time setup; binds email from auth.jwt)
CREATE OR REPLACE FUNCTION public.complete_student_profile(
  p_full_name TEXT,
  p_roll_number TEXT,
  p_department_code TEXT,
  p_section_code TEXT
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

  SELECT EXISTS (
    SELECT 1 FROM public.student_eligibility_roster r
    WHERE r.email = v_email AND r.roll_number = v_roll
  ) INTO v_roster_match;

  INSERT INTO public.student_profiles (
    id, email, full_name, roll_number, department_code, section_code, year_of_study, roster_verified
  ) VALUES (
    v_uid, v_email, trim(p_full_name), v_roll, p_department_code, p_section_code, v_year, v_roster_match
  )
  RETURNING * INTO v_profile;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'profile_completed', 'student_profile', v_uid::text, jsonb_build_object('roll_number', v_roll, 'roster_verified', v_roster_match));

  RETURN v_profile;
END;
$$;

-- 2. Create Draft Team (Atomic team + leader membership)
CREATE OR REPLACE FUNCTION public.create_team(p_team_name TEXT)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.student_profiles;
  v_clean_name TEXT := trim(p_team_name);
  v_team public.teams;
BEGIN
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

  IF char_length(v_clean_name) < 3 OR char_length(v_clean_name) > 50 THEN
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

-- 3. Exact Roll Number Lookup (No public directory exposure)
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
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_roll TEXT := upper(regexp_replace(trim(p_roll_number), '\s+', '', 'g'));
BEGIN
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

-- 4. Send Team Invitation
CREATE OR REPLACE FUNCTION public.send_team_invitation(p_team_id UUID, p_roll_number TEXT)
RETURNS public.team_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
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

  SELECT count(*) INTO v_member_count FROM public.team_members WHERE team_id = p_team_id;
  IF v_member_count >= 6 THEN
    RAISE EXCEPTION 'Your team has already reached the maximum of 6 confirmed members.';
  END IF;

  SELECT * INTO v_target FROM public.student_profiles WHERE roll_number = v_roll;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No registered student found with roll number %.', v_roll;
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'invitation_sent', 'team_invitation', v_invite.id::text, jsonb_build_object('team_id', p_team_id, 'target_roll', v_target.roll_number));

  RETURN v_invite;
END;
$$;

-- 5. Respond to Team Invitation (Atomic, Concurrency-Safe)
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

  IF NOT p_accept THEN
    UPDATE public.team_invitations
      SET status = 'rejected', responded_at = now()
      WHERE id = p_invitation_id
      RETURNING * INTO v_inv;
    RETURN v_inv;
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_profile FROM public.student_profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Complete an eligible student profile before joining a team.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE student_id = v_uid) THEN
    RAISE EXCEPTION 'You already belong to an active team.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = v_inv.team_id FOR UPDATE;
  IF NOT FOUND OR v_team.status <> 'draft' THEN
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'invitation_accepted', 'team', v_team.id::text, jsonb_build_object('invitation_id', p_invitation_id));

  RETURN v_inv;
END;
$$;

-- 6. Cancel Pending Invitation (Leader only)
CREATE OR REPLACE FUNCTION public.cancel_team_invitation(p_invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  UPDATE public.team_invitations ti
    SET status = 'cancelled', responded_at = now()
    FROM public.teams t
    WHERE ti.id = p_invitation_id
      AND ti.team_id = t.id
      AND t.leader_id = v_uid
      AND t.status = 'draft'
      AND ti.status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unable to cancel invitation.';
  END IF;
END;
$$;

-- 7. Remove Confirmed Member (Leader only, before final registration)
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'member_removed', 'team', p_team_id::text, jsonb_build_object('removed_student_id', p_member_student_id));
END;
$$;

-- 8. Leave Draft Team (Member only)
CREATE OR REPLACE FUNCTION public.leave_team(p_team_id UUID)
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
END;
$$;

-- 9. Transfer Leadership (Leader only, draft team)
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
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can transfer leadership.';
  END IF;

  IF p_new_leader_id = v_uid THEN
    RAISE EXCEPTION 'You are already the team leader.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.team_members WHERE team_id = p_team_id AND student_id = p_new_leader_id) THEN
    RAISE EXCEPTION 'Selected student must be a confirmed team member.';
  END IF;

  UPDATE public.team_members SET role = 'member' WHERE team_id = p_team_id AND student_id = v_uid;
  UPDATE public.team_members SET role = 'leader' WHERE team_id = p_team_id AND student_id = p_new_leader_id;
  UPDATE public.teams SET leader_id = p_new_leader_id WHERE id = p_team_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'leadership_transferred', 'team', p_team_id::text, jsonb_build_object('new_leader_id', p_new_leader_id));
END;
$$;

-- 10. Select Problem Statement (Leader only, draft team)
CREATE OR REPLACE FUNCTION public.select_team_problem_statement(p_team_id UUID, p_ps_id INTEGER)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team public.teams;
BEGIN
  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'draft' THEN
    RAISE EXCEPTION 'Only the leader of a draft team can change the Problem Statement.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.problem_statements WHERE id = p_ps_id AND is_active = true) THEN
    RAISE EXCEPTION 'Selected Problem Statement is unavailable.';
  END IF;

  UPDATE public.teams SET selected_ps_id = p_ps_id WHERE id = p_team_id RETURNING * INTO v_team;
  RETURN v_team;
END;
$$;

-- 11. Submit Final Registration (Atomic, Idempotent, Strictly Validated)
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
  v_leader_count INTEGER;
  v_pending_count INTEGER;
  v_ineligible_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND OR v_team.leader_id <> v_uid THEN
    RAISE EXCEPTION 'Only the authorized team leader can submit final registration.';
  END IF;

  IF v_team.status = 'registered' THEN
    RETURN v_team; -- Idempotent return if already registered
  END IF;

  IF v_team.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft teams can be registered.';
  END IF;

  IF NOT public.is_registration_open() THEN
    RAISE EXCEPTION 'Registration window is closed.';
  END IF;

  IF v_team.selected_ps_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.problem_statements WHERE id = v_team.selected_ps_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Select a valid Problem Statement before registering.';
  END IF;

  IF p_cancel_pending_invites THEN
    UPDATE public.team_invitations
      SET status = 'cancelled', responded_at = now()
      WHERE team_id = p_team_id AND status = 'pending';
  END IF;

  SELECT count(*) INTO v_pending_count FROM public.team_invitations WHERE team_id = p_team_id AND status = 'pending';
  IF v_pending_count > 0 THEN
    RAISE EXCEPTION 'Resolve or cancel all pending invitations before final registration.';
  END IF;

  SELECT count(*), count(*) FILTER (WHERE role = 'leader')
    INTO v_member_count, v_leader_count
    FROM public.team_members
    WHERE team_id = p_team_id;

  IF v_leader_count <> 1 THEN
    RAISE EXCEPTION 'Team must have exactly one leader.';
  END IF;

  IF v_member_count < 4 OR v_member_count > 6 THEN
    RAISE EXCEPTION 'Team must contain 4 to 6 confirmed members (currently %).', v_member_count;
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'team_registered', 'team', p_team_id::text, jsonb_build_object('team_code', v_team.team_code, 'member_count', v_member_count));

  RETURN v_team;
END;
$$;

-- 12. Submit Post-Registration Change Request (Leader only)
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
BEGIN
  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id;
  IF NOT FOUND OR v_team.leader_id <> v_uid OR v_team.status <> 'registered' THEN
    RAISE EXCEPTION 'Only the leader of a registered team can submit a change request.';
  END IF;

  INSERT INTO public.post_registration_change_requests (team_id, requested_by, request_type, payload, reason)
  VALUES (p_team_id, v_uid, p_request_type, COALESCE(p_payload, '{}'::jsonb), trim(p_reason))
  RETURNING * INTO v_req;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'student', 'change_request_submitted', 'change_request', v_req.id::text, jsonb_build_object('team_id', p_team_id, 'type', p_request_type));

  RETURN v_req;
END;
$$;

-- 13. Admin RPCs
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
  v_new_name TEXT;
  v_new_ps INTEGER;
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'admin', 'change_request_' || p_decision, 'change_request', p_request_id::text, jsonb_build_object('team_id', v_req.team_id));

  RETURN v_req;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_event_settings(
  p_registration_enabled BOOLEAN,
  p_opens_at TIMESTAMPTZ,
  p_closes_at TIMESTAMPTZ
)
RETURNS public.event_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.event_settings;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.event_settings
    SET registration_enabled = p_registration_enabled,
        registration_opens_at = p_opens_at,
        registration_closes_at = p_closes_at
    WHERE id = 1
    RETURNING * INTO v_row;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_uid, 'admin', 'event_settings_updated', 'event_settings', '1', jsonb_build_object('enabled', p_registration_enabled, 'opens_at', p_opens_at, 'closes_at', p_closes_at));

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_problem_statement(p_ps_id INTEGER, p_is_active BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.problem_statements SET is_active = p_is_active WHERE id = p_ps_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_student_suspended(p_student_id UUID, p_is_suspended BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.student_profiles SET is_suspended = p_is_suspended WHERE id = p_student_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'admin', CASE WHEN p_is_suspended THEN 'student_suspended' ELSE 'student_unsuspended' END, 'student_profile', p_student_id::text, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_resource(
  p_resource_key TEXT,
  p_public_url TEXT,
  p_storage_path TEXT,
  p_filename TEXT
)
RETURNS public.official_resources
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_row public.official_resources;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.official_resources
    SET public_url = NULLIF(trim(p_public_url), ''),
        storage_path = NULLIF(trim(p_storage_path), ''),
        filename = COALESCE(NULLIF(trim(p_filename), ''), filename)
    WHERE resource_key = p_resource_key
    RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Restrict direct execute on privileged RPCs to authenticated role
REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.create_team(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_team(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.lookup_student_by_roll(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_student_by_roll(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.send_team_invitation(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_team_invitation(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.respond_team_invitation(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_team_invitation(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_team_invitation(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_team_invitation(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.remove_team_member(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_team_member(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.leave_team(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leave_team(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.transfer_team_leadership(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_team_leadership(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.select_team_problem_statement(UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.select_team_problem_statement(UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_final_registration(UUID, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_final_registration(UUID, TEXT, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_change_request(UUID, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_change_request(UUID, TEXT, JSONB, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_change_request(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_event_settings(BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_event_settings(BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_toggle_problem_statement(INTEGER, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_toggle_problem_statement(INTEGER, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_set_student_suspended(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_student_suspended(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_resource(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_resource(TEXT, TEXT, TEXT, TEXT) TO authenticated;
