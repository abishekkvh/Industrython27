-- ============================================================================
-- Performance Optimization:
-- 1. Single-RPC workspace bootstrap (replaces ~10 sequential/parallel round-trips)
-- 2. Missing composite & functional indexes for team, invitation, change request, and roster queries
-- 3. (SELECT auth.uid()) initPlan optimization across hot RLS policies and helpers
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

-- 1. Composite and functional indexes for fast lookups under concurrent load
CREATE INDEX IF NOT EXISTS idx_team_invitations_team_created
  ON public.team_invitations (team_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_change_requests_team_created
  ON public.post_registration_change_requests (team_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_teams_leader_status
  ON public.teams (leader_id, status);

CREATE INDEX IF NOT EXISTS idx_roster_lower_email
  ON public.student_eligibility_roster (lower(email));

-- 2. RLS helper initPlan optimization ((SELECT auth.uid()) evaluated once per statement)
CREATE OR REPLACE FUNCTION public.has_pending_invite_for_team(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_invitations
    WHERE team_id = p_team_id
      AND invited_student_id = (SELECT auth.uid())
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
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_team_leader(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.teams
    WHERE id = p_team_id
      AND leader_id = (SELECT auth.uid())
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
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_members
    WHERE team_id = p_team_id
      AND student_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_team_member(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_team_member(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.shares_team_with(p_other_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.team_members tm_self
    JOIN public.team_members tm_other ON tm_self.team_id = tm_other.team_id
    WHERE tm_self.student_id = (SELECT auth.uid())
      AND tm_other.student_id = p_other_student_id
  );
$$;

REVOKE ALL ON FUNCTION public.shares_team_with(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shares_team_with(UUID) TO authenticated;

-- 3. Single-round-trip authenticated workspace bootstrap RPC
CREATE OR REPLACE FUNCTION public.get_my_workspace_bootstrap()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_settings JSONB;
  v_profile JSONB;
  v_is_admin BOOLEAN := false;
  v_team_id UUID;
  v_team JSONB := NULL;
  v_members JSONB := '[]'::jsonb;
  v_team_invitations JSONB := '[]'::jsonb;
  v_incoming_invitations JSONB := '[]'::jsonb;
  v_change_requests JSONB := '[]'::jsonb;
  v_notifications JSONB := '[]'::jsonb;
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentication required.';
  END IF;

  SELECT to_jsonb(es.*) INTO v_settings
  FROM public.event_settings es
  WHERE es.id = 1;

  SELECT to_jsonb(sp.*) INTO v_profile
  FROM public.student_profiles sp
  WHERE sp.id = v_uid;

  SELECT EXISTS (
    SELECT 1 FROM public.admin_users au WHERE au.user_id = v_uid
  ) INTO v_is_admin;

  SELECT COALESCE(jsonb_agg(inv ORDER BY inv.created_at DESC), '[]'::jsonb)
  INTO v_incoming_invitations
  FROM (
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
    LEFT JOIN public.student_profiles sp ON sp.id = t.leader_id
    WHERE ti.invited_student_id = v_uid
    ORDER BY ti.created_at DESC
  ) inv;

  SELECT tm.team_id INTO v_team_id
  FROM public.team_members tm
  WHERE tm.student_id = v_uid
  LIMIT 1;

  IF v_team_id IS NOT NULL THEN
    SELECT to_jsonb(t.*) INTO v_team
    FROM public.teams t
    WHERE t.id = v_team_id;

    SELECT COALESCE(jsonb_agg(m ORDER BY m.role ASC, m.joined_at ASC), '[]'::jsonb)
    INTO v_members
    FROM (
      SELECT
        tm.id,
        tm.team_id,
        tm.student_id,
        tm.role,
        tm.joined_at,
        sp.full_name,
        sp.roll_number,
        sp.email,
        sp.department_code,
        sp.section_code,
        sp.year_of_study,
        sp.avatar_url,
        sp.is_suspended
      FROM public.team_members tm
      JOIN public.student_profiles sp ON sp.id = tm.student_id
      WHERE tm.team_id = v_team_id
      ORDER BY tm.role ASC, tm.joined_at ASC
    ) m;

    SELECT COALESCE(jsonb_agg(ti_row ORDER BY ti_row.created_at DESC), '[]'::jsonb)
    INTO v_team_invitations
    FROM (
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
      WHERE ti.team_id = v_team_id
      ORDER BY ti.created_at DESC
    ) ti_row;

    SELECT COALESCE(jsonb_agg(cr ORDER BY cr.created_at DESC), '[]'::jsonb)
    INTO v_change_requests
    FROM (
      SELECT cr_row.*
      FROM public.post_registration_change_requests cr_row
      WHERE cr_row.team_id = v_team_id
      ORDER BY cr_row.created_at DESC
    ) cr;
  END IF;

  SELECT COALESCE(jsonb_agg(n ORDER BY n.created_at DESC), '[]'::jsonb)
  INTO v_notifications
  FROM (
    SELECT n_row.*
    FROM public.notifications n_row
    WHERE n_row.recipient_id = v_uid
    ORDER BY n_row.created_at DESC
    LIMIT 50
  ) n;

  RETURN jsonb_build_object(
    'settings', v_settings,
    'profile', v_profile,
    'is_admin', v_is_admin,
    'team', v_team,
    'members', v_members,
    'team_invitations', v_team_invitations,
    'incoming_invitations', v_incoming_invitations,
    'change_requests', v_change_requests,
    'notifications', v_notifications
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_workspace_bootstrap() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_workspace_bootstrap() TO authenticated;

NOTIFY pgrst, 'reload schema';
