# MEPCO INDUSTRYTHON 2027

Existing React + TypeScript + Vite application for Mepco Schlenk Engineering College. Production: https://industrython27.vercel.app. Repository: https://github.com/abishekkvh/Industrython27.

## Architecture

- React 19, strict TypeScript, React Router 7, React Hook Form, Zod, and custom CSS.
- Supabase PostgreSQL, Google OAuth, RLS, transactional `SECURITY DEFINER` RPCs, and Realtime. No custom application server or email delivery dependency.
- `src/App.tsx`: lazy-loaded routes. `/dashboard` is an overview; `/team` owns creation, invitations, crew management, challenge selection, final registration, and subsequent change requests. `/register` redirects to `/team`. `/registration-success` remains a compatible confirmation view.
- `src/context/AuthContext.tsx`: session and workspace hydration, notification/team subscriptions, visible-tab polling and focus recovery. Failed reads produce a retry state rather than a false empty team/profile.
- `src/services/api.ts`: database reads and RPC calls; errors propagate to callers. Public static data is used only when Supabase is unconfigured, not when a configured query fails or returns an empty collection.
- `src/components/portal/`: Mission Journey, challenge/invitation dialogs, team settings, registration review, and change requests.
- `src/styles/landing.css` and `platform.css`: Instrument Serif, Plus Jakarta Sans, sky-blue surfaces, gold actions, domain colors, and Mission Control styling.
- `src/data/problems.ts`: 22 problem statements and offline public content; live active flags remain authoritative.

## Rules and security

Google OAuth uses official `@mepcoeng.ac.in` accounts. The Google `hd` parameter is a hint; client domain checks, the database domain trigger, and RPC checks enforce the restriction. Email signup is disabled. No email OTP, SMTP, mobile number, or idea submission is used.

Eligible students are second year (`25...`) or third year (`24...`); roll numbers are at most eight characters. Profiles and roll numbers are unique. An optional institutional roster detects email/roll conflicts; students absent from the roster may onboard as unverified. Roll syntax alone does not prove ownership.

Draft teams can start with a leader alone. Students have at most one active membership. Final registration requires 4–6 eligible confirmed members including exactly one leader, an active challenge, an open registration window, and the declaration. Mixed-year/interdisciplinary teams are allowed; problem statements have no team quota. Confirmation is automatic.

Draft operations are subject to the registration window. The leader can rename, invite/remove members, cancel invitations, select a challenge, transfer leadership, and disband. Regular members may leave. Disbanding uses the existing `cancelled` status, releases memberships, cancels pending invitations, notifies affected users, and preserves team/audit history. Historical accepted invitations are not current membership records.

Registered teams are locked. The leader can request changes; an admin approval applies the requested mutation in the same transaction as approval. Invalid, stale, ambiguous, or unsupported changes fail and remain pending. Legacy requests containing only `requested_details` must be rejected and resubmitted with structured fields; they cannot be silently approved.

RLS remains enabled on all 15 application tables. RPCs enforce authorization independently of route guards, use explicit search paths, and serialize team mutations with row locks. Do not place a service-role key, database password, OAuth secret, or access token in frontend variables or Git.

## Local development

```sh
npm ci
cp .env.example .env  # only if no local .env already exists
npm run dev
```

Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or the compatible `VITE_SUPABASE_ANON_KEY`) with public client values. Optional `VITE_GUIDELINES_PDF_URL` and `VITE_TEMPLATE_PPTX_URL` provide offline resource URLs. Never overwrite an existing environment file blindly. Vite defaults to port 5173.

`.env*`, `.vercel/`, and `supabase/.temp/` contain local configuration and must remain private; `.env.example` is the tracked public template.

## Database migrations

Migration files are ordered and immutable once applied:

| Migration | Purpose |
| --- | --- |
| 001 | Initial 14-table schema, constraints, team codes, email-domain trigger |
| 002 | RLS, profile/team/registration/admin RPCs |
| 003 | Nonrecursive membership/profile RLS helpers |
| 004 | Nonrecursive team/invitation RLS helpers |
| 005 | Google avatar support, roster conflict checks, notifications (15th table), notification RPCs |
| 006 | Membership Realtime publication and detailed invitation reads |
| 007 | Shared safe profile completion overloads, non-null roster verification, atomic admin change execution |
| 008 | Unified workspace operations: rename/disband, draft window enforcement, leadership notifications, lock ordering, final registration validation |

007 and 008 are pending local changes until explicitly approved and applied. They do not seed/reset data, rewrite student profiles, change registration windows, or modify Auth settings/RLS policies.

For a **new isolated development database only**, apply all migrations in order and then `supabase/seed.sql`. The seed supplies departments, sections, settings, resource placeholders, and 22 problem statements. Do not seed/reset the existing production project as part of an upgrade.

Production Supabase project: `Industrython27`, reference `vedudhrvicoovqgqovwj`. Once CLI authentication is available, inspect `supabase migration list --linked` and deployed function signatures/definitions/grants before planning an upgrade. Local `.temp` link metadata is not proof that migrations are applied. Never repair migration history or replay old migrations blindly.

## Google OAuth and admin access

The production Supabase Auth site URL is `https://industrython27.vercel.app`; the local config also permits redirects under `http://localhost:5173/**`. OAuth returns through `https://vedudhrvicoovqgqovwj.supabase.co/auth/v1/callback`. The client redirects to `/dashboard` after Google authentication.

Keep the existing Google provider credentials and consent configuration. For a separate development environment, configure its own provider callback and redirect allowlist. `supabase/config.toml` documents local/project intent; it does not prove current hosted provider settings. Do not re-enable email signup or introduce SMTP.

Administrators are recorded in `public.admin_users`, not `admin_roles`. Initial assignment is a deliberate privileged operation after the coordinator signs in:

```sql
-- Example for a separately authorized setup; replace the placeholder email.
INSERT INTO public.admin_users(user_id, role, assigned_by)
SELECT id, 'super_admin', id FROM auth.users
WHERE lower(email) = 'coordinator@mepcoeng.ac.in'
ON CONFLICT (user_id) DO NOTHING;
```

`/admin` provides team/student CSV exports, roster import, registration window controls, problem activation, resource URLs, suspension, change review, and audit history. Resource links can reference externally hosted files or existing Storage URLs; no confirmation Edge Function is shipped or required.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:db
npx playwright install chromium
npm run test:browser
```

`test:db` requires local PostgreSQL binaries (`initdb`, `pg_ctl`, `psql`) and Python 3. It creates a disposable cluster under `/tmp`, supplies a minimal Supabase Auth/role harness, applies migrations/seed only there, runs SQL regressions and independent-session races, and removes the cluster. It never reads `.env` or connects to production. It is not a complete hosted Supabase emulator.

Vitest uses no live credentials. Playwright starts Vite on port 4173 with fixture-only Supabase settings, intercepts API/WebSocket requests, and uses synthetic sessions. It tests desktop/tablet/mobile workflows and saves screenshots under ignored `test-results/`. These tests do **not** verify live Google OAuth, hosted Realtime delivery, or deployed RLS. Perform those checks in an authorized staging environment with multiple real accounts before production rollout.

## Deployment workflow

Vercel is linked to GitHub `main` per the project handover. `vercel.json` builds with `npm run build`, serves `dist`, and rewrites SPA routes to `index.html`. Route chunks and separate React/Supabase/validation vendor chunks avoid sending every page in one bundle.

1. Finish local checks and review the migration diff. Keep the Git checkpoint.
2. Authenticate Supabase securely; compare live migration history and deployed schema/functions with local migrations. Record existing registration settings without altering them and confirm a recoverable backup.
3. Obtain explicit approval for the concrete migration and deployment plan. Do not push `main`, run `db push`, or deploy before approval.
4. After approval, validate 007/008 on staging first, including real multi-account OAuth, RLS, Realtime, and registration flows. Resolve drift before applying only reviewed pending migrations to production.
5. Apply backend migrations before deploying the frontend. Four-argument profile clients remain compatible via the safe wrapper; existing frontend RPC signatures are retained.
6. Deploy the reviewed commit through the approved GitHub/Vercel workflow and perform read-only smoke checks. Preserve registration settings throughout. If frontend rollback is needed, redeploy the prior commit; do not blindly reverse migrations or restore over new production data.

The original static landing page is preserved in Git at `static-checkpoint`.
