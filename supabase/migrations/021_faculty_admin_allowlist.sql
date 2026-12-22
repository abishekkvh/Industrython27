-- ============================================================================
-- Pre-approved Faculty / Coordinator Admin Allowlist & Management RPCs
-- 1. Stores pre-approved @mepcoeng.ac.in faculty/coordinators (even before 1st login)
-- 2. Auto-grants admin access inside get_my_workspace_bootstrap() on first sign-in
-- 3. Lets existing admins add/view/revoke faculty coordinators without student roll/year
-- ============================================================================

DO $$ BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified application object owner (postgres).';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS industrython_private.admin_allowlist (
  email TEXT PRIMARY KEY CHECK (email ~* '^[a-z0-9._+-]+@mepcoeng\.ac\.in$'),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 80),
  designation TEXT,
  qualification TEXT,
  experience TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('super_admin', 'organizer')),
  added_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE industrython_private.admin_allowlist FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE industrython_private.admin_allowlist TO service_role;

-- Seed Dr. G. Priyanka as pre-approved faculty coordinator
INSERT INTO industrython_private.admin_allowlist (
  email,
  full_name,
  qualification,
  designation,
  experience,
  phone,
  role
) VALUES (
  'priyanka@mepcoeng.ac.in',
  'Dr. G. Priyanka',
  'BE, ME, PhD',
  'AP(Sl.G.)',
  '13.47 Years',
  '04562-235352',
  'organizer'
)
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  qualification = EXCLUDED.qualification,
  designation = EXCLUDED.designation,
  experience = EXCLUDED.experience,
  phone = EXCLUDED.phone;

-- If Dr. G. Priyanka already signed in before this migration, promote her immediately
DO $$
DECLARE
  v_existing_uid UUID;
BEGIN
  SELECT u.id INTO v_existing_uid
  FROM auth.users u
  WHERE lower(trim(u.email)) = 'priyanka@mepcoeng.ac.in'
    AND u.email_confirmed_at IS NOT NULL
  LIMIT 1;

  IF v_existing_uid IS NOT NULL THEN
    INSERT INTO public.admin_users (user_id, role)
    VALUES (v_existing_uid, 'organizer')
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE industrython_private.admin_allowlist
    SET claimed_user_id = v_existing_uid,
        claimed_at = COALESCE(claimed_at, now())
    WHERE email = 'priyanka@mepcoeng.ac.in';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION industrython_private.claim_allowlisted_admin(
  p_uid UUID,
  p_email TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_allow RECORD;
  v_inserted BOOLEAN := false;
BEGIN
  IF p_uid IS NULL OR v_email = '' THEN
    RETURN false;
  END IF;

  SELECT * INTO v_allow
  FROM industrython_private.admin_allowlist a
  WHERE a.email = v_email;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.admin_users (user_id, role, assigned_by)
  VALUES (p_uid, v_allow.role, v_allow.added_by)
  ON CONFLICT (user_id) DO NOTHING;

  v_inserted := FOUND;

  UPDATE industrython_private.admin_allowlist
  SET claimed_user_id = p_uid,
      claimed_at = COALESCE(claimed_at, now())
  WHERE email = v_email
    AND (claimed_user_id IS DISTINCT FROM p_uid OR claimed_at IS NULL);

  IF v_inserted THEN
    INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
    VALUES (
      p_uid,
      'system',
      'coordinator_claimed',
      'admin_user',
      p_uid::text,
      jsonb_build_object(
        'email', v_email,
        'full_name', v_allow.full_name,
        'role', v_allow.role
      )
    );
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION industrython_private.claim_allowlisted_admin(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- Upgrade single-RPC bootstrap to auto-claim allowlisted faculty admins and return admin_profile metadata
CREATE OR REPLACE FUNCTION public.get_my_workspace_bootstrap()
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_settings JSONB;
  v_profile JSONB;
  v_is_admin BOOLEAN := false;
  v_admin_profile JSONB := NULL;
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

  SELECT lower(trim(u.email)) INTO v_email
  FROM auth.users u
  WHERE u.id = v_uid;

  PERFORM industrython_private.claim_allowlisted_admin(v_uid, v_email);

  SELECT to_jsonb(es.*) INTO v_settings
  FROM public.event_settings es
  WHERE es.id = 1;

  SELECT to_jsonb(sp.*) INTO v_profile
  FROM public.student_profiles sp
  WHERE sp.id = v_uid;

  SELECT EXISTS (
    SELECT 1 FROM public.admin_users au WHERE au.user_id = v_uid
  ) INTO v_is_admin;

  IF v_is_admin THEN
    SELECT jsonb_build_object(
      'full_name', COALESCE(al.full_name, sp.full_name, 'Coordinator'),
      'designation', al.designation,
      'qualification', al.qualification,
      'experience', al.experience,
      'phone', al.phone,
      'role', au.role
    ) INTO v_admin_profile
    FROM public.admin_users au
    LEFT JOIN industrython_private.admin_allowlist al ON al.email = v_email
    LEFT JOIN public.student_profiles sp ON sp.id = au.user_id
    WHERE au.user_id = v_uid;
  END IF;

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
    'admin_profile', v_admin_profile,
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

-- Admin RPC: List active admins & pre-approved faculty waiting for first sign-in
CREATE OR REPLACE FUNCTION public.admin_list_coordinators()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_rows JSONB := '[]'::jsonb;
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Admin access required.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY row_data.is_active DESC, row_data.full_name ASC, row_data.email ASC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      COALESCE(lower(trim(u.email)), al.email) AS email,
      COALESCE(al.full_name, sp.full_name, split_part(COALESCE(u.email, al.email), '@', 1)) AS full_name,
      al.designation,
      al.qualification,
      al.experience,
      al.phone,
      COALESCE(au.role, al.role, 'organizer') AS role,
      (au.user_id IS NOT NULL) AS is_active,
      au.user_id,
      sp.roll_number AS student_roll_number,
      COALESCE(au.created_at, al.created_at) AS created_at
    FROM public.admin_users au
    JOIN auth.users u ON u.id = au.user_id
    LEFT JOIN public.student_profiles sp ON sp.id = au.user_id
    FULL OUTER JOIN industrython_private.admin_allowlist al ON al.email = lower(trim(u.email))
    WHERE au.user_id IS NOT NULL OR al.email IS NOT NULL
  ) row_data;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_coordinators() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_coordinators() TO authenticated;

-- Admin RPC: Add or update a faculty/coordinator admin (active immediately if signed in, or pre-approved)
CREATE OR REPLACE FUNCTION public.admin_grant_coordinator(
  p_email TEXT,
  p_full_name TEXT,
  p_designation TEXT DEFAULT NULL,
  p_qualification TEXT DEFAULT NULL,
  p_experience TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_role TEXT DEFAULT 'organizer'
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_name TEXT := trim(COALESCE(p_full_name, ''));
  v_role TEXT := COALESCE(NULLIF(trim(p_role), ''), 'organizer');
  v_existing_uid UUID;
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Admin access required.';
  END IF;

  IF v_email !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION 'Only official @mepcoeng.ac.in email addresses can be added as coordinators.';
  END IF;

  IF char_length(v_name) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Coordinator name must be 2 to 80 characters.';
  END IF;

  IF v_role NOT IN ('organizer', 'super_admin') THEN
    RAISE EXCEPTION 'Role must be organizer or super_admin.';
  END IF;

  INSERT INTO industrython_private.admin_allowlist (
    email,
    full_name,
    designation,
    qualification,
    experience,
    phone,
    role,
    added_by
  ) VALUES (
    v_email,
    v_name,
    NULLIF(trim(COALESCE(p_designation, '')), ''),
    NULLIF(trim(COALESCE(p_qualification, '')), ''),
    NULLIF(trim(COALESCE(p_experience, '')), ''),
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    v_role,
    v_uid
  )
  ON CONFLICT (email) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    designation = EXCLUDED.designation,
    qualification = EXCLUDED.qualification,
    experience = EXCLUDED.experience,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role;

  SELECT u.id INTO v_existing_uid
  FROM auth.users u
  WHERE lower(trim(u.email)) = v_email
    AND u.email_confirmed_at IS NOT NULL
  LIMIT 1;

  IF v_existing_uid IS NOT NULL THEN
    INSERT INTO public.admin_users (user_id, role, assigned_by)
    VALUES (v_existing_uid, v_role, v_uid)
    ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

    UPDATE industrython_private.admin_allowlist
    SET claimed_user_id = v_existing_uid,
        claimed_at = COALESCE(claimed_at, now())
    WHERE email = v_email;
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'admin',
    'coordinator_granted',
    'admin_allowlist',
    v_email,
    jsonb_build_object(
      'email', v_email,
      'full_name', v_name,
      'designation', NULLIF(trim(COALESCE(p_designation, '')), ''),
      'role', v_role,
      'activated_immediately', (v_existing_uid IS NOT NULL)
    )
  );

  RETURN jsonb_build_object(
    'email', v_email,
    'full_name', v_name,
    'status', CASE WHEN v_existing_uid IS NOT NULL THEN 'active' ELSE 'pending_login' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_grant_coordinator(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grant_coordinator(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Admin RPC: Revoke a coordinator's admin access (protects self & last remaining admin)
CREATE OR REPLACE FUNCTION public.admin_revoke_coordinator(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_caller_email TEXT;
  v_target_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_target_uid UUID;
  v_remaining_admins INTEGER;
BEGIN
  PERFORM industrython_private.require_actor(false);
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Admin access required.';
  END IF;

  IF v_target_email = '' THEN
    RAISE EXCEPTION 'Target coordinator email is required.';
  END IF;

  SELECT lower(trim(u.email)) INTO v_caller_email FROM auth.users u WHERE u.id = v_uid;
  IF v_caller_email = v_target_email THEN
    RAISE EXCEPTION 'You cannot revoke your own admin access.';
  END IF;

  SELECT u.id INTO v_target_uid
  FROM auth.users u
  WHERE lower(trim(u.email)) = v_target_email
  LIMIT 1;

  IF v_target_uid IS NOT NULL THEN
    SELECT count(*) INTO v_remaining_admins
    FROM public.admin_users au
    WHERE au.user_id <> v_target_uid;

    IF v_remaining_admins < 1 THEN
      RAISE EXCEPTION 'At least one active admin must remain.';
    END IF;

    DELETE FROM public.admin_users WHERE user_id = v_target_uid;
  END IF;

  DELETE FROM industrython_private.admin_allowlist WHERE email = v_target_email;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'admin',
    'coordinator_revoked',
    'admin_allowlist',
    v_target_email,
    jsonb_build_object('email', v_target_email)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_coordinator(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_coordinator(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
