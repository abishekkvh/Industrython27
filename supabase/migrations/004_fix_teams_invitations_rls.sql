-- ============================================================================
-- Fix mutual RLS recursion between teams and team_invitations
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_team_leader(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teams
    WHERE id = p_team_id
      AND leader_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_pending_invite_for_team(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_invitations
    WHERE team_id = p_team_id
      AND invited_student_id = auth.uid()
      AND status = 'pending'
  );
$$;

DROP POLICY IF EXISTS "Students read own team" ON public.teams;
CREATE POLICY "Students read own team"
  ON public.teams FOR SELECT
  USING (
    public.is_admin()
    OR leader_id = auth.uid()
    OR public.is_team_member(id)
    OR public.has_pending_invite_for_team(id)
  );

DROP POLICY IF EXISTS "Students read relevant invitations" ON public.team_invitations;
CREATE POLICY "Students read relevant invitations"
  ON public.team_invitations FOR SELECT
  USING (
    public.is_admin()
    OR invited_student_id = auth.uid()
    OR public.is_team_leader(team_id)
  );

DROP POLICY IF EXISTS "Students read own team declarations" ON public.registration_declarations;
CREATE POLICY "Students read own team declarations"
  ON public.registration_declarations FOR SELECT
  USING (
    public.is_admin()
    OR public.is_team_member(team_id)
  );

DROP POLICY IF EXISTS "Students read own team change requests" ON public.post_registration_change_requests;
CREATE POLICY "Students read own team change requests"
  ON public.post_registration_change_requests FOR SELECT
  USING (
    public.is_admin()
    OR public.is_team_member(team_id)
  );
