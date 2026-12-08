-- ============================================================================
-- Fix infinite recursion in team_members RLS policy
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_team_member(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members
    WHERE team_id = p_team_id
      AND student_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_team_with(p_other_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members tm_self
    JOIN public.team_members tm_other ON tm_self.team_id = tm_other.team_id
    WHERE tm_self.student_id = auth.uid()
      AND tm_other.student_id = p_other_student_id
  );
$$;

DROP POLICY IF EXISTS "Students read own team members" ON public.team_members;
CREATE POLICY "Students read own team members"
  ON public.team_members FOR SELECT
  USING (
    public.is_admin()
    OR student_id = auth.uid()
    OR public.is_team_member(team_id)
  );

DROP POLICY IF EXISTS "Students read own or teammate profile" ON public.student_profiles;
CREATE POLICY "Students read own or teammate profile"
  ON public.student_profiles FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR public.shares_team_with(student_profiles.id)
  );
