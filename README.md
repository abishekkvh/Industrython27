# MEPCO INDUSTRYTHON 2027 — Full-Stack Hackathon Registration & Management Platform

Production-ready React + TypeScript + Vite + Supabase application for **MEPCO INDUSTRYTHON 2027** at Mepco Schlenk Engineering College (Autonomous), Sivakasi.

Preserves 100% of the static landing page's visual identity (sky-blue atmospheric hero, `Instrument Serif` + `Plus Jakarta Sans` typography, `Build. Win. Go Beyond.` rewards constellation, Event Overview bento cards, wavy serpentine Flight Plan, light asymmetric cutout 22 Problem Statement cards, `Your Road to 100` segmented radial evaluation scorecard, and `Your Presentation Starter Kit`) while adding full-stack student authentication, team formation, problem statement selection, final registration, and an admin portal.

---

## Architecture Overview

- **Frontend**: React 19, TypeScript (strict mode), Vite, React Router v7, React Hook Form + Zod, custom CSS (`src/styles/landing.css` + `src/styles/platform.css`).
- **Backend & Database**: Supabase (PostgreSQL, Passwordless Email OTP Auth, Row Level Security, `SECURITY DEFINER` transactional RPCs, Storage, Edge Functions).
- **Security Model**:
  - Public landing page works standalone without credentials.
  - Passwordless 6-digit email OTP authentication restricted strictly to `@mepcoeng.ac.in` on both client (`src/lib/validation.ts`) and database (`enforce_mepco_email_domain` trigger on `auth.users`).
  - Deny-by-default RLS on all 14 tables (`supabase/migrations/002_rls_and_rpcs.sql`).
  - Atomic, race-condition-safe team creation, capacity enforcement (4–6 confirmed members), 1-team-per-student enforcement, and final registration locking inside `SECURITY DEFINER` PostgreSQL RPCs.
  - No `service_role` key is ever bundled or referenced in frontend code.

---

## Eligibility & Roll-Number Verification Notice

- Only verified `@mepcoeng.ac.in` students in **2nd Year** (`25...` roll prefix) or **3rd Year** (`24...` roll prefix) can complete their academic profile and join/create teams.
- **Important**: Without an imported institutional roster in `student_eligibility_roster`, client and server roll-number format validation (`^(24|25)[A-Z0-9]{1,6}$`) validates syntax and year prefix only—it does not independently prove that an authenticated `@mepcoeng.ac.in` user owns the entered roll number. To enforce strict email-to-roll-number ownership matching, import your official college student roster via the Admin Portal (`Resources & Roster` tab) or SQL.

---

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase project values:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

*(Optional)* If you host the Starter Kit files externally before configuring via Admin Portal:
```env
VITE_GUIDELINES_PDF_URL=
VITE_TEMPLATE_PPTX_URL=
```

### 3. Run Locally

```bash
npm run dev
```

---

## Supabase Backend Setup

### 1. Run SQL Migrations & Seed

In your Supabase Dashboard **SQL Editor** (or via Supabase CLI `supabase db push`), execute in order:

1. `supabase/migrations/001_initial_schema.sql` — Creates all 14 tables, `team_code_seq` (`IND27-0001`), partial unique indexes, and the `enforce_mepco_email_domain` trigger on `auth.users`.
2. `supabase/migrations/002_rls_and_rpcs.sql` — Enables deny-by-default RLS on all tables and installs all 17 `SECURITY DEFINER` transactional RPCs with explicit `REVOKE`/`GRANT` permissions.
3. `supabase/seed.sql` — Seeds departments, sections, singleton `event_settings` (`registration_enabled = false`), `official_resources` (`public_url = NULL`), and all 22 `problem_statements`.

### 2. Configure 6-Digit Email OTP & SMTP

1. In Supabase Dashboard → **Authentication → Providers → Email**:
   - Enable **Email** provider.
   - Disable **Confirm email** password signups if you want OTP-only login.
2. In **Authentication → Email Templates → Magic Link / OTP**:
   - Include `{{ .Token }}` in the email body so students receive a **6-digit numeric OTP** code instead of (or alongside) a magic link.
3. Configure custom SMTP (e.g., institutional relay, Resend, or Postmark) under **Project Settings → Authentication → SMTP Settings** so `@mepcoeng.ac.in` emails are delivered reliably without hitting Supabase's built-in rate limits.

### 3. Create Initial Admin User

Sign in once via `/login` with your coordinator `@mepcoeng.ac.in` email, then run in the Supabase SQL Editor:

```sql
INSERT INTO public.admin_roles (user_id, role, granted_by)
SELECT id, 'super_admin', id
FROM auth.users
WHERE lower(email) = 'coordinator@mepcoeng.ac.in'
ON CONFLICT (user_id) DO NOTHING;
```

### 4. Open Registration Window & Upload Starter Kit

Log in to `/admin`:
- **Window & PS** tab: Enable registration and set `registration_opens_at` / `registration_closes_at` in `Asia/Kolkata` (`+05:30` ISO timestamps).
- **Resources & Roster** tab: Paste public URLs for the Submission Guidelines PDF and Editable Presentation Template PPTX (e.g., from Supabase Storage public bucket) and optionally import the CSV student eligibility roster.

### 5. Deploy Confirmation Edge Function (Optional)

```bash
supabase functions deploy send-registration-confirmation
```

---

## Verification Scripts

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint check
npm test            # Vitest unit & component tests
npm run build       # Production Vite build
```

---

## Static Checkpoint

The original 3-file static landing page (`index.html`, `styles.css`, `app.js`) is preserved in Git under tag `static-checkpoint`.
