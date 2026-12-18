-- ============================================================================
-- Track total site visits on event_settings for Admin analytics
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

ALTER TABLE public.event_settings
  ADD COLUMN IF NOT EXISTS site_views BIGINT NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.record_site_view()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_views BIGINT;
BEGIN
  UPDATE public.event_settings
  SET site_views = site_views + 1
  WHERE id = 1
  RETURNING site_views INTO v_views;

  RETURN COALESCE(v_views, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.record_site_view() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_site_view() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
