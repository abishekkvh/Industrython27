# Security hardening and recovery readiness — 9 December 2026

Historical pre-launch report. See [the subsequent owner-authorized production verification](production-launch.md) for the current backend/backup status and accepted real-account testing deferrals.

**Recommendation: NO-GO for production rollout.** Local authorization hardening and dependency remediation are implemented and verified. Production still has the pre-009 exposure because no migration is authorized/applied. A verified production backup and hosted authenticated staging/restore checks remain outstanding. This report does not request or imply production approval.

## Root cause and correction

Supabase's object-creator default ACLs granted EXECUTE directly to `anon` and `authenticated`. Revoking only PUBLIC in older migrations did not remove those explicit grants. Several RPCs assumed grants/frontend guards guaranteed a non-null `auth.uid()`. In `select_team_problem_statement`, `leader_id <> auth.uid()` evaluated to SQL UNKNOWN for a null UID, so the `IF` authorization rejection did not fire. The anonymous mutation was reproduced only in a disposable synthetic database, both before and after 007/008; it was never attempted against production.

Migration [009](../supabase/migrations/009_rpc_authorization_and_privilege_hardening.sql) now independently validates verified college identity before sensitive reads/writes, checks eligible unsuspended profiles for student actions, uses null-safe identity/status comparisons and enforces existing team/window/registration restrictions. Admin actions require a verified account plus an admin row; missing targets/null states fail instead of producing false update success. Pre-profile hydration and onboarding remain possible. The four-argument profile RPC delegates as INVOKER to the guarded five-argument implementation; both retain roster ownership checks and non-null verification values from 007.

## Complete audit and effective privileges

The [RPC audit](rpc-permission-audit.md) and [machine-readable audit](rpc-permission-audit.json) enumerate all 33 application signatures, including both profile overloads and 007/008 additions: intended callers, measured effective execution privileges, modes, ownership, authentication/role/team checks and search paths. They also document the two private guard functions.

| Measured reconstructed state | Public signatures | Anon EXECUTE | Authenticated EXECUTE | Client TRUNCATE/REFERENCES/TRIGGER grants |
| --- | ---: | ---: | ---: | ---: |
| 001–006 with live-observed defaults | 31 | 30 | 30 | 90 |
| 001–008 with the same defaults | 33 | 27 | 32 | 90 |
| 001–009 locally | 33 | 2 | 30 | 0 |

The two anonymous functions are intentionally read-only `is_registration_open` and `is_admin` (false for null UID, required by public reference-table RLS). Notification creation and trigger functions are no longer client-callable; trusted internal/service-role access is retained. Public reference SELECT remains available. Authenticated table writes are restricted to admin roster import with existing RLS; all other mutations use RPCs. All 15 tables retain their original RLS policies, asserted unchanged before/after 009. Service-role object/default grants are preserved; privileged service credentials never enter the client.

All application functions are owned by the verified `postgres` owner, use `pg_catalog, pg_temp` and schema-qualified application/Auth references. Function bodies contain no dynamic SQL. The private guard schema has no client USAGE/EXECUTE. Global PUBLIC defaults and public-schema client function/table/sequence defaults are revoked for `postgres`; future migrations must grant access explicitly. Platform-owned `supabase_admin` defaults are not altered; app objects must not be created under that role without a new audit. Existing RPC parameter names/types and result shapes remain compatible; security restrictions intentionally reject formerly unsafe calls.

## Executed verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test` | 67 passed in nine files |
| `npm run build` | Passed, including application/project TypeScript build |
| `npm run test:db` | Passed after applying 001–009 to a disposable cluster with Supabase-equivalent default ACLs |
| RPC compatibility | All 21 parameter/privilege contracts captured from the deployed frontend pass; before/after argument types/results unchanged |
| Authorization matrix | All 33 signatures checked for effective ACLs, owner/mode/path; sensitive functions independently reject missing identity even when anonymous execution is deliberately granted locally |
| SQL workflow coverage | Anonymous/no-profile/outsider/member/leader/admin/former member; verified/suspended/unverified/external/missing Auth identities; both profile overloads/roster conflicts; table DML/DDL/sequence access, roster RLS, public reads, temp shadowing, future default ACLs; draft/registered/cancelled teams and window restrictions |
| Team and registration regressions | Solo/multi-member disband, release/invite cancellation/history/name reuse, rename, leadership/leave, remove→reinvite→accept, one membership, 4/5/6-member finalization, under/oversize rejection, duplicate submission, locked updates, actual atomic admin changes and rollback on failed notification/no-op approval |
| Concurrency | Six two-session races passed: disband/accept, final slot acceptance, competing transfers, finalize/remove, duplicate finalize, competing team invitations |
| Synthetic recovery | Native custom-format dump + password-free roles restored into a second disposable PG17 cluster; row fingerprints/catalog/ACL/RLS/constraints/functions/triggers/defaults/publication equal; authenticated leader RPC returned true |
| `npm run test:browser` | 24 passed; one intentionally skipped old-baseline capture; Chromium synthetic API/session fixtures |
| Browser sizes | 320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, 1600 px; landscape 740×320, 844×390, 915×412; desktop/tablet/mobile workflows and overflow/dialog/focus checks |
| `npm audit --json` | Zero known vulnerabilities, all dependencies |
| `npm audit --omit=dev --json` | Zero known vulnerabilities, production dependencies |

Browser coverage includes homepage, login, onboarding, dashboard, unified team/challenge/registration interactions, notifications/profile menus, settings and Admin tabs. Multi-context fixture tests verify focus-based state recovery, not hosted Realtime delivery. Screenshots are local synthetic artifacts under ignored `artifacts/responsive/after/` and `test-results/`; previously accepted baseline/comparisons remain available. No CSS/layout application source was changed by this security phase; the built stylesheet hash/size is identical. This is responsive regression verification, not a new pixel-perfect comparison or physical-device Safari test.

Vitest emits a Node experimental localStorage warning on the installed Node 26.12.1; tests pass. Browser output includes environment color warnings; no browser-test failures. Native Auth fixtures have only the columns/functions needed for SQL regressions, not a full Supabase Auth server.

## Dependency remediation and production exposure

Dependency remediation is separately reviewable in local commit `3abfd96`, without forced upgrades, npm overrides or unrelated Vite/React upgrades.

| Package | Previous | Current | Severity and practical exposure before remediation |
| --- | --- | --- | --- |
| Zod | 3.25.76 | 4.6.7 | High oversized-collection memory exhaustion. Browser dependency, but current forms validate scalar/object inputs; no attacker-controlled collection/Node request-server path was found. Patched above the advisory floor 4.6.6. |
| Vitest | 3.2.7 | 4.1.12 | Critical audit entry inherited from vulnerable development dependencies. Test tooling is not deployed in the browser application. Patched matched 4.x release selected to avoid an unnecessary jump to Vitest 5. |
| @vitest/mocker | 3.2.7 | 4.1.12 | Moderate development WebSocket/mock registration findings; the production app does not import mock infrastructure or expose a mock server. Patched together with Vitest. |
| Tinypool | 1.1.1 | Removed from tree | Critical worker-option prototype-pollution gadget findings required upstream attacker influence over Node worker options. No current browser→worker path found. Vitest 4 removes the dependency, avoiding an incompatible 2.x override. |

Existing React Hook Form/resolvers remain compatible. Four added tests exercise the actual onboarding form: normalized successful submission/navigation, field error mapping/ineligible roll rejection, ownership-error retry and schema transform/type/issue-path parity. All earlier tests also pass. Vitest 4's documented Vite≥6/Node≥20 requirements are satisfied by installed Vite 6.4.6/Node 26.12.1. See [Vitest 4 migration](https://v4.vitest.dev/guide/migration.html), [Zod migration](https://zod.dev/v4/changelog) and the [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5); individual worker/mocker advisory links and original reachability assessment remain in README's dated assessment.

The validation vendor chunk grows from **53.34 to 82.29 kB**, gzip **12.12 to 23.83 kB** (+11.71 kB gzip). The app entry remains **61.41 kB / 19.97 kB gzip**, React vendor **262.88 / 83.37**, Supabase **232.04 / 60.53**; route splitting remains intact. This is a measured security-upgrade payload tradeoff, not a claimed size improvement. The audit result covers current known registry findings, not a guarantee against undisclosed vulnerabilities.

## Live read-only observations

CLI authentication and organization reads work from this environment. The organization plan is **Free**. A final read-only SQL transaction confirms remote migrations exactly **001–006** and aggregate record counts unchanged from inspection. The current dry-run lists **007, 008 and 009 only**. No migration, seed, production exploit, application-data mutation, GitHub push or deployment was executed.

Registration remains enabled with both opening/closing timestamps null; its `updated_at` is still `2026-12-08T17:14:28.8921+00:00`. No authentication/provider setting was changed. Earlier live catalog comparison found the expected 001–006 schema/functions/RLS/constraints/Realtime baseline; production ACL excess is the issue 009 addresses. Storage remains empty (zero buckets/objects).

## Recovery and staging readiness

The [recovery/staging runbook](recovery-and-staging.md) covers application/Auth data, supported roles/grants, RLS/functions/triggers, Realtime publication/service settings, Storage object bytes, OAuth/provider configuration, migration ledger and exact registration settings; it distinguishes dump coverage from separately managed secrets/settings. It includes failure-before-commit handling, secure isolated restore verification, forward-fix migration strategy, audit-led compensating transactions and frontend rollback. It never proposes restoring insecure grants or wholesale overwriting newer registrations.

No listed production backups/PITR recovery point were verified. The local synthetic restoration succeeds, but **no actual production logical export or supported hosted restoration has been verified**. Production recovery RPO/RTO therefore remain unestablished. The low-cost recommendation is an encrypted off-site pre-rollout logical backup, separately protected provider configuration and successful isolated restore verification, with a defined backup operator/schedule/retention. No personal data or backup/credential artifact is committed.

Staging recommendation: standalone Free Supabase project, if the account has an available Free slot (Free allows two active projects); dedicated Google OAuth client/callback and local redirect, synthetic content, real eligible college accounts in separate browser contexts. Expected Free hosting cost $0; quota/allocation still needs confirmation. No staging project/provider client was provisioned in this task. Paid fallback requires explicit approval: Pro from $25/month including one Micro; two Micro projects approximately $35/month before taxes/usage. The runbook provides exact setup/test gates. No paid resource was created. See [current pricing](https://supabase.com/pricing).

The existing frontend has **not** been run against a hosted staging project because one with isolated OAuth configuration is not available. No live authenticated OAuth, hosted PostgREST/RLS, cross-account Realtime, full hosted Auth restore or production browser test is claimed. These need a configured staging project, an OAuth-client owner configuring its secret/callback privately, and consented eligible accounts. Fixture and SQL tests do not substitute for them.

## Local checkpoints and remaining gates

Preserved local commits:

- `3aaa070`: accepted mobile implementation and previous read-only audit before security changes.
- `e367fe3`: authorization hardening, full permission audit and synthetic recovery harness/runbook.
- `4a8bfc7`: admin target/state validation and audit correction.
- `3abfd96`: separately reviewable patched dependencies and onboarding integration tests.

The pre-existing one-line whitespace edit in applied migration 006 remains untouched and uncommitted; it was excluded from all checkpoints. No applied migration was rewritten by this work. All other changes are new 009/tests/documentation or the isolated dependency update.

Production gates remain:

1. Provision/configure isolated staging and run real authenticated/multi-account flows, current-deployed-frontend compatibility and hosted security/Realtime checks.
2. Create a protected current production backup with separately inventoried configuration; restore and verify it in an isolated compatible environment; record accepted RPO/RTO and reconciliation procedure.
3. Review final migration 007/008/009 diffs, dry-run and catalog/privilege expectations against fresh live state; rerun staging recovery/forward-fix rehearsal as necessary.
4. Obtain explicit approval for the concrete production migration-first rollout and separately reviewed frontend/dependency commit. Then, and only then, execute the approved rollout with the runbook and monitoring. Existing approval in principle is not execution approval.
