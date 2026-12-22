import { ALL_PROBLEMS, DEFAULT_RESOURCES } from '../data/problems';
import { DEFAULT_DEPARTMENTS, DEFAULT_SECTIONS } from '../config/constants';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import { normalizeRollNumber } from '../lib/validation';
import type {
  AcademicDepartment,
  AcademicSection,
  AdminProfile,
  AppNotification,
  AuditLogEntry,
  ChangeRequest,
  ChangeRequestType,
  CoordinatorRecord,
  EventSettings,
  InviteePreview,
  OfficialResource,
  ProblemStatement,
  StudentProfile,
  StudyYear,
  Team,
  TeamInvitationView,
  TeamMemberView,
} from '../types/database';

export async function fetchEventSettings(): Promise<EventSettings | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('event_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw error;
  return data as EventSettings | null;
}

export async function recordSiteView(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('record_site_view');
  if (error) throw error;
}

export async function fetchDepartments(): Promise<AcademicDepartment[]> {
  if (!supabase) return DEFAULT_DEPARTMENTS;
  const { data, error } = await supabase
    .from('academic_departments')
    .select('code, name, is_active')
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return (data as AcademicDepartment[]) ?? [];
}

export async function fetchSections(): Promise<AcademicSection[]> {
  if (!supabase) return DEFAULT_SECTIONS;
  const { data, error } = await supabase
    .from('academic_sections')
    .select('code, label, is_active')
    .eq('is_active', true)
    .order('code');
  if (error) throw error;
  return (data as AcademicSection[]) ?? [];
}

export async function fetchProblemStatements(): Promise<ProblemStatement[]> {
  if (!supabase) return ALL_PROBLEMS;
  const { data, error } = await supabase
    .from('problem_statements')
    .select('*')
    .order('id');
  if (error) throw error;
  return (data as ProblemStatement[]) ?? [];
}

const LEGACY_LOCAL_RESOURCE_URLS = new Set([
  '/resources/Industrython_2027_Idea_Submission_Template.docx',
]);

export async function fetchOfficialResources(): Promise<OfficialResource[]> {
  if (!supabase) return DEFAULT_RESOURCES;
  const { data, error } = await supabase
    .from('official_resources')
    .select('*')
    .eq('is_active', true)
    .order('id');
  if (error) throw error;
  return ((data as OfficialResource[]) ?? []).map((row) => {
    const fallback = DEFAULT_RESOURCES.find((d) => d.resource_key === row.resource_key);
    const hasStaleLocalUrl = Boolean(row.public_url && LEGACY_LOCAL_RESOURCE_URLS.has(row.public_url));
    if ((!row.public_url || hasStaleLocalUrl) && fallback) {
      return {
        ...row,
        format_label: fallback.format_label,
        title: fallback.title,
        description: fallback.description,
        public_url: fallback.public_url,
        filename: fallback.filename,
      };
    }
    return row;
  });
}

export async function signInWithGoogle(): Promise<void> {
  const client = requireSupabase();
  const redirectTo = `${window.location.origin}/dashboard`;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
        hd: 'mepcoeng.ac.in',
      },
    },
  });
  if (error) throw error;
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function fetchMyProfile(userId: string): Promise<StudentProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('student_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as StudentProfile | null;
}

export async function checkIsAdmin(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function completeStudentProfile(payload: {
  full_name: string;
  roll_number: string;
  department_code: string;
  section_code: string;
  avatar_url?: string | null;
}): Promise<StudentProfile> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('complete_student_profile', {
    p_full_name: payload.full_name.trim(),
    p_roll_number: normalizeRollNumber(payload.roll_number),
    p_department_code: payload.department_code,
    p_section_code: payload.section_code,
    p_avatar_url: payload.avatar_url ?? null,
  });
  if (error) throw error;
  return data as StudentProfile;
}

export async function fetchMyTeamBundle(userId: string): Promise<{
  team: Team | null;
  members: TeamMemberView[];
  teamInvitations: TeamInvitationView[];
  incomingInvitations: TeamInvitationView[];
  changeRequests: ChangeRequest[];
}> {
  if (!supabase || !isSupabaseConfigured) {
    return {
      team: null,
      members: [],
      teamInvitations: [],
      incomingInvitations: [],
      changeRequests: [],
    };
  }

  // Run incoming invitations + active membership check in parallel to eliminate sequential round-trip
  const [{ data: incomingRpc, error: incomingError }, { data: myMembership, error: membershipError }] =
    await Promise.all([
      supabase.rpc('get_my_incoming_invitations'),
      supabase.from('team_members').select('team_id').eq('student_id', userId).maybeSingle(),
    ]);

  if (incomingError) throw incomingError;
  if (membershipError) throw membershipError;

  const incomingInvitations: TeamInvitationView[] = ((incomingRpc as TeamInvitationView[]) ?? []).map(
    (row) => ({
      ...row,
      responded_at: row.responded_at ?? null,
    })
  );

  if (!myMembership?.team_id) {
    return {
      team: null,
      members: [],
      teamInvitations: [],
      incomingInvitations,
      changeRequests: [],
    };
  }

  const teamId = String(myMembership.team_id);

  const [{ data: teamData, error: teamError }, { data: membersRaw, error: membersError }, { data: sentInvRaw, error: invitationsError }, { data: reqRaw, error: requestsError }] =
    await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase
        .from('team_members')
        .select(
          'id, team_id, student_id, role, joined_at, student_profiles:student_id(full_name, roll_number, email, department_code, section_code, year_of_study, avatar_url, is_suspended)'
        )
        .eq('team_id', teamId)
        .order('role', { ascending: true })
        .order('joined_at', { ascending: true }),
      supabase.rpc('get_team_invitations_with_details', { p_team_id: teamId }),
      supabase
        .from('post_registration_change_requests')
        .select('*')
        .eq('team_id', teamId)
        .order('created_at', { ascending: false }),
    ]);

  for (const error of [teamError, membersError, invitationsError, requestsError]) {
    if (error) throw error;
  }

  const members: TeamMemberView[] = (membersRaw ?? []).map((row: Record<string, unknown>) => {
    const sp = (row.student_profiles as Record<string, unknown>) || {};
    return {
      id: String(row.id),
      team_id: String(row.team_id),
      student_id: String(row.student_id),
      role: row.role as 'leader' | 'member',
      joined_at: String(row.joined_at),
      full_name: String(sp.full_name ?? ''),
      roll_number: String(sp.roll_number ?? ''),
      email: String(sp.email ?? ''),
      department_code: String(sp.department_code ?? ''),
      section_code: String(sp.section_code ?? ''),
      year_of_study: (sp.year_of_study as StudyYear) ?? 2,
      is_suspended: sp.is_suspended === true,
      avatar_url: sp.avatar_url ? String(sp.avatar_url) : null,
    };
  });

  return {
    team: (teamData as Team) ?? null,
    members,
    teamInvitations: (sentInvRaw as TeamInvitationView[]) ?? [],
    incomingInvitations,
    changeRequests: (reqRaw as ChangeRequest[]) ?? [],
  };
}

export async function createTeam(teamName: string): Promise<Team> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_team', { p_team_name: teamName.trim() });
  if (error) throw error;
  return data as Team;
}

export async function lookupStudentByRoll(rollNumber: string): Promise<InviteePreview | null> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('lookup_student_by_roll', {
    p_roll_number: normalizeRollNumber(rollNumber),
  });
  if (error) throw error;
  const rows = (data as InviteePreview[]) ?? [];
  return rows[0] ?? null;
}

export async function sendTeamInvitation(teamId: string, rollNumber: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('send_team_invitation', {
    p_team_id: teamId,
    p_roll_number: normalizeRollNumber(rollNumber),
  });
  if (error) throw error;
}

export async function respondTeamInvitation(invitationId: string, accept: boolean): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('respond_team_invitation', {
    p_invitation_id: invitationId,
    p_accept: accept,
  });
  if (error) throw error;
}

export async function cancelTeamInvitation(invitationId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('cancel_team_invitation', {
    p_invitation_id: invitationId,
  });
  if (error) throw error;
}

export async function removeTeamMember(teamId: string, memberStudentId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('remove_team_member', {
    p_team_id: teamId,
    p_member_student_id: memberStudentId,
  });
  if (error) throw error;
}

export async function leaveTeam(teamId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('leave_team', { p_team_id: teamId });
  if (error) throw error;
}

export async function transferLeadership(teamId: string, newLeaderId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('transfer_team_leadership', {
    p_team_id: teamId,
    p_new_leader_id: newLeaderId,
  });
  if (error) throw error;
}

export async function selectTeamProblemStatement(teamId: string, psId: number): Promise<Team> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('select_team_problem_statement', {
    p_team_id: teamId,
    p_ps_id: psId,
  });
  if (error) throw error;
  return data as Team;
}

export async function submitFinalRegistration(
  teamId: string,
  declarationText: string,
  cancelPendingInvites: boolean
): Promise<Team> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_final_registration', {
    p_team_id: teamId,
    p_declaration_text: declarationText,
    p_cancel_pending_invites: cancelPendingInvites,
  });
  if (error) throw error;
  return data as Team;
}

export async function fetchMyNotifications(userId: string): Promise<AppNotification[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data as AppNotification[]) ?? [];
}

export interface WorkspaceBootstrap {
  settings: EventSettings | null;
  profile: StudentProfile | null;
  isAdmin: boolean;
  adminProfile: AdminProfile | null;
  team: Team | null;
  members: TeamMemberView[];
  teamInvitations: TeamInvitationView[];
  incomingInvitations: TeamInvitationView[];
  changeRequests: ChangeRequest[];
  notifications: AppNotification[];
}

function isMissingBootstrapRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  const msg = 'message' in error ? String((error as { message?: unknown }).message ?? '') : '';
  return code === 'PGRST202' || /get_my_workspace_bootstrap/i.test(msg);
}

/**
 * Fetches all authenticated workspace state in a single PostgreSQL RPC round-trip,
 * automatically falling back to parallel table queries if migration 020 is pending.
 */
export async function fetchMyWorkspaceBootstrap(userId: string): Promise<WorkspaceBootstrap> {
  if (!supabase || !isSupabaseConfigured) {
    return {
      settings: null,
      profile: null,
      isAdmin: false,
      adminProfile: null,
      team: null,
      members: [],
      teamInvitations: [],
      incomingInvitations: [],
      changeRequests: [],
      notifications: [],
    };
  }

  const { data, error } = await supabase.rpc('get_my_workspace_bootstrap');
  if (!error && data && typeof data === 'object') {
    const payload = data as Record<string, unknown>;
    return {
      settings: (payload.settings as EventSettings | null) ?? null,
      profile: (payload.profile as StudentProfile | null) ?? null,
      isAdmin: payload.is_admin === true,
      adminProfile: (payload.admin_profile as AdminProfile | null) ?? null,
      team: (payload.team as Team | null) ?? null,
      members: (payload.members as TeamMemberView[]) ?? [],
      teamInvitations: (payload.team_invitations as TeamInvitationView[]) ?? [],
      incomingInvitations: ((payload.incoming_invitations as TeamInvitationView[]) ?? []).map((row) => ({
        ...row,
        responded_at: row.responded_at ?? null,
      })),
      changeRequests: (payload.change_requests as ChangeRequest[]) ?? [],
      notifications: (payload.notifications as AppNotification[]) ?? [],
    };
  }

  if (error && !isMissingBootstrapRpcError(error)) {
    throw error;
  }

  const [settings, profile, isAdmin, bundle, notifications] = await Promise.all([
    fetchEventSettings(),
    fetchMyProfile(userId),
    checkIsAdmin(userId),
    fetchMyTeamBundle(userId),
    fetchMyNotifications(userId),
  ]);

  return {
    settings,
    profile,
    isAdmin,
    adminProfile: null,
    team: bundle.team,
    members: bundle.members,
    teamInvitations: bundle.teamInvitations,
    incomingInvitations: bundle.incomingInvitations,
    changeRequests: bundle.changeRequests,
    notifications,
  };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('mark_all_notifications_read');
  if (error) throw error;
}

export async function submitChangeRequest(
  teamId: string,
  requestType: ChangeRequestType,
  payload: Record<string, unknown>,
  reason: string
): Promise<ChangeRequest> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_change_request', {
    p_team_id: teamId,
    p_request_type: requestType,
    p_payload: payload,
    p_reason: reason,
  });
  if (error) throw error;
  return data as ChangeRequest;
}

// =========================================================
// ADMIN API SERVICES
// =========================================================
export async function fetchAdminSnapshot(): Promise<{
  students: StudentProfile[];
  teams: (Team & { member_count: number })[];
  memberships: TeamMemberView[];
  changeRequests: ChangeRequest[];
  auditLogs: AuditLogEntry[];
  settings: EventSettings | null;
  resources: OfficialResource[];
  problems: ProblemStatement[];
}> {
  const client = requireSupabase();

  const [
    { data: students, error: studentsError },
    { data: teams, error: teamsError },
    { data: membershipsRaw, error: membershipsRawError },
    { data: changeRequests, error: changeRequestsError },
    { data: auditLogs, error: auditLogsError },
    settings,
    resources,
    problems,
  ] = await Promise.all([
    client.from('student_profiles').select('*').order('created_at', { ascending: false }),
    client.from('teams').select('*').order('created_at', { ascending: false }),
    client
      .from('team_members')
      .select(
        'id, team_id, student_id, role, joined_at, student_profiles:student_id(full_name, roll_number, email, department_code, section_code, year_of_study)'
      ),
    client
      .from('post_registration_change_requests')
      .select('*, teams:team_id(team_code, team_name)')
      .order('created_at', { ascending: false }),
    client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    fetchEventSettings(),
    fetchOfficialResources(),
    fetchProblemStatements(),
  ]);

  for (const error of [studentsError, teamsError, membershipsRawError, changeRequestsError, auditLogsError]) {
    if (error) throw error;
  }

  if (!settings) throw new Error('Event settings are missing. Coordinator controls are unavailable.');

  const memberships: TeamMemberView[] = (membershipsRaw ?? []).map((row: Record<string, unknown>) => {
    const sp = (row.student_profiles as Record<string, unknown>) || {};
    return {
      id: String(row.id),
      team_id: String(row.team_id),
      student_id: String(row.student_id),
      role: row.role as 'leader' | 'member',
      joined_at: String(row.joined_at),
      full_name: String(sp.full_name ?? ''),
      roll_number: String(sp.roll_number ?? ''),
      email: String(sp.email ?? ''),
      department_code: String(sp.department_code ?? ''),
      section_code: String(sp.section_code ?? ''),
      year_of_study: (sp.year_of_study as StudyYear) ?? 2,
      is_suspended: sp.is_suspended === true,
      avatar_url: sp.avatar_url ? String(sp.avatar_url) : null,
    };
  });

  const counts = new Map<string, number>();
  memberships.forEach((m) => counts.set(m.team_id, (counts.get(m.team_id) ?? 0) + 1));

  const enrichedTeams = ((teams as Team[]) ?? [])
    .filter((t) => t.status !== 'cancelled')
    .map((t) => ({
      ...t,
      member_count: counts.get(t.id) ?? 0,
    }));

  const enrichedRequests = (changeRequests ?? []).map((r: Record<string, unknown>) => {
    const teamRel = r.teams as { team_code?: string; team_name?: string } | null;
    return {
      ...(r as unknown as ChangeRequest),
      team_code: teamRel?.team_code,
      team_name: teamRel?.team_name,
    };
  });

  return {
    students: (students as StudentProfile[]) ?? [],
    teams: enrichedTeams,
    memberships,
    changeRequests: enrichedRequests,
    auditLogs: (auditLogs as AuditLogEntry[]) ?? [],
    settings,
    resources,
    problems,
  };
}

export async function adminUpdateEventSettings(
  enabled: boolean,
  opensAt: string | null,
  closesAt: string | null
): Promise<EventSettings> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_update_event_settings', {
    p_registration_enabled: enabled,
    p_opens_at: opensAt || null,
    p_closes_at: closesAt || null,
  });
  if (error) throw error;
  return data as EventSettings;
}

export async function adminReviewChangeRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  adminNotes: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_review_change_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_admin_notes: adminNotes || null,
  });
  if (error) throw error;
}

export async function adminToggleProblemStatement(psId: number, isActive: boolean): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_toggle_problem_statement', {
    p_ps_id: psId,
    p_is_active: isActive,
  });
  if (error) throw error;
}

export async function adminSetStudentSuspended(studentId: string, suspended: boolean): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_set_student_suspended', {
    p_student_id: studentId,
    p_is_suspended: suspended,
  });
  if (error) throw error;
}

export async function adminSetTeamGFormStatus(
  teamId: string,
  submitted: boolean,
  submittedByEmail?: string | null
): Promise<Team> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_set_team_gform_status', {
    p_team_id: teamId,
    p_submitted: submitted,
    p_submitted_by_email: submittedByEmail ?? null,
  });
  if (error) throw error;
  return data as Team;
}

export async function adminUpdateResourceUrl(
  resourceKey: 'guidelines_pdf' | 'template_pptx',
  publicUrl: string,
  filename: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_update_resource', {
    p_resource_key: resourceKey,
    p_public_url: publicUrl,
    p_storage_path: null,
    p_filename: filename,
  });
  if (error) throw error;
}

export async function adminImportRosterRows(
  rows: {
    email: string;
    roll_number: string;
    full_name: string;
    department_code: string;
    section_code: string;
    year_of_study: StudyYear;
  }[]
): Promise<number> {
  const client = requireSupabase();
  const { error } = await client
    .from('student_eligibility_roster')
    .upsert(rows, { onConflict: 'email' });
  if (error) throw error;
  return rows.length;
}

export async function renameDraftTeam(teamId: string, teamName: string): Promise<void> {
  const { error } = await requireSupabase().rpc('rename_draft_team', { p_team_id: teamId, p_team_name: teamName });
  if (error) throw error;
}

export async function disbandDraftTeam(teamId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('disband_draft_team', { p_team_id: teamId });
  if (error) throw error;
}

export async function adminListCoordinators(): Promise<CoordinatorRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_coordinators');
  if (error) {
    if (error.code === 'PGRST202' || /admin_list_coordinators/i.test(error.message ?? '')) {
      return [];
    }
    throw error;
  }
  return (data as CoordinatorRecord[]) ?? [];
}

export async function adminGrantCoordinator(payload: {
  email: string;
  full_name: string;
  designation?: string;
  qualification?: string;
  experience?: string;
  phone?: string;
  role?: 'organizer' | 'super_admin';
}): Promise<{ email: string; full_name: string; status: 'active' | 'pending_login' }> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_grant_coordinator', {
    p_email: payload.email.trim().toLowerCase(),
    p_full_name: payload.full_name.trim(),
    p_designation: payload.designation?.trim() || null,
    p_qualification: payload.qualification?.trim() || null,
    p_experience: payload.experience?.trim() || null,
    p_phone: payload.phone?.trim() || null,
    p_role: payload.role ?? 'organizer',
  });
  if (error) throw error;
  return data as { email: string; full_name: string; status: 'active' | 'pending_login' };
}

export async function adminRevokeCoordinator(email: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_revoke_coordinator', {
    p_email: email.trim().toLowerCase(),
  });
  if (error) throw error;
}
