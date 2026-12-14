import { createClient } from 'npm:@supabase/supabase-js@2';

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedSecret = Deno.env.get('GFORM_WEBHOOK_SECRET') ?? '';
  const providedSecret = req.headers.get('x-gform-webhook-secret') ?? '';
  if (!expectedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const teamCode = String(payload.team_code ?? '').trim().toUpperCase();
  const submitterEmail = String(payload.submitter_email ?? '').trim().toLowerCase();

  if (!teamCode) {
    return jsonResponse({ error: 'team_code is required' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server configuration' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: team, error: teamError } = await adminClient
    .from('teams')
    .select('id, team_code, status, leader_id')
    .eq('team_code', teamCode)
    .maybeSingle();

  if (teamError) {
    return jsonResponse({ error: teamError.message }, 500);
  }
  if (!team) {
    return jsonResponse({ error: `Team ${teamCode} not found` }, 404);
  }
  if (team.status !== 'registered') {
    return jsonResponse({ error: `Team ${teamCode} is ${team.status}, not registered` }, 409);
  }

  const { data: leader, error: leaderError } = await adminClient
    .from('student_profiles')
    .select('id, email')
    .eq('id', team.leader_id)
    .maybeSingle();

  if (leaderError) {
    return jsonResponse({ error: leaderError.message }, 500);
  }

  const leaderEmail = String(leader?.email ?? '').trim().toLowerCase();
  if (submitterEmail && leaderEmail && submitterEmail !== leaderEmail) {
    return jsonResponse(
      { error: 'Submitter email does not match registered Team Leader.' },
      403
    );
  }

  const nowIso = new Date().toISOString();
  const recordedEmail = submitterEmail || leaderEmail || null;

  const { error: updateError } = await adminClient
    .from('teams')
    .update({
      gform_submitted: true,
      gform_submitted_at: nowIso,
      gform_submitted_by_email: recordedEmail,
      updated_at: nowIso,
    })
    .eq('id', team.id);

  if (updateError) {
    return jsonResponse({ error: updateError.message }, 500);
  }

  await adminClient.from('audit_logs').insert({
    actor_id: null,
    actor_role: 'system',
    action: 'team_gform_submitted',
    entity_type: 'team',
    entity_id: team.id,
    details: {
      team_code: team.team_code,
      submitter_email: recordedEmail,
    },
  });

  return jsonResponse({
    ok: true,
    team_code: team.team_code,
    gform_submitted: true,
    gform_submitted_at: nowIso,
    gform_submitted_by_email: recordedEmail,
  });
});
