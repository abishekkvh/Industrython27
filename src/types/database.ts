export type ProblemDomain =
  | 'Civil'
  | 'Mechanical'
  | 'ECE'
  | 'EEE'
  | 'Biomedical'
  | 'Biotechnology'
  | 'CSE / IT / AI / DS';

export interface ProblemStatement {
  id: number;
  domain: ProblemDomain;
  page?: string;
  title: string;
  context: string;
  challenge: string;
  demo: string;
  mix: string;
  is_active?: boolean;
}

export interface EvalCriterion {
  id: string;
  name: string;
  weight: number;
  color: string;
  focus: string;
  top: boolean;
}

export type StudyYear = 1 | 2 | 3;

export interface AcademicDepartment {
  code: string;
  name: string;
  is_active: boolean;
}

export interface AcademicSection {
  code: string;
  label: string;
  is_active: boolean;
}

export interface StudentProfile {
  id: string;
  email: string;
  full_name: string;
  roll_number: string;
  department_code: string;
  section_code: string;
  year_of_study: StudyYear;
  roster_verified: boolean;
  is_suspended: boolean;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export type TeamStatus = 'draft' | 'registered' | 'cancelled';

export interface Team {
  id: string;
  team_code: string;
  team_name: string;
  leader_id: string;
  selected_ps_id: number | null;
  status: TeamStatus;
  declaration_accepted_at: string | null;
  registered_at: string | null;
  gform_submitted?: boolean;
  gform_submitted_at?: string | null;
  gform_submitted_by_email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeamMemberView {
  is_suspended?: boolean;
  id: string;
  team_id: string;
  student_id: string;
  role: 'leader' | 'member';
  joined_at: string;
  full_name: string;
  roll_number: string;
  email: string;
  department_code: string;
  section_code: string;
  year_of_study: StudyYear;
  avatar_url?: string | null;
}

export type InvitationStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export interface TeamInvitationView {
  id: string;
  team_id: string;
  team_code?: string;
  team_name?: string;
  leader_name?: string;
  invited_by: string;
  invited_student_id: string;
  invited_roll_number: string;
  invited_student_name?: string;
  invited_department?: string;
  invited_year?: StudyYear;
  status: InvitationStatus;
  created_at: string;
  responded_at: string | null;
}

export interface InviteePreview {
  student_id: string;
  full_name: string;
  roll_number: string;
  department_code: string;
  section_code: string;
  year_of_study: StudyYear;
  already_in_team: boolean;
}

export type ChangeRequestType =
  | 'team_name'
  | 'member_replacement'
  | 'leadership_change'
  | 'problem_statement'
  | 'cancellation';

export type ChangeRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ChangeRequest {
  id: string;
  team_id: string;
  team_code?: string;
  team_name?: string;
  requested_by: string;
  requester_name?: string;
  request_type: ChangeRequestType;
  payload: Record<string, unknown>;
  reason: string;
  status: ChangeRequestStatus;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface EventSettings {
  id: number;
  event_name: string;
  event_date: string;
  registration_enabled: boolean;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  site_views?: number;
  updated_at: string;
}

export interface OfficialResource {
  id: string;
  resource_key: 'guidelines_pdf' | 'template_pptx';
  format_label: string;
  title: string;
  description: string;
  storage_path: string | null;
  public_url: string | null;
  filename: string;
  is_active: boolean;
  updated_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_role: 'student' | 'admin' | 'system';
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export type NotificationType =
  | 'invitation_received'
  | 'invitation_accepted'
  | 'invitation_declined'
  | 'invitation_cancelled'
  | 'membership_removed'
  | 'registration_completed'
  | 'change_request_submitted'
  | 'change_request_reviewed';

export interface AppNotification {
  id: string;
  recipient_id: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface AdminProfile {
  full_name: string;
  designation: string | null;
  qualification: string | null;
  experience: string | null;
  phone: string | null;
  role: 'super_admin' | 'organizer';
}

export interface CoordinatorRecord {
  email: string;
  full_name: string;
  designation: string | null;
  qualification: string | null;
  experience: string | null;
  phone: string | null;
  role: 'super_admin' | 'organizer';
  is_active: boolean;
  user_id: string | null;
  student_roll_number: string | null;
  created_at: string;
}
