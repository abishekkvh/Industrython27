# MEPCO INDUSTRYTHON 2027

## Scope and production safety
- Maintain the existing application; do not rebuild, reinitialize, or replace it.
- Production: https://industrython27.vercel.app. GitHub: abishekkvh/Industrython27; main is the production deployment branch per project handover.
- Supabase project reference: vedudhrvicoovqgqovwj. Preserve production data, OAuth configuration, registration windows, and resource settings.
- Do not deploy, apply migrations/seeds, reset databases, or change live settings without task authorization. Local link/config files do not prove remote state.

## Permanent business rules
- Google OAuth using official @mepcoeng.ac.in accounts only; no email OTP, SMTP, mobile number, or initial idea submission.
- Only second- and third-year students; current roll prefixes are 25 and 24 respectively. Mixed-year and interdisciplinary teams are allowed.
- One active team per student. Final registration requires strictly 4–6 confirmed members and one selected problem statement.
- There are 22 official problem statements; unlimited teams may select each statement.
- Final registration confirms automatically and locks student changes. Subsequent changes require admin approval.
- Respect server-controlled registration windows, interpreted in Asia/Kolkata.

## Architecture and conventions
- React 19 + strict TypeScript + Vite SPA; React Router routes/guards in src/App.tsx and src/components/auth/RouteGuards.tsx.
- AuthContext owns session, profile, admin, team, notifications, and Realtime refresh state. Use src/services/api.ts for Supabase operations and src/lib/supabase.ts for client creation.
- Forms use React Hook Form and Zod. Keep validation/constants/types aligned across src/lib/validation.ts, src/config/constants.ts, src/types/database.ts, and SQL.
- PostgreSQL RLS, constraints, and transactional SECURITY DEFINER RPCs enforce authorization and business rules. Client guards are UX, not security boundaries.
- Review all numbered migrations in order, including replacements and function overloads. Add future migrations rather than rewriting applied history. Do not assume README setup examples match the schema.
- Public content has local fallbacks in src/data/problems.ts; database settings and active flags must remain authoritative when available.
- Vercel builds dist with npm run build; vercel.json rewrites SPA routes to index.html.

## Security
- Never print/commit credentials, OAuth secrets, tokens, database passwords, or private student records. Keep .env*, .vercel, and supabase/.temp private; .env.example is the tracked public template.
- Frontend accepts VITE_SUPABASE_URL and a public anon/publishable key only; never expose service_role or privileged database access through VITE_*.
- Preserve email-domain enforcement in both client and database, RLS isolation, explicit RPC access checks, safe search_path, and least-privilege grants.
- Migration 009 explicitly whitelists RPC/table grants and hardens postgres defaults. Future app objects need explicit least-privilege grants; do not create them as supabase_admin. Sensitive RPCs must reject null identities independently of ACLs; use the private verified-caller guards and qualified references. Keep is_admin/is_registration_open available for legitimate public reference RLS.
- Both profile completion signatures must share roster ownership checks (migration 007 makes the legacy signature delegate). Never describe syntax validation alone as proof of student identity.
- My Team is the complete registration workspace; /register redirects there. Draft deletion uses cancelled status while preserving history, releasing members and notifying affected users. Do not delete registered teams directly.

## Design identity
- Preserve Instrument Serif and Plus Jakarta Sans, sky-blue gradients, golden-yellow primary actions, clouds/flight motifs, domain-colored problem cards, and Mission Control portal styling.
- Extend existing components and src/styles/landing.css / platform.css; keep public and authenticated experiences consistent.
- Preserve desktop composition while adapting mobile layouts. Use FloatingPanel for collision-aware nonmodal menus, WorkspaceDialog for confirmation flows, and useDialogViewport for keyboard-aware dialogs. Never mask layout errors with global horizontal overflow hiding.
- Browser responsiveness checks include 320–1600 px widths and phone landscape sizes. Keep fixtures synthetic; do not weaken OAuth or RLS to obtain screenshots.

## Development and verification
- npm run dev (port 5173); npm run preview for built assets.
- npm run typecheck; npm run lint; npm test; npm run build.
- npm run test:db runs a disposable local PostgreSQL cluster (requires PostgreSQL binaries and Python 3); never point it at production. npm run test:browser runs Playwright with synthetic sessions/API fixtures at desktop, tablet and mobile sizes.
- Regression suites cover components, API errors, state invalidation, SQL permissions/operations and database races. Fixture browser tests do not verify live Google OAuth, hosted Realtime, or deployed RLS; report that distinction explicitly.
