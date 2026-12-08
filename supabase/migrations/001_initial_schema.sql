-- ============================================================================
-- MEPCO INDUSTRYTHON 2027 - Initial PostgreSQL Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Academic Departments & Sections (Configurable, distinct from 7 PS domains)
CREATE TABLE public.academic_departments (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.academic_sections (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Optional Official Student Eligibility Roster (Imported by Admins)
CREATE TABLE public.student_eligibility_roster (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  roll_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department_code TEXT REFERENCES public.academic_departments(code),
  section_code TEXT REFERENCES public.academic_sections(code),
  year_of_study SMALLINT NOT NULL CHECK (year_of_study IN (2, 3)),
  imported_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_roster_email_domain CHECK (email ~* '^[a-z0-9._+-]+@mepcoeng\.ac\.in$'),
  CONSTRAINT chk_roster_roll_format CHECK (roll_number ~ '^(24|25)[A-Z0-9]{1,6}$')
);

-- 3. Student Profiles (Linked 1:1 to auth.users)
CREATE TABLE public.student_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  roll_number TEXT NOT NULL UNIQUE,
  department_code TEXT NOT NULL REFERENCES public.academic_departments(code),
  section_code TEXT NOT NULL REFERENCES public.academic_sections(code),
  year_of_study SMALLINT NOT NULL CHECK (year_of_study IN (2, 3)),
  roster_verified BOOLEAN NOT NULL DEFAULT false,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_profile_email_domain CHECK (email ~* '^[a-z0-9._+-]+@mepcoeng\.ac\.in$'),
  CONSTRAINT chk_profile_roll_format CHECK (roll_number ~ '^(24|25)[A-Z0-9]{1,6}$'),
  CONSTRAINT chk_profile_roll_year_match CHECK (
    (left(roll_number, 2) = '24' AND year_of_study = 3) OR
    (left(roll_number, 2) = '25' AND year_of_study = 2)
  )
);

-- 4. Trusted Admin Users Table
CREATE TABLE public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('super_admin', 'organizer')),
  assigned_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Problem Statements (Seeded with all 22 official statements)
CREATE TABLE public.problem_statements (
  id INTEGER PRIMARY KEY,
  domain TEXT NOT NULL,
  title TEXT NOT NULL,
  context TEXT NOT NULL,
  challenge TEXT NOT NULL,
  demo TEXT NOT NULL,
  mix TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Teams & Sequence for IND27-0001 Team IDs
CREATE SEQUENCE public.team_code_seq START 1 INCREMENT 1;

CREATE TABLE public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_code TEXT NOT NULL UNIQUE DEFAULT ('IND27-' || lpad(nextval('public.team_code_seq')::text, 4, '0')),
  team_name TEXT NOT NULL,
  leader_id UUID NOT NULL REFERENCES public.student_profiles(id),
  selected_ps_id INTEGER REFERENCES public.problem_statements(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'registered', 'cancelled')),
  declaration_accepted_at TIMESTAMPTZ,
  registered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_team_name_len CHECK (char_length(trim(team_name)) BETWEEN 3 AND 50)
);

CREATE UNIQUE INDEX uq_active_team_name_ci
  ON public.teams (lower(trim(team_name)))
  WHERE status <> 'cancelled';

-- 7. Team Memberships (Enforces 1 active team per student & 1 leader per team)
CREATE TABLE public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL UNIQUE REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('leader', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_one_leader_per_team
  ON public.team_members (team_id)
  WHERE role = 'leader';

CREATE INDEX idx_team_members_team_id ON public.team_members (team_id);

-- 8. Team Invitations (Roll-number based)
CREATE TABLE public.team_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES public.student_profiles(id),
  invited_student_id UUID NOT NULL REFERENCES public.student_profiles(id),
  invited_roll_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_pending_invite_per_team_student
  ON public.team_invitations (team_id, invited_student_id)
  WHERE status = 'pending';

CREATE INDEX idx_invitations_student_status
  ON public.team_invitations (invited_student_id, status);

-- 9. Registration Declarations
CREATE TABLE public.registration_declarations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL UNIQUE REFERENCES public.teams(id) ON DELETE CASCADE,
  accepted_by UUID NOT NULL REFERENCES public.student_profiles(id),
  declaration_text TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Post-Registration Change Requests
CREATE TABLE public.post_registration_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES public.student_profiles(id),
  request_type TEXT NOT NULL CHECK (
    request_type IN ('team_name', 'member_replacement', 'leadership_change', 'problem_statement', 'cancellation')
  ),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Centralized Event Settings (Singleton row id = 1)
CREATE TABLE public.event_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name TEXT NOT NULL DEFAULT 'MEPCO INDUSTRYTHON 2027',
  event_date DATE NOT NULL DEFAULT '2027-02-20',
  registration_enabled BOOLEAN NOT NULL DEFAULT false,
  registration_opens_at TIMESTAMPTZ,
  registration_closes_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Official Resources (PDF & PPTX)
CREATE TABLE public.official_resources (
  id TEXT PRIMARY KEY,
  resource_key TEXT NOT NULL UNIQUE CHECK (resource_key IN ('guidelines_pdf', 'template_pptx')),
  format_label TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  storage_path TEXT,
  public_url TEXT,
  filename TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Audit Logs
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('student', 'admin', 'system')),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

-- Updated-at Trigger Helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_student_profiles_updated
  BEFORE UPDATE ON public.student_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_teams_updated
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_event_settings_updated
  BEFORE UPDATE ON public.event_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_official_resources_updated
  BEFORE UPDATE ON public.official_resources
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Server-Side College Email Domain Guard on auth.users
CREATE OR REPLACE FUNCTION public.enforce_mepco_email_domain()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NULL OR lower(trim(NEW.email)) !~ '^[a-z0-9._+-]+@mepcoeng\.ac\.in$' THEN
    RAISE EXCEPTION 'Only official @mepcoeng.ac.in email addresses are permitted.';
  END IF;
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_mepco_email_domain ON auth.users;
CREATE TRIGGER trg_enforce_mepco_email_domain
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_mepco_email_domain();
