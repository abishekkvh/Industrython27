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
- Review migrations 001–006 in order, including replacements and function overloads. Add future migrations rather than rewriting applied history. Do not assume README setup examples match the schema.
- Public content has local fallbacks in src/data/problems.ts; database settings and active flags must remain authoritative when available.
- Vercel builds dist with npm run build; vercel.json rewrites SPA routes to index.html.

## Security
- Never print/commit credentials, OAuth secrets, tokens, database passwords, or private student records. Keep .env*, .vercel, and supabase/.temp private; .env.example is the tracked public template.
- Frontend accepts VITE_SUPABASE_URL and a public anon/publishable key only; never expose service_role or privileged database access through VITE_*.
- Preserve email-domain enforcement in both client and database, RLS isolation, explicit RPC access checks, safe search_path, and least-privilege grants.
- Roster ownership enforcement needs attention: migration 005 adds a stricter five-argument profile RPC but retains the older four-argument overload. Do not describe syntax validation alone as proof of student identity.

## Design identity
- Preserve Instrument Serif and Plus Jakarta Sans, sky-blue gradients, golden-yellow primary actions, clouds/flight motifs, domain-colored problem cards, and Mission Control portal styling.
- Extend existing components and src/styles/landing.css / platform.css; keep public and authenticated experiences consistent.

## Development and verification
- npm run dev (port 5173); npm run preview for built assets.
- npm run typecheck; npm run lint; npm test; npm run build.
- Existing tests cover validation, landing, and Mission Control components; they do not verify live OAuth, RLS, concurrency, or registration flows. Use appropriate isolated verification for backend changes.
