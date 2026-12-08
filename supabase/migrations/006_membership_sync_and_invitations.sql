-- ============================================================================
-- MEPCO INDUSTRYTHON 2027 - Membership Sync, Invitation Details & Realtime
-- ============================================================================

-- 1. Enable Realtime on teams, team_members, and team_invitations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'teams'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'team_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.team_members;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'team_invitations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.team_invitations;
  END IF;
END;
$$;

-- 2. Update leave_team to log audit trail and notify team leader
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

-- 3. Secure RPC for Team Members/Leaders to View Outgoing Invitations with Safe Profile Summary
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
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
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

GRANT EXECUTE ON FUNCTION public.get_team_invitations_with_details(UUID) TO authenticated;

-- 4. Secure RPC for Invited Student to View Incoming Pending Invitations with Leader Name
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
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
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

GRANT EXECUTE ON FUNCTION public.get_my_incoming_invitations() TO authenticated;
