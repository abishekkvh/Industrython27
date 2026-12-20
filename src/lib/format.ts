import { EVENT_INFO } from '../config/constants';
import type { EventSettings, ProblemStatement, StudyYear, Team, TeamMemberView } from '../types/database';

export function formatStudyYear(
  year: StudyYear | number | null | undefined,
  style: 'long' | 'short' = 'long'
): string {
  const label = year === 1 ? '1st' : year === 3 ? '3rd' : '2nd';
  return style === 'short' ? label : `${label} Year`;
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  let raw = '';
  if (err instanceof Error) {
    raw = err.message;
  } else if (typeof err === 'object' && err !== null && 'message' in err) {
    raw = String((err as { message: unknown }).message ?? '');
  } else if (typeof err === 'string') {
    raw = err;
  }

  const msg = raw.trim();
  if (!msg) return fallback;

  if (
    msg.includes('uq_active_team_name_ci') ||
    msg.includes('teams_team_name') ||
    (msg.toLowerCase().includes('unique constraint') && msg.toLowerCase().includes('team_name'))
  ) {
    return 'A team with this name already exists. Please choose a different team name.';
  }
  if (msg.includes('student_profiles_roll_number')) {
    return 'This roll number is already registered with another student account.';
  }
  if (
    msg.includes('uq_pending_invite_per_team_student') ||
    msg.includes('team_invitations_team_id_invited_student_id')
  ) {
    return 'This student already has a pending invitation from your team.';
  }
  if (msg.toLowerCase().includes('permission denied for table')) {
    return 'Your session expired or lacks permission. Please sign in again.';
  }
  return msg;
}

export function formatISTDateTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Not configured';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: EVENT_INFO.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatISTDateTime(isoString);
}

/**
 * Converts an ISO timestamp into "YYYY-MM-DDTHH:mm" in Asia/Kolkata for <input type="datetime-local">.
 */
export function toISTDateTimeLocal(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT_INFO.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/**
 * Converts a "YYYY-MM-DDTHH:mm" Asia/Kolkata picker value to an ISO-8601 string with +05:30 offset.
 */
export function fromISTDateTimeLocal(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const isoCandidate = `${trimmed}:00+05:30`;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function isRegistrationWindowOpen(settings: EventSettings | null): {
  open: boolean;
  reason: string;
} {
  if (!settings || !settings.registration_enabled) {
    return {
      open: false,
      reason: 'Registration is currently closed by the organizers.',
    };
  }
  const now = Date.now();
  if (settings.registration_opens_at) {
    const opens = new Date(settings.registration_opens_at).getTime();
    if (!Number.isNaN(opens) && now < opens) {
      return {
        open: false,
        reason: `Registration opens on ${formatISTDateTime(settings.registration_opens_at)} IST.`,
      };
    }
  }
  if (settings.registration_closes_at) {
    const closes = new Date(settings.registration_closes_at).getTime();
    if (!Number.isNaN(closes) && now > closes) {
      return {
        open: false,
        reason: `Registration closed on ${formatISTDateTime(settings.registration_closes_at)} IST.`,
      };
    }
  }
  return { open: true, reason: 'Registration is open.' };
}

export function formatDemoPreview(demo: string): { primary: string; short: string } {
  const primary = demo.split(';')[0].trim();
  const parts = primary.split(',').map((s) => s.trim());
  let short = parts[0];
  if (short.length < 18 && parts[1]) {
    short = `${parts[0]} / ${parts[1]}`;
  }
  if (short.length > 36) {
    short = short.split(' or ')[0].trim();
  }
  return { primary, short };
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadRegistrationConfirmation(
  team: Team,
  members: TeamMemberView[],
  problem: ProblemStatement | null
): void {
  const lines = [
    '============================================================',
    '              Mepco TechSprint - REGISTRATION               ',
    '     Mepco Schlenk Engineering College (Autonomous)         ',
    '============================================================',
    '',
    `Team ID         : ${team.team_code}`,
    `Team Name       : ${team.team_name}`,
    `Status          : ${team.status.toUpperCase()}`,
    `Registered At   : ${formatISTDateTime(team.registered_at)} IST`,
    `Event Date      : ${EVENT_INFO.eventDateLabel}`,
    '',
    'Selected Problem Statement:',
    problem
      ? `  #${String(problem.id).padStart(2, '0')} [${problem.domain}] - ${problem.title}`
      : '  Not selected',
    '',
    `Confirmed Team Members (${members.length}):`,
    ...members.map(
      (m, i) =>
        `  ${i + 1}. ${m.full_name} (${m.roll_number}) | ${m.department_code}-${m.section_code} | Year ${m.year_of_study} | ${m.role.toUpperCase()} | ${m.email}`
    ),
    '',
    '============================================================',
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${team.team_code}-Registration-Confirmation.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
