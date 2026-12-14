-- ============================================================================
-- Track external Google Form document submission status on teams
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS gform_submitted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gform_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS gform_submitted_by_email TEXT;

CREATE OR REPLACE FUNCTION public.admin_set_team_gform_status(
  p_team_id UUID,
  p_submitted BOOLEAN,
  p_submitted_by_email TEXT DEFAULT NULL
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := industrython_private.require_admin();
  v_team public.teams;
BEGIN
  IF p_team_id IS NULL OR p_submitted IS NULL THEN
    RAISE EXCEPTION 'Team ID and submission state are required.';
  END IF;

  UPDATE public.teams
  SET
    gform_submitted = p_submitted,
    gform_submitted_at = CASE WHEN p_submitted THEN COALESCE(gform_submitted_at, now()) ELSE NULL END,
    gform_submitted_by_email = CASE
      WHEN p_submitted THEN COALESCE(NULLIF(lower(trim(p_submitted_by_email)), ''), gform_submitted_by_email)
      ELSE NULL
    END,
    updated_at = now()
  WHERE id = p_team_id
  RETURNING * INTO v_team;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found.';
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'admin',
    CASE WHEN p_submitted THEN 'team_gform_marked_submitted' ELSE 'team_gform_marked_pending' END,
    'team',
    p_team_id::text,
    jsonb_build_object('team_code', v_team.team_code, 'gform_submitted', p_submitted)
  );

  RETURN v_team;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_team_gform_status(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_team_gform_status(UUID, BOOLEAN, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
