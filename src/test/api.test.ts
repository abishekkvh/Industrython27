import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ result: { data: null as unknown, error: null as unknown }, failures: new Map<string, unknown>() }));
vi.mock('../lib/supabase', () => {
  const query = (name: string) => {
    const result = () => ({ ...mock.result, error: mock.failures.get(name) ?? mock.result.error });
    const chain: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'order', 'limit', 'upsert']) chain[method] = () => chain;
    chain.single = chain.maybeSingle = () => Promise.resolve(result());
    chain.then = (resolve: (r: unknown) => void) => Promise.resolve(result()).then(resolve);
    return chain;
  };
  const client = { from: query, rpc: (name: string) => Promise.resolve({ ...mock.result, data: name === 'get_my_incoming_invitations' ? [] : mock.result.data, error: mock.failures.get(name) ?? mock.result.error }), auth: { signOut: () => Promise.resolve(mock.result) } };
  return { supabase: client, requireSupabase: () => client, isSupabaseConfigured: true };
});
import * as api from '../services/api';
beforeEach(() => { mock.result = { data: null, error: null }; mock.failures.clear(); });
describe('database read errors versus empty states', () => {
  const reads = [api.fetchEventSettings, api.fetchDepartments, api.fetchSections, api.fetchProblemStatements, api.fetchOfficialResources, () => api.fetchMyProfile('u1'), () => api.checkIsAdmin('u1'), () => api.fetchMyNotifications('u1')];
  it.each(reads.map((read, i) => [i, read] as const))('propagates read failure %s', async (_i, read) => {
    const error = { message: 'Database unavailable' }; mock.result.error = error;
    await expect(read()).rejects.toEqual(error);
  });
  it('preserves genuine empty public collections instead of resurrecting defaults', async () => {
    mock.result.data = [];
    for (const read of [api.fetchDepartments, api.fetchSections, api.fetchProblemStatements, api.fetchOfficialResources]) expect(await read()).toEqual([]);
  });
  it('remaps legacy local resource URLs to the current public/resources paths', async () => {
    mock.result.data = [
      { id: 'guidelines-pdf', resource_key: 'guidelines_pdf', format_label: 'DOCX', title: 'Old', description: 'Old', storage_path: null, public_url: '/resources/Industrython_2027_Idea_Submission_Template.docx', filename: 'Industrython_2027_Idea_Submission_Template.docx', is_active: true, updated_at: '' },
    ];
    const [resource] = await api.fetchOfficialResources();
    expect(resource.public_url).toBe('/resources/TECHSPRINT_2027_Idea_Submission_Template.docx');
    expect(resource.filename).toBe('TECHSPRINT_2027_Idea_Submission_Template.docx');
  });
  it('allows genuine missing profile and no admin role', async () => {
    expect(await api.fetchMyProfile('u1')).toBeNull(); expect(await api.checkIsAdmin('u1')).toBe(false);
  });
  it.each(['get_my_incoming_invitations', 'team_members', 'teams', 'get_team_invitations_with_details', 'post_registration_change_requests'])('rejects partial team bundles when %s fails', async name => {
    mock.result.data = { team_id: 't1' }; mock.failures.set(name, { message: 'Partial read failed' });
    await expect(api.fetchMyTeamBundle('u1')).rejects.toEqual({ message: 'Partial read failed' });
  });
  it.each(['student_profiles', 'teams', 'team_members', 'post_registration_change_requests', 'audit_logs', 'event_settings', 'official_resources', 'problem_statements'])('rejects partial admin snapshots when %s fails', async name => {
    mock.result.data = []; mock.failures.set(name, { message: 'Admin read failed' });
    await expect(api.fetchAdminSnapshot()).rejects.toEqual({ message: 'Admin read failed' });
  });
  it('propagates logout failure', async () => { mock.result.error = { message: 'Sign out failed' }; await expect(api.signOutUser()).rejects.toEqual(mock.result.error); });
  it('hydrates workspace from single get_my_workspace_bootstrap RPC when available', async () => {
    mock.result.data = {
      settings: { id: 1, event_name: 'TechSprint', event_date: '2027-02-25', registration_enabled: true, registration_opens_at: null, registration_closes_at: null, updated_at: '' },
      profile: { id: 'u1', roll_number: '24BCS161' },
      is_admin: true,
      team: { id: 't1', team_name: 'Sky Crew' },
      members: [],
      team_invitations: [],
      incoming_invitations: [],
      change_requests: [],
      notifications: [],
    };
    const boot = await api.fetchMyWorkspaceBootstrap('u1');
    expect(boot.isAdmin).toBe(true);
    expect(boot.team?.team_name).toBe('Sky Crew');
    expect(boot.profile?.roll_number).toBe('24BCS161');
  });
  it('falls back to parallel queries when get_my_workspace_bootstrap returns PGRST202', async () => {
    mock.failures.set('get_my_workspace_bootstrap', { code: 'PGRST202', message: 'Could not find function' });
    mock.result.data = null;
    const boot = await api.fetchMyWorkspaceBootstrap('u1');
    expect(boot.isAdmin).toBe(false);
    expect(boot.team).toBeNull();
    expect(boot.notifications).toEqual([]);
  });
});
