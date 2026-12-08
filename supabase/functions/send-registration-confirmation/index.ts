// Supabase Edge Function: send-registration-confirmation
// Invoked only after final registration succeeds; verifies caller membership
// and logs/dispatches idempotent confirmation without duplicating notifications.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { teamId } = await req.json();
    if (!teamId) {
      return new Response(JSON.stringify({ error: 'teamId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: team } = await adminClient
      .from('teams')
      .select('id, team_code, team_name, status, leader_id, registered_at')
      .eq('id', teamId)
      .single();

    if (!team || team.status !== 'registered' || team.leader_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Team not eligible for confirmation' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Idempotency check in audit_logs
    const { data: existingLog } = await adminClient
      .from('audit_logs')
      .select('id')
      .eq('action', 'registration_email_dispatched')
      .eq('entity_id', teamId)
      .maybeSingle();

    if (existingLog) {
      return new Response(JSON.stringify({ status: 'already_sent' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await adminClient.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'system',
      action: 'registration_email_dispatched',
      entity_type: 'team',
      entity_id: teamId,
      details: { team_code: team.team_code },
    });

    return new Response(
      JSON.stringify({ status: 'recorded', team_code: team.team_code }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
