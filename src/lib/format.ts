import { EVENT_INFO } from '../config/constants';
import type { EventSettings, ProblemStatement, Team, TeamMemberView } from '../types/database';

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
    '           MEPCO INDUSTRYTHON 2027 - REGISTRATION           ',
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
