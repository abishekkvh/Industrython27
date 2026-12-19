-- ============================================================================
-- Update 1st Year MCA eligible roll number prefix from 25 to 26
-- Keeps B.E./B.Tech eligibility at 24 (3rd Year) and 25 (2nd Year)
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

ALTER TABLE public.student_eligibility_roster
  DROP CONSTRAINT IF EXISTS chk_roster_roll_format,
  ADD CONSTRAINT chk_roster_roll_format CHECK (
    (department_code = 'MCA' AND roll_number ~ '^26[A-Z0-9]{1,6}$') OR
    (COALESCE(department_code, '') <> 'MCA' AND roll_number ~ '^(24|25)[A-Z0-9]{1,6}$')
  );

ALTER TABLE public.student_profiles
  DROP CONSTRAINT IF EXISTS chk_profile_roll_format,
  ADD CONSTRAINT chk_profile_roll_format CHECK (
    (department_code = 'MCA' AND roll_number ~ '^26[A-Z0-9]{1,6}$') OR
    (department_code <> 'MCA' AND roll_number ~ '^(24|25)[A-Z0-9]{1,6}$')
  ),
  DROP CONSTRAINT IF EXISTS chk_profile_roll_year_match,
  ADD CONSTRAINT chk_profile_roll_year_match CHECK (
    (department_code = 'MCA' AND left(roll_number, 2) = '26' AND year_of_study = 1) OR
    (department_code <> 'MCA' AND (
      (left(roll_number, 2) = '24' AND year_of_study = 3) OR
      (left(roll_number, 2) = '25' AND year_of_study = 2)
    ))
  );

CREATE OR REPLACE FUNCTION industrython_private.is_eligible_profile(
  p_department_code TEXT,
  p_roll_number TEXT,
  p_year SMALLINT
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT (
    p_department_code = 'MCA'
    AND p_roll_number ~ '^26[A-Z0-9]{1,6}$'
    AND p_year = 1
  ) OR (
    p_department_code <> 'MCA'
    AND p_roll_number ~ '^(24|25)[A-Z0-9]{1,6}$'
    AND p_year = CASE left(p_roll_number, 2) WHEN '24' THEN 3 ELSE 2 END
  );
$$;

REVOKE ALL ON FUNCTION industrython_private.is_eligible_profile(TEXT, TEXT, SMALLINT) FROM PUBLIC, anon, authenticated;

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
SET search_path = pg_catalog, pg_temp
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
  PERFORM industrython_private.require_actor(false);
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

  IF p_department_code = 'MCA' THEN
    IF v_roll !~ '^26[A-Z0-9]{1,6}$' THEN
      RAISE EXCEPTION 'MCA eligibility is open to 1st Year (26...) students only.';
    END IF;
  ELSIF v_roll !~ '^(24|25)[A-Z0-9]{1,6}$' THEN
    RAISE EXCEPTION 'Roll number must start with 24 or 25 and be up to 8 alphanumeric characters.';
  END IF;

  v_year := CASE
    WHEN p_department_code = 'MCA' THEN 1
    WHEN left(v_roll, 2) = '24' THEN 3
    ELSE 2
  END;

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

REVOKE ALL ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_student_profile(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
