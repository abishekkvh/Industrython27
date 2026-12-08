# Production launch verification — 9 December 2026

The owner explicitly authorized autonomous production execution on the existing Free infrastructure. This supersedes the historical NO-GO report's requirement to wait for real-account participation: personal Google login, physical-device and multi-student hosted tests are explicitly deferred. No paid resources were created.

## Verified production backend

Fresh inspection found migrations **001–009 already recorded remotely** before this launch's first database write. They were not blindly replayed. `supabase migration list --linked` and `supabase db push --dry-run --linked` confirm the remote database is up to date. All **35 public/private function bodies** match reviewed migration 009 exactly; all **33 public RPC signatures** match expected effective client/service execution privileges, owner, security mode and search path. Fifteen application tables have RLS and least-privilege grants; policies match the tested baseline. Four expected tables remain in `supabase_realtime`.

Live integrity checks report no invalid indexes, unvalidated application constraints, missing active-team leaders or multiple memberships. Existing aggregate production counts remain two profiles, one team/member, one invitation and two notifications. All 22 problem statements remain active. No legitimate student data was changed or removed by this launch verification.

Registration is **enabled**, opening/closing timestamps are **null**. There was no need to disable it, and its original configuration was preserved. Google remains enabled; email signup remains disabled. Provider credentials were not modified.

Real public HTTP checks verify challenge/settings reads, anonymous RPC denial (`42501`), anonymous profile-read denial, false anonymous admin helper, and an available Google authorization redirect. A null-target anonymous RPC call was used solely to verify denial; no known team was targeted and no mutation occurred. There is no bypass of Google login or RLS.

## Protected backup and actual restore verification

A complete native custom-format logical dump was created using a shared, repeatable-read exported PostgreSQL snapshot. A corresponding catalog/data fingerprint was taken in that same snapshot. Password-free roles and protected Auth/database/pooler configuration inventories were also captured.

The actual production archive was restored into a disposable local PG17 cluster bound only to a private Unix socket. **All 61 application/Auth/Storage/Realtime/migration-ledger table row counts/fingerprints matched**, along with function bodies/ACLs, constraints, triggers, RLS, sequences, default privileges and publication metadata. SQL suites `001_regressions.sql` and `002_authorization.sql` then passed against that restored full Auth schema with new synthetic identities; they did not use or impersonate real students.

Local-only platform adaptations were necessary: omit the empty hosted Vault extension and its dependent ACLs; remove Supabase's `pg_attver` column-version attributes; recreate role memberships using the local recovery operator; set the local database owner to postgres. Equivalent ACL ordering/default-owner representations and timezone/collation ordering were canonicalized for comparison. The **original complete archive is unmodified** and retains those hosted definitions for compatible Supabase recovery. Vault and Storage had zero records/objects. This validates database recovery coverage, not a running local GoTrue/Realtime service or a hosted disaster failover.

The bundle is encrypted with **AES-256-GCM**. Its random key is verified in macOS Keychain under service `Industrython27 Recovery`; the timestamped account and recovery instructions are stored privately with the bundle. Decryption and every internal file checksum were verified. Two persistent owner-only encrypted copies are retained outside Git under `~/Industrython27-backups/` and `~/.codex/recovery/industrython27/`. Plaintext backup intermediates were removed. No backup, key, credential or student record is committed. These copies are on the same computer; an off-site encrypted copy remains advisable for machine-loss protection. Provider configuration inventories do not guarantee recovery of masked OAuth/signing secrets; retain those in the existing private credential store.

## Application and deployment checks

The existing accepted implementation is unchanged: unified Team workspace, draft management, transactional registration/admin changes, route splitting and responsive Mission Control design. Patched Zod 4.6.7/Vitest 4.1.12 remain in the lockfile; Tinypool is absent. Previously completed typecheck/lint/build, 67 unit/component tests, 24 fixture browser tests, six database races and zero-vulnerability full/production dependency audits remain the verified baseline. No application code change required rerunning them during this launch; the new full-schema restore/workflow and live checks supplement them.

GitHub/Vercel CLI authentication is available. Existing Vercel production variables point to the correct Supabase project and use a public client key. No environment values/secrets are recorded here. The existing project is Vite/Node 26 with the established build/output/SPA rewrite configuration. Final production deployment URL, exact pushed commit, build status and post-deployment smoke result are reported in the morning handover response, rather than embedding a self-referencing commit hash here.

## Deferred participation-dependent tests

Real Google login/account consent, session behavior in the user's own browser, simultaneous hosted Realtime delivery between real students, and physical iOS/Android keyboard/safe-area behavior remain manual follow-up. Local synthetic sessions and restored-schema SQL tests do not claim those passed. The owner accepted these deferrals; authentication/RLS/business rules were not weakened to manufacture results.

Recovery after a later defect should use a narrowly scoped forward-fix migration or approved compensating transaction. Never restore the vulnerable old grants, reset production, or overwrite new registrations with an old snapshot. See [recovery/staging runbook](recovery-and-staging.md) for reconciliation and configuration coverage.
