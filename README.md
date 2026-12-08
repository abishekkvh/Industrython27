# MEPCO INDUSTRYTHON 2027

Current launch verification: [production backend, protected backup/restore and handover evidence](docs/production-launch.md). The earlier dated NO-GO sections below are historical and superseded by the owner-authorized launch verification; real-account/device tests remain explicitly deferred.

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
| 009 | Explicit RPC/table/default privileges, independent verified-caller guards, null-safe authorization and private helpers |

007, 008 and 009 are now recorded remotely and their live definitions/permissions have been verified against the reviewed files. They do not seed/reset data, rewrite student profiles, change registration windows, or modify Auth settings/RLS policies.

For a **new isolated development database only**, apply all migrations in order and then `supabase/seed.sql`. The seed supplies departments, sections, settings, resource placeholders, and 22 problem statements. Do not seed/reset the existing production project as part of an upgrade.

Production Supabase project: `Industrython27`, reference `vedudhrvicoovqgqovwj`. CLI authentication is available; inspect `supabase migration list --linked` and deployed function signatures/definitions/grants before planning an upgrade. Local `.temp` link metadata is not proof that migrations are applied. Never repair migration history or replay old migrations blindly.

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

`test:db` requires local PostgreSQL binaries (`initdb`, `pg_ctl`, `psql`, `pg_dump`, `pg_dumpall`, `pg_restore`) and Python 3. It creates a disposable cluster under `/tmp`, supplies a minimal Supabase Auth/role harness, applies migrations/seed only there, runs SQL regressions and independent-session races, and removes the cluster. It never reads `.env` or connects to production. It is not a complete hosted Supabase emulator.

Vitest uses no live credentials. Playwright starts Vite on port 4173 with fixture-only Supabase settings, intercepts API/WebSocket requests, and uses synthetic sessions. It tests desktop/tablet/mobile workflows and saves screenshots under ignored `test-results/`. These tests do **not** verify live Google OAuth, hosted Realtime delivery, or deployed RLS. Perform those checks in an authorized staging environment with multiple real accounts before production rollout.

## Deployment workflow

Vercel is linked to GitHub `main` per the project handover. `vercel.json` builds with `npm run build`, serves `dist`, and rewrites SPA routes to `index.html`. Route chunks and separate React/Supabase/validation vendor chunks avoid sending every page in one bundle.

1. Finish local checks and review the migration diff. Keep the Git checkpoint.
2. Authenticate Supabase securely; compare live migration history and deployed schema/functions with local migrations. Record existing registration settings without altering them and confirm a recoverable backup.
3. Obtain explicit approval for the concrete migration and deployment plan. Do not push `main`, run `db push`, or deploy before approval.
4. After approval, validate 007/008/009 on staging first, including real multi-account OAuth, RLS, Realtime, and registration flows. Resolve drift before applying only reviewed pending migrations to production.
5. Apply backend migrations before deploying the frontend. Four-argument profile clients remain compatible via the safe wrapper; existing frontend RPC signatures are retained.
6. Deploy the reviewed commit through the approved GitHub/Vercel workflow and perform read-only smoke checks. Preserve registration settings throughout. If frontend rollback is needed, redeploy the prior commit; do not blindly reverse migrations or restore over new production data.

The original static landing page is preserved in Git at `static-checkpoint`.

## Pre-production review: compatibility and recovery

Production execution is **not approved**. Checkpoint `b12678a` preserves the accepted unified workspace before mobile optimization. All review/test database operations remain local and disposable.

The public production bundle `assets/index-D5KtrjPQ.js` was read without authentication; its SHA-256 and all 21 RPC names/parameter sets are recorded in `supabase/tests/deployed_frontend_rpc_contract.json`. `test:db` checks those contracts, authenticated execution privileges, and unchanged argument types/return shapes before and after 007/008/009. The old five-argument profile call remains valid; the four-argument compatibility wrapper uses the same validation. Existing team/invitation/admin RPC signatures and result shapes are retained. The existing `cancelled` status needs no schema/client enum change; no columns are removed. The old `/registration-success` notification destination remains supported.

Wire compatibility is not identical behavior: roster conflicts, unverified accounts, incomplete profiles, stale/no-op approvals, unauthorized finalization, and out-of-window draft mutations are deliberately rejected. The deployed frontend sends change requests as `requested_details` free text. Requests remain stored, but an admin cannot approve ambiguous text; reject and resubmit through the updated structured form. This is a release-coordination requirement, not a reason to retain a security bypass. After CLI access is restored, hosted schema/function/grant drift must still be inspected. The local PostgreSQL Auth harness does not establish hosted PostgREST or OAuth compatibility.

Database recovery plan, to be reviewed before any live execution:

1. Capture the migration ledger, function definitions (including both profile overloads), owners/grants, relevant constraints/RLS/publication definitions, and the exact registration settings. Store this privately, outside Git, with a timestamp. Confirm the hosted backup/PITR capability and retention actually available on this Supabase project; do not assume a paid feature exists. Rehearse recovery on an isolated copy. Keep OAuth provider configuration unchanged.
2. Apply each reviewed migration atomically in its own transaction through the approved migration mechanism. If a migration fails before commit, roll back that transaction; inspect actual schema and ledger before retrying. Never blindly mark history applied or rerun non-idempotent migrations.
3. If a defect appears after commit, stop the frontend rollout or roll the frontend back while diagnosing. Prefer a new numbered forward-fix migration replacing only the defective RPC definition/grants. Retain both profile entry points and roster/domain checks, row locks, authorization checks, RLS, audit history, and the `cancelled` status. Do not restore the insecure legacy profile function or the old approval no-op logic. Reproduce the failure locally, add a regression, stage the fix, and obtain separate production approval.
4. If an application operation changed data incorrectly, identify exact affected teams/users/request IDs from timestamps and audit records. Restore a pre-change backup to an isolated project, compare it with current rows, and prepare narrowly scoped compensating transactions. Lock affected rows, check their expected current versions and membership uniqueness, correct team/member/invitation/request records consistently, append a compensating audit event, and notify affected users as appropriate. Never restore an entire old database over registrations created since the backup. For draft disbanding, the new audit entry includes former members to support review; do not reactivate a team if those students have since joined others.
5. Catastrophic recovery requires a separately approved maintenance/reconciliation plan, a verified restore point, and an inventory of newer transactions that would otherwise be lost. Confirm Auth user references, sequences, grants, RLS, Realtime publication, and migration history on the restored copy. Reconcile exact registration settings and Auth configuration; never silently overwrite either. Backup existence and recovery time are currently unverified because hosted database access is unavailable.
6. After any recovery or forward fix, rerun integrity/permission tests and staged multi-account workflows, compare registration settings with the captured baseline, and only then resume a separately approved deployment. No rollback/repair scripts are automatically executed by this repository.

## Dependency advisory assessment

The earlier “four advisories” count is **four affected dependency entries**, with overlapping/transitive findings; it is not four independent exploit paths. Installed versions are `zod@3.25.76`, `vitest@3.2.7`, `@vitest/mocker@3.2.7`, and `tinypool@1.1.1`. No breaking upgrades or overrides were made during mobile optimization.

| Dependency | Audit severity | Reachability in this application | Recommended remediation |
| --- | --- | --- | --- |
| Zod | High | Included in the browser bundle. Source uses scalar/object form schemas, with no `z.array`, `z.record`, `z.map`, or `z.set` collection validation. No current remote oversized-collection parse path was found; the app has no Node request server running Zod. This is a reachability assessment, not a proof that every dependency behavior is safe. | Evaluate Zod >=4.6.6 in a separate change; verify transforms, errors, React Hook Form resolver compatibility, and validation parity before updating the lockfile. Until then, avoid adding attacker-controlled collection parsing. [Advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). |
| @vitest/mocker | Moderate | Development/test dependency, absent from the production application imports. The two findings concern unauthenticated redirect/manual mock registration on a dev-server WebSocket. This repo does not register standalone `mockerPlugin`/`interceptorPlugin`, and its Vite config only registers React. Existing Vitest runs in jsdom; Playwright fixtures intercept network independently. No production HTTP exploit path was found. | Upgrade Vitest and its matched mocker version together to a supported release resolving both findings (mocker >=4.1.12 on the 4.x line or >=5.0.3 on 5.x), after checking Node/Vite compatibility and running the full suite. Keep development/test servers on loopback and do not expose untrusted mock registration. [File-read advisory](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), [code-injection advisory](https://github.com/advisories/GHSA-qxg6-89mg-rqv8). |
| Tinypool | Critical | Transitive Vitest worker infrastructure, absent from production application imports. Exploitation needs an upstream prototype-pollution primitive and attacker-influenced worker options/module loading; ordinary browser form input does not reach these Node workers. No such application-to-worker path was found. Developer/CI exposure still matters, especially for untrusted code. | Update through a compatible Vitest release using Tinypool >=2.1.2 (covers both worker-construction and run-options findings). Do not force a 2.x override into Vitest 3 without compatibility evidence. Run untrusted tests without production secrets or publishing credentials. [Worker-options advisory](https://github.com/advisories/GHSA-5gmw-xhrv-c9v3), [run-options advisory](https://github.com/advisories/GHSA-85c8-ppgw-ccpr). |
| Vitest | Critical (inherited) | Parent dependency entry inherits the vulnerable worker/mocker findings above. It is not a fourth production runtime vulnerability and is not shipped as a server in the static Vercel deployment. | Plan one coordinated test-toolchain upgrade resolving the parent and transitive versions, validate watch mode/jsdom/mocking/configuration and Node engine requirements, and rerun `npm audit`. Do not use `npm audit fix --force` as a substitute for migration/testing. |

The findings remain open in the dependency audit. Their assessed lack of a current public production exploit path does not make them patched. Any dependency upgrade remains a separate, reviewed change rather than part of responsive styling.

## Responsive review

Mobile navigation uses one compact logo/bell/Menu row; the native navigation dialog includes profile details, active-route links, conditional Admin access, and sign-out. Desktop navigation remains in place at 1024 px and above. Shared `FloatingPanel` positions nonmodal profile/notification/settings panels inside the viewport; `WorkspaceDialog` and `useDialogViewport` handle confirmation focus, internal scrolling, Escape/backdrop dismissal, keyboard-height changes, and safe-area spacing. Public sky artwork and domain-colored cards remain intact.

The responsive audit fixes intrinsic grid minimums in the evaluation/Starter Kit area, the challenge picker's former 310 px minimum card width, and long roster labels that widened Admin grids. It does not conceal document overflow with a global horizontal clipping rule. Phone progress uses a compact two-by-two journey, crew slots adapt to width, and complex forms/dialogs scroll within the visible viewport. Registration journey links scroll to the relevant workspace section; wide Admin tables remain in keyboard-focusable scroll regions.

`npm run test:browser` includes fixture-only audits at 320×740, 360×800, 375×812, 390×844, 412×915, 430×932, 768×1024, 1024×768, 1280×900, 1440×1000, 1600×1000, and landscape 740×320, 844×390, 915×412. It checks public/login/onboarding/dashboard/team/admin pages, all Admin tabs, menus, notifications, challenge search/details, team-management dialogs including regular-member leave, registration review, focus dismissal, and document/panel viewport bounds. Keyboard appearance is approximated by reducing the browser viewport height; it is not a physical-device keyboard test.

Local screenshots are saved in ignored `artifacts/responsive/after/`; checkpoint captures are in `before/`. Side-by-side mobile review images are `comparison-dashboard-390.png` and `comparison-profile-390.png`. At 1440 px, screenshot comparisons against checkpoint `b12678a` showed 0% materially changed pixels for the public homepage and Admin overview, 0.0367% for Dashboard, and 0.0066% for My Team (RGB channel difference threshold 12); details are in `desktop-comparison.json`. Minor changes include the settings glyph and time-dependent UI. Screenshots are synthetic and contain no production student data.

Real mobile Safari/Android browser behavior, physical keyboards/safe areas, Google OAuth, hosted Realtime, and deployed RLS still require authorized staging/device verification. No production deployment or database operation is authorized by these local tests.

## Live read-only verification — 9 December 2026

Production rollout is **NO-GO** pending the following findings. CLI authentication and linkage to `vedudhrvicoovqgqovwj` are now independently verified. Remote history contains exactly 001–006; `supabase db push --dry-run --linked` lists only 007/008. No migrations were applied.

A live metadata snapshot was compared with an isolated PostgreSQL reconstruction of 001–006: all 15 tables, 116 columns, 62 validated constraints, 31 valid indexes, 16 RLS policies, five application/domain triggers, and four Realtime publication entries match. All 31 application function/overload definitions, arguments, results, security modes and search-path configurations match; function owners are `postgres`. Both profile overloads have no external dependencies reported by `pg_depend`.

The privilege comparison found a material platform-default difference: `anon` has effective EXECUTE on 17 RPCs for which migration 002 revokes only PUBLIC. Supabase explicitly grants default function EXECUTE to `anon` and `authenticated`, so revoking PUBLIC alone is insufficient. Mirroring live grants in the disposable local database confirmed anonymous problem-statement selection on a known draft-team UUID both before and after 007/008/009. `select_team_problem_statement` has no explicit null-user rejection, and `leader_id <> auth.uid()` evaluates to NULL for an anonymous caller, so its IF guard does not reject the call. No mutating RPC was tested remotely. A separate reviewed hardening migration must explicitly reject null identity, use null-safe authorization, restrict anonymous/public access to private and mutation RPCs, review future default grants, and preserve helper permissions needed by RLS. Local regressions must mirror hosted default ACLs. The pending 007/008 alone do not resolve this issue. See [Supabase function privileges](https://supabase.com/docs/guides/database/functions#function-privileges).

There are also 90 additional table grants: TRUNCATE, REFERENCES and TRIGGER on the 15 application tables for both `anon` and `authenticated`. These roles cannot log in directly and have neither superuser nor BYPASSRLS, so this does not establish an anonymous HTTP TRUNCATE endpoint. Nevertheless, the privileges exceed application needs and should be removed in the hardening review. RLS does not itself govern TRUNCATE/REFERENCES. See [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

Aggregate data checks found two confirmed Auth accounts with two eligible student profiles, one single-member draft team, one invitation, two notifications, one admin, zero change requests, zero registered teams, an empty optional roster, and all 22 problem statements active. All 19 checked inconsistency categories returned zero; the team-code sequence is ahead of existing codes. The two roster-unverified profiles are expected with an empty optional roster, not migration blockers. These counts do not prove real four-to-six-member registration flows. Registration remains enabled with both opening and closing timestamps NULL; the row and its updated_at timestamp were identical in the initial and final reads. Migration history was also unchanged at the final check.

Backup inspection returned no listed backups, PITR disabled, WAL-G enabled, and empty physical-backup metadata. No restorable backup or restore rehearsal can therefore be claimed. Before rollout, verify a current encrypted off-site logical backup and restore it into an isolated recovery environment, or enable/verify appropriate hosted backup coverage under separate authorization. Native pg_dump 17 is available for the live PostgreSQL 17.12 server; Docker is absent, so do not assume the Docker-based CLI dump workflow is ready. Backup/export credentials must remain private. Database dumps do not replace separate Auth/provider configuration and Storage-object protection. Existing Storage contains zero buckets/objects. See [Supabase backups](https://supabase.com/docs/guides/platform/backups).

The branch-list API returned no branches. The safest practical authenticated staging approach is an independent Mumbai Supabase project, synthetic data, a separate Google OAuth client/callback and staging admin, and a local frontend configured only with staging public credentials. Do not connect this staging project to automatic production deployments. Reproduce hosted grants, apply reviewed migrations only to staging after authorization, and test anonymous denial, nonleader denial, roster ownership, invitation/reinvitation, concurrency, disband/transfer, 4/5/6-member registration, locks, admin changes, and Realtime using six eligible institutional test accounts. This has not been provisioned or executed. A data-less persistent branch is an alternative if available, but OAuth secrets require explicit staging configuration and branch merges can trigger production deployment. See [Supabase branching](https://supabase.com/docs/guides/deployment/branching).

A fresh npm audit still reports four affected dependency entries: Zod high, @vitest/mocker moderate, Tinypool critical, and Vitest critical through inherited findings. No versions changed. The reachability assessment and coordinated upgrade recommendations above remain applicable; no current application path from public browser input to the vulnerable development worker/mock infrastructure was found. These advisories remain open rather than patched.

Required before a GO recommendation: locally fix/test the effective-privilege authorization gap; approve a revised migration set; establish and rehearse recovery; complete real hosted multi-account staging; resolve or explicitly accept the reviewed dependency risks; then obtain fresh explicit production approval. The current dry-run remains 007/008 only because no new hardening migration was created during this verification-only task.


## Current security hardening review

Migration 009 is local only. It removes unnecessary anonymous/client execution and table privileges while retaining public reference reads, pre-profile hydration, internal notifications, service-role access and unchanged RLS. All existing RPC signatures/results remain compatible. The database harness now mirrors Supabase default grants, tests every RPC signature including deliberately re-exposed anonymous callers, and rehearses synthetic logical restoration into a second cluster.

- [Complete RPC/effective privilege audit](docs/rpc-permission-audit.md), with a machine-readable companion.
- [Recovery, configuration coverage, staging costs and forward-fix procedure](docs/recovery-and-staging.md).

The organization is independently confirmed **Free**. No verified production recovery point or hosted authenticated staging test exists yet. A fresh dry-run includes only 007, 008 and 009; no production migration has run. Earlier dated inspection/advisory sections above record their historical state; the final security report below supersedes them where remediation changes that state. Production remains **NO-GO** pending recovery and hosted staging verification and explicit rollout approval.


## Final local security verification

[Full security readiness report](docs/security-readiness-report.md): 009 is implemented locally; all 33 RPC signatures audited, excessive client grants removed, null identity checks enforced, RLS/service-role behavior preserved, and synthetic restoration verified. Typecheck/lint/build pass, 67 unit/component tests pass, 24 browser tests pass (one baseline capture intentionally skipped), and isolated SQL/concurrency/recovery tests pass. Zod is now 4.6.7, Vitest/mocker 4.1.12; Tinypool is removed. Full and production-only npm audits report zero known vulnerabilities. This supersedes the historical open-dependency state above. Validation gzip grows by 11.71 kB; route splitting and desktop styling are retained.

Production remains **NO-GO**: 007/008/009 have not run remotely, a real production backup/hosted restore is unverified, and authenticated hosted staging OAuth/Realtime tests are outstanding. The verified plan is Free. Follow the linked recovery/staging runbook; no production or paid-resource action is authorized by these results.
