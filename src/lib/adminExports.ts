import { DEFAULT_DEPARTMENTS, EVENT_INFO } from '../config/constants';
import type { ExcelCellStyle, ExcelDataMerge, ExcelSheet } from './excel';
import { formatISTDateTime, formatStudyYear } from './format';
import type {
  ProblemStatement,
  StudentProfile,
  Team,
  TeamMemberView,
  TeamStatus,
} from '../types/database';

export interface AdminExportData {
  students: StudentProfile[];
  teams: (Team & { member_count: number })[];
  memberships: TeamMemberView[];
  problems: ProblemStatement[];
  exportedAt?: Date;
}

const DEPARTMENT_NAME_MAP = new Map<string, string>(
  DEFAULT_DEPARTMENTS.map((dept) => [dept.code, dept.name])
);

const TEAM_STATUS_ORDER: Record<TeamStatus, number> = {
  registered: 0,
  draft: 1,
  cancelled: 2,
};

function getDepartmentFullName(deptCode: string | null | undefined): string {
  const normalized = (deptCode ?? '').trim().toUpperCase();
  if (!normalized) return '';
  return DEPARTMENT_NAME_MAP.get(normalized) ?? normalized;
}

function formatPsCode(psId: number | null | undefined): string {
  if (psId === null || psId === undefined) return '';
  return `#${String(psId).padStart(2, '0')}`;
}

function formatTeamRole(role: 'leader' | 'member' | undefined): string {
  if (role === 'leader') return 'Team Leader';
  if (role === 'member') return 'Member';
  return '';
}

function sortTeamMembers(members: TeamMemberView[]): TeamMemberView[] {
  return [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'leader' ? -1 : 1;
    return (a.roll_number ?? '').localeCompare(b.roll_number ?? '', undefined, { numeric: true });
  });
}

function groupMembershipsByTeam(memberships: TeamMemberView[]): Map<string, TeamMemberView[]> {
  const map = new Map<string, TeamMemberView[]>();
  for (const m of memberships) {
    const list = map.get(m.team_id);
    if (list) {
      list.push(m);
    } else {
      map.set(m.team_id, [m]);
    }
  }
  for (const [teamId, list] of map.entries()) {
    map.set(teamId, sortTeamMembers(list));
  }
  return map;
}

function buildProblemMap(problems: ProblemStatement[]): Map<number, ProblemStatement> {
  return new Map<number, ProblemStatement>(problems.map((p) => [p.id, p]));
}

export function buildTeamsWorkbookSheets(data: AdminExportData): ExcelSheet[] {
  const exportedAtIST = formatISTDateTime((data.exportedAt ?? new Date()).toISOString());
  const problemMap = buildProblemMap(data.problems);
  const membersByTeam = groupMembershipsByTeam(data.memberships);

  const sortedTeams = [...data.teams].sort((a, b) => {
    const orderDiff = TEAM_STATUS_ORDER[a.status] - TEAM_STATUS_ORDER[b.status];
    if (orderDiff !== 0) return orderDiff;
    return a.team_code.localeCompare(b.team_code);
  });

  const registeredTeams = sortedTeams.filter((t) => t.status === 'registered');
  const draftTeams = sortedTeams.filter((t) => t.status === 'draft');
  const cancelledTeams = sortedTeams.filter((t) => t.status === 'cancelled');

  // Sheet 1: Registered Teams (Visual grouped view with vertical merged cells per team)
  const groupedHeaders = [
    'S.No',
    'Team Code',
    'Team Name',
    'PS ID',
    'PS Domain',
    'Problem Statement',
    'Role',
    'Roll Number',
    'Participant Name',
    'Dept',
    'Department Full Name',
    'Sec',
    'Year',
    'Email',
  ];
  const groupedRows: (string | number | null)[][] = [];
  const groupedMerges: ExcelDataMerge[] = [];
  const groupedRowStyles: Record<number, ExcelCellStyle> = {};
  const groupedCellStyles: Record<string, ExcelCellStyle> = {};

  // Sheet 2: Certificate Roster (Flat 1-row-per-participant, zero merged data cells)
  const certHeaders = [
    'Cert S.No',
    'Participant Name',
    'Roll Number',
    'Dept Code',
    'Department Full Name',
    'Section',
    'Year',
    'Team Role',
    'Team Code',
    'Team Name',
    'PS ID',
    'PS Domain',
    'Problem Statement',
    'Email',
    'Registered At (IST)',
  ];
  const certRows: (string | number)[][] = [];
  const certRowStyles: Record<number, ExcelCellStyle> = {};
  const certCellStyles: Record<string, ExcelCellStyle> = {};

  let certSerial = 0;

  registeredTeams.forEach((team, teamIdx) => {
    const members = membersByTeam.get(team.id) ?? [];
    const ps = team.selected_ps_id ? problemMap.get(team.selected_ps_id) : undefined;
    const psCode = formatPsCode(team.selected_ps_id);
    const psDomain = ps?.domain ?? '';
    const psTitle = ps?.title ?? '';
    const regAt = formatISTDateTime(team.registered_at);
    const isAlt = teamIdx % 2 === 1;
    const rowBandStyle: ExcelCellStyle = isAlt ? 'bandAlt' : 'default';
    const mergedStyle: ExcelCellStyle = isAlt ? 'mergedGroupAlt' : 'mergedGroup';
    const centerStyle: ExcelCellStyle = isAlt ? 'centerAlt' : 'center';
    const badgeStyle: ExcelCellStyle = isAlt ? 'badgeBoldAlt' : 'badgeBold';

    if (members.length === 0) {
      const rIdx = groupedRows.length;
      groupedRows.push([
        teamIdx + 1,
        team.team_code,
        team.team_name,
        psCode,
        psDomain,
        psTitle,
        '',
        '',
        '(No confirmed members recorded)',
        '',
        '',
        '',
        '',
        '',
      ]);
      groupedRowStyles[rIdx] = rowBandStyle;
      return;
    }

    const startRow = groupedRows.length;
    members.forEach((m, memberOffset) => {
      const isFirst = memberOffset === 0;
      const rIdx = groupedRows.length;
      const deptCode = m.department_code ?? '';
      const deptName = getDepartmentFullName(deptCode);
      const yearLabel = formatStudyYear(m.year_of_study, 'long');
      const roleLabel = formatTeamRole(m.role);

      groupedRows.push([
        isFirst ? teamIdx + 1 : null,
        isFirst ? team.team_code : null,
        isFirst ? team.team_name : null,
        isFirst ? psCode : null,
        isFirst ? psDomain : null,
        isFirst ? psTitle : null,
        roleLabel,
        m.roll_number ?? '',
        m.full_name ?? '',
        deptCode,
        deptName,
        m.section_code ?? '',
        yearLabel,
        m.email ?? '',
      ]);

      groupedRowStyles[rIdx] = rowBandStyle;
      groupedCellStyles[`${rIdx}:0`] = badgeStyle;
      groupedCellStyles[`${rIdx}:1`] = badgeStyle;
      groupedCellStyles[`${rIdx}:2`] = mergedStyle;
      groupedCellStyles[`${rIdx}:3`] = badgeStyle;
      groupedCellStyles[`${rIdx}:4`] = mergedStyle;
      groupedCellStyles[`${rIdx}:5`] = mergedStyle;
      groupedCellStyles[`${rIdx}:6`] = m.role === 'leader' ? badgeStyle : centerStyle;
      groupedCellStyles[`${rIdx}:7`] = centerStyle;
      groupedCellStyles[`${rIdx}:9`] = centerStyle;
      groupedCellStyles[`${rIdx}:11`] = centerStyle;
      groupedCellStyles[`${rIdx}:12`] = centerStyle;

      // Also emit flat row into Certificate Roster
      const certIdx = certRows.length;
      certSerial += 1;
      const certAlt = certIdx % 2 === 1;
      const certBand: ExcelCellStyle = certAlt ? 'bandAlt' : 'default';
      const certCenter: ExcelCellStyle = certAlt ? 'centerAlt' : 'center';
      const certBadge: ExcelCellStyle = certAlt ? 'badgeBoldAlt' : 'badgeBold';

      certRows.push([
        certSerial,
        m.full_name ?? '',
        m.roll_number ?? '',
        deptCode,
        deptName,
        m.section_code ?? '',
        yearLabel,
        roleLabel,
        team.team_code,
        team.team_name,
        psCode,
        psDomain,
        psTitle,
        m.email ?? '',
        regAt,
      ]);
      certRowStyles[certIdx] = certBand;
      certCellStyles[`${certIdx}:0`] = certCenter;
      certCellStyles[`${certIdx}:2`] = certCenter;
      certCellStyles[`${certIdx}:3`] = certCenter;
      certCellStyles[`${certIdx}:5`] = certCenter;
      certCellStyles[`${certIdx}:6`] = certCenter;
      certCellStyles[`${certIdx}:7`] = m.role === 'leader' ? certBadge : certCenter;
      certCellStyles[`${certIdx}:8`] = certBadge;
      certCellStyles[`${certIdx}:10`] = certCenter;
    });

    const endRow = groupedRows.length - 1;
    if (endRow > startRow) {
      for (const colIdx of [0, 1, 2, 3, 4, 5]) {
        groupedMerges.push({ startRow, endRow, startCol: colIdx, endCol: colIdx });
      }
    }
  });

  if (groupedRows.length === 0) {
    groupedRows.push(['No registered teams yet.', ...Array(groupedHeaders.length - 1).fill(null)]);
    groupedMerges.push({ startRow: 0, endRow: 0, startCol: 0, endCol: groupedHeaders.length - 1 });
    groupedRowStyles[0] = 'sectionHeader';
  }

  // Sheet 3: All Teams Summary (All statuses: registered, draft, cancelled)
  const summaryHeaders = [
    'S.No',
    'Team Code',
    'Team Name',
    'Status',
    'Members',
    'PS ID',
    'PS Domain',
    'Problem Statement',
    'Leader Name',
    'Leader Roll',
    'Leader Dept',
    'Leader Email',
    'Created At (IST)',
    'Registered At (IST)',
  ];
  const summaryRowStyles: Record<number, ExcelCellStyle> = {};
  const summaryCellStyles: Record<string, ExcelCellStyle> = {};
  const summaryRows = sortedTeams.map((team, idx) => {
    const members = membersByTeam.get(team.id) ?? [];
    const leader = members.find((m) => m.role === 'leader') ?? members[0];
    const ps = team.selected_ps_id ? problemMap.get(team.selected_ps_id) : undefined;
    const isAlt = idx % 2 === 1;
    summaryRowStyles[idx] = isAlt ? 'bandAlt' : 'default';
    summaryCellStyles[`${idx}:0`] = isAlt ? 'centerAlt' : 'center';
    summaryCellStyles[`${idx}:1`] = isAlt ? 'badgeBoldAlt' : 'badgeBold';
    summaryCellStyles[`${idx}:3`] = isAlt ? 'centerAlt' : 'center';
    summaryCellStyles[`${idx}:4`] = isAlt ? 'centerAlt' : 'center';
    summaryCellStyles[`${idx}:5`] = isAlt ? 'centerAlt' : 'center';
    summaryCellStyles[`${idx}:9`] = isAlt ? 'centerAlt' : 'center';
    summaryCellStyles[`${idx}:10`] = isAlt ? 'centerAlt' : 'center';

    return [
      idx + 1,
      team.team_code,
      team.team_name,
      team.status.toUpperCase(),
      team.member_count,
      formatPsCode(team.selected_ps_id),
      ps?.domain ?? '',
      ps?.title ?? '',
      leader?.full_name ?? '',
      leader?.roll_number ?? '',
      leader?.department_code ?? '',
      leader?.email ?? '',
      formatISTDateTime(team.created_at),
      team.registered_at ? formatISTDateTime(team.registered_at) : 'Pending',
    ];
  });

  // Sheet 4: PS & Dept Summary
  const analyticsHeaders = [
    'Code / Dept',
    'Domain / Full Name',
    'Problem Statement Title',
    'Registered Teams / 1st Yr (MCA)',
    'Draft Teams / 2nd Yr',
    'Participants / 3rd Yr',
  ];
  const analyticsRows: (string | number | null)[][] = [];
  const analyticsMerges: ExcelDataMerge[] = [];
  const analyticsRowStyles: Record<number, ExcelCellStyle> = {};
  const analyticsCellStyles: Record<string, ExcelCellStyle> = {};

  const sortedProblems = [...data.problems].sort((a, b) => a.id - b.id);
  let totalPsRegTeams = 0;
  let totalPsDraftTeams = 0;
  let totalPsParticipants = 0;

  sortedProblems.forEach((ps, idx) => {
    const regForPs = registeredTeams.filter((t) => t.selected_ps_id === ps.id);
    const draftForPs = draftTeams.filter((t) => t.selected_ps_id === ps.id);
    const participantsForPs = regForPs.reduce((sum, t) => sum + t.member_count, 0);
    totalPsRegTeams += regForPs.length;
    totalPsDraftTeams += draftForPs.length;
    totalPsParticipants += participantsForPs;

    const rIdx = analyticsRows.length;
    const isAlt = idx % 2 === 1;
    analyticsRows.push([
      formatPsCode(ps.id),
      ps.domain,
      ps.title,
      regForPs.length,
      draftForPs.length,
      participantsForPs,
    ]);
    analyticsRowStyles[rIdx] = isAlt ? 'bandAlt' : 'default';
    analyticsCellStyles[`${rIdx}:0`] = isAlt ? 'badgeBoldAlt' : 'badgeBold';
    analyticsCellStyles[`${rIdx}:3`] = isAlt ? 'centerAlt' : 'center';
    analyticsCellStyles[`${rIdx}:4`] = isAlt ? 'centerAlt' : 'center';
    analyticsCellStyles[`${rIdx}:5`] = isAlt ? 'centerAlt' : 'center';
  });

  const psTotalIdx = analyticsRows.length;
  analyticsRows.push([
    'TOTAL',
    `${sortedProblems.length} Problem Statements`,
    'All Selected Statements (Registered & Draft)',
    totalPsRegTeams,
    totalPsDraftTeams,
    totalPsParticipants,
  ]);
  analyticsRowStyles[psTotalIdx] = 'totalRow';

  // Blank separator row + merged section header + sub-header for Department Breakdown
  analyticsRows.push([null, null, null, null, null, null]);
  const deptSectionIdx = analyticsRows.length;
  analyticsRows.push([
    'DEPARTMENT & YEAR BREAKDOWN (CONFIRMED PARTICIPANTS IN REGISTERED TEAMS)',
    null,
    null,
    null,
    null,
    null,
  ]);
  analyticsRowStyles[deptSectionIdx] = 'sectionHeader';
  analyticsMerges.push({
    startRow: deptSectionIdx,
    endRow: deptSectionIdx,
    startCol: 0,
    endCol: 5,
  });

  const deptHeaderIdx = analyticsRows.length;
  analyticsRows.push([
    'Dept Code',
    'Department Full Name',
    'Total Participants',
    '1st Year (MCA)',
    '2nd Year',
    '3rd Year',
  ]);
  analyticsRowStyles[deptHeaderIdx] = 'header';

  const registeredTeamIds = new Set(registeredTeams.map((t) => t.id));
  const registeredMembers = data.memberships.filter((m) => registeredTeamIds.has(m.team_id));
  const deptCounts = new Map<string, { y1: number; y2: number; y3: number }>();

  for (const d of DEFAULT_DEPARTMENTS) {
    deptCounts.set(d.code, { y1: 0, y2: 0, y3: 0 });
  }
  for (const m of registeredMembers) {
    const code = (m.department_code || 'OTHER').toUpperCase();
    const entry = deptCounts.get(code) ?? { y1: 0, y2: 0, y3: 0 };
    if (m.year_of_study === 1) entry.y1 += 1;
    else if (m.year_of_study === 3) entry.y3 += 1;
    else entry.y2 += 1;
    deptCounts.set(code, entry);
  }

  let sumY1 = 0;
  let sumY2 = 0;
  let sumY3 = 0;
  Array.from(deptCounts.entries()).forEach(([code, counts], idx) => {
    const total = counts.y1 + counts.y2 + counts.y3;
    sumY1 += counts.y1;
    sumY2 += counts.y2;
    sumY3 += counts.y3;
    const rIdx = analyticsRows.length;
    const isAlt = idx % 2 === 1;
    analyticsRows.push([
      code,
      getDepartmentFullName(code),
      total,
      counts.y1,
      counts.y2,
      counts.y3,
    ]);
    analyticsRowStyles[rIdx] = isAlt ? 'bandAlt' : 'default';
    analyticsCellStyles[`${rIdx}:0`] = isAlt ? 'badgeBoldAlt' : 'badgeBold';
    analyticsCellStyles[`${rIdx}:2`] = isAlt ? 'centerAlt' : 'center';
    analyticsCellStyles[`${rIdx}:3`] = isAlt ? 'centerAlt' : 'center';
    analyticsCellStyles[`${rIdx}:4`] = isAlt ? 'centerAlt' : 'center';
    analyticsCellStyles[`${rIdx}:5`] = isAlt ? 'centerAlt' : 'center';
  });

  const deptTotalIdx = analyticsRows.length;
  analyticsRows.push([
    'TOTAL',
    'All Departments',
    sumY1 + sumY2 + sumY3,
    sumY1,
    sumY2,
    sumY3,
  ]);
  analyticsRowStyles[deptTotalIdx] = 'totalRow';

  return [
    {
      name: 'Registered Teams',
      title: `${EVENT_INFO.title.toUpperCase()} — REGISTERED TEAMS ROSTER`,
      subtitle: `${EVENT_INFO.institution} | Exported: ${exportedAtIST} IST | Registered Teams: ${registeredTeams.length} | Confirmed Participants: ${certSerial}`,
      headers: groupedHeaders,
      rows: groupedRows,
      merges: groupedMerges,
      rowStyles: groupedRowStyles,
      cellStyles: groupedCellStyles,
      wrapColumns: [2, 5, 10],
    },
    {
      name: 'Certificate Roster',
      title: `${EVENT_INFO.title.toUpperCase()} — PARTICIPANT CERTIFICATE ROSTER`,
      subtitle: `Mail-merge ready flat roster (Registered teams only, unmerged rows) | Exported: ${exportedAtIST} IST | Total Participants: ${certSerial}`,
      headers: certHeaders,
      rows: certRows,
      autoFilter: true,
      rowStyles: certRowStyles,
      cellStyles: certCellStyles,
      wrapColumns: [4, 12],
    },
    {
      name: 'All Teams Summary',
      title: `${EVENT_INFO.title.toUpperCase()} — ALL TEAMS SUMMARY`,
      subtitle: `Registered: ${registeredTeams.length} | Draft: ${draftTeams.length} | Cancelled: ${cancelledTeams.length} | Exported: ${exportedAtIST} IST`,
      headers: summaryHeaders,
      rows: summaryRows,
      autoFilter: true,
      rowStyles: summaryRowStyles,
      cellStyles: summaryCellStyles,
      wrapColumns: [7],
    },
    {
      name: 'PS & Dept Summary',
      title: `${EVENT_INFO.title.toUpperCase()} — PROBLEM STATEMENT & DEPARTMENT SUMMARY`,
      subtitle: `Registered Teams: ${registeredTeams.length} | Confirmed Participants: ${certSerial} | Exported: ${exportedAtIST} IST`,
      headers: analyticsHeaders,
      rows: analyticsRows,
      merges: analyticsMerges,
      rowStyles: analyticsRowStyles,
      cellStyles: analyticsCellStyles,
      wrapColumns: [1, 2],
    },
  ];
}

export function buildStudentsWorkbookSheets(data: AdminExportData): ExcelSheet[] {
  const exportedAtIST = formatISTDateTime((data.exportedAt ?? new Date()).toISOString());
  const problemMap = buildProblemMap(data.problems);
  const teamById = new Map<string, Team & { member_count: number }>(
    data.teams.map((t) => [t.id, t])
  );

  // Map each student to their active team (prioritizing registered over draft; cancelled teams don't count as active)
  const activeMembershipByStudent = new Map<
    string,
    { team: Team & { member_count: number }; membership: TeamMemberView }
  >();
  for (const m of data.memberships) {
    const team = teamById.get(m.team_id);
    if (!team || team.status === 'cancelled') continue;
    const existing = activeMembershipByStudent.get(m.student_id);
    if (
      !existing ||
      TEAM_STATUS_ORDER[team.status] < TEAM_STATUS_ORDER[existing.team.status]
    ) {
      activeMembershipByStudent.set(m.student_id, { team, membership: m });
    }
  }

  const sortedStudents = [...data.students].sort((a, b) =>
    (a.roll_number ?? '').localeCompare(b.roll_number ?? '', undefined, { numeric: true })
  );

  let inRegisteredCount = 0;
  let inDraftCount = 0;
  let unassignedCount = 0;

  const masterHeaders = [
    'S.No',
    'Roll Number',
    'Full Name',
    'Dept Code',
    'Department Full Name',
    'Section',
    'Year',
    'Email',
    'Account Status',
    'Participation Status',
    'Team Role',
    'Team Code',
    'Team Name',
    'PS ID',
    'Problem Statement',
  ];
  const masterRowStyles: Record<number, ExcelCellStyle> = {};
  const masterCellStyles: Record<string, ExcelCellStyle> = {};

  const masterRows = sortedStudents.map((s, idx) => {
    const active = activeMembershipByStudent.get(s.id);
    const team = active?.team;
    const ps = team?.selected_ps_id ? problemMap.get(team.selected_ps_id) : undefined;
    let participationStatus = 'Not in Team';
    if (team?.status === 'registered') {
      participationStatus = 'In Registered Team';
      inRegisteredCount += 1;
    } else if (team?.status === 'draft') {
      participationStatus = 'In Draft Team';
      inDraftCount += 1;
    } else {
      unassignedCount += 1;
    }

    const isAlt = idx % 2 === 1;
    masterRowStyles[idx] = isAlt ? 'bandAlt' : 'default';
    masterCellStyles[`${idx}:0`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:1`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:3`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:5`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:6`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:8`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:10`] =
      active?.membership.role === 'leader'
        ? isAlt
          ? 'badgeBoldAlt'
          : 'badgeBold'
        : isAlt
          ? 'centerAlt'
          : 'center';
    masterCellStyles[`${idx}:11`] = isAlt ? 'centerAlt' : 'center';
    masterCellStyles[`${idx}:13`] = isAlt ? 'centerAlt' : 'center';

    return [
      idx + 1,
      s.roll_number ?? '',
      s.full_name,
      s.department_code ?? '',
      getDepartmentFullName(s.department_code),
      s.section_code ?? '',
      formatStudyYear(s.year_of_study, 'long'),
      s.email,
      s.is_suspended ? 'SUSPENDED' : 'ACTIVE',
      participationStatus,
      formatTeamRole(active?.membership.role),
      team?.team_code ?? '',
      team?.team_name ?? '',
      formatPsCode(team?.selected_ps_id),
      ps?.title ?? '',
    ];
  });

  // Sheet 2: Dept & Year Summary (Grouped with vertical merged Department cells)
  const deptHeaders = [
    'Dept Code',
    'Department Full Name',
    'Year',
    'Verified Students',
    'In Registered Team',
    'In Draft Team',
    'Not in Team',
    'Suspended',
  ];
  const deptRows: (string | number | null)[][] = [];
  const deptMerges: ExcelDataMerge[] = [];
  const deptRowStyles: Record<number, ExcelCellStyle> = {};
  const deptCellStyles: Record<string, ExcelCellStyle> = {};

  const allDeptCodes = new Set<string>(DEFAULT_DEPARTMENTS.map((d) => d.code));
  for (const s of sortedStudents) {
    if (s.department_code) allDeptCodes.add(s.department_code.toUpperCase());
  }

  let grandTotalStudents = 0;
  let grandTotalReg = 0;
  let grandTotalDraft = 0;
  let grandTotalUnassigned = 0;
  let grandTotalSuspended = 0;

  Array.from(allDeptCodes).forEach((deptCode, deptIdx) => {
    const deptStudents = sortedStudents.filter(
      (s) => (s.department_code ?? '').toUpperCase() === deptCode
    );
    const defaultYears = deptCode === 'MCA' ? [1] : [2, 3];
    const yearSet = new Set<number>(defaultYears);
    for (const s of deptStudents) {
      if (s.year_of_study) yearSet.add(s.year_of_study);
    }
    const years = Array.from(yearSet).sort((a, b) => a - b);

    const isAlt = deptIdx % 2 === 1;
    const bandStyle: ExcelCellStyle = isAlt ? 'bandAlt' : 'default';
    const mergedStyle: ExcelCellStyle = isAlt ? 'mergedGroupAlt' : 'mergedGroup';
    const badgeStyle: ExcelCellStyle = isAlt ? 'badgeBoldAlt' : 'badgeBold';
    const centerStyle: ExcelCellStyle = isAlt ? 'centerAlt' : 'center';
    const startRow = deptRows.length;

    years.forEach((yr, yrOffset) => {
      const cohort = deptStudents.filter((s) => s.year_of_study === yr);
      let cohortReg = 0;
      let cohortDraft = 0;
      let cohortUnassigned = 0;
      let cohortSuspended = 0;

      for (const s of cohort) {
        if (s.is_suspended) cohortSuspended += 1;
        const activeTeam = activeMembershipByStudent.get(s.id)?.team;
        if (activeTeam?.status === 'registered') cohortReg += 1;
        else if (activeTeam?.status === 'draft') cohortDraft += 1;
        else cohortUnassigned += 1;
      }

      grandTotalStudents += cohort.length;
      grandTotalReg += cohortReg;
      grandTotalDraft += cohortDraft;
      grandTotalUnassigned += cohortUnassigned;
      grandTotalSuspended += cohortSuspended;

      const rIdx = deptRows.length;
      deptRows.push([
        yrOffset === 0 ? deptCode : null,
        yrOffset === 0 ? getDepartmentFullName(deptCode) : null,
        deptCode === 'MCA' && yr === 1 ? '1st Year (MCA)' : formatStudyYear(yr, 'long'),
        cohort.length,
        cohortReg,
        cohortDraft,
        cohortUnassigned,
        cohortSuspended,
      ]);

      deptRowStyles[rIdx] = bandStyle;
      deptCellStyles[`${rIdx}:0`] = badgeStyle;
      deptCellStyles[`${rIdx}:1`] = mergedStyle;
      deptCellStyles[`${rIdx}:2`] = centerStyle;
      deptCellStyles[`${rIdx}:3`] = centerStyle;
      deptCellStyles[`${rIdx}:4`] = centerStyle;
      deptCellStyles[`${rIdx}:5`] = centerStyle;
      deptCellStyles[`${rIdx}:6`] = centerStyle;
      deptCellStyles[`${rIdx}:7`] = centerStyle;
    });

    const endRow = deptRows.length - 1;
    if (endRow > startRow) {
      deptMerges.push({ startRow, endRow, startCol: 0, endCol: 0 });
      deptMerges.push({ startRow, endRow, startCol: 1, endCol: 1 });
    }
  });

  const totalRowIdx = deptRows.length;
  deptRows.push([
    'TOTAL',
    'All Departments',
    'All Years',
    grandTotalStudents,
    grandTotalReg,
    grandTotalDraft,
    grandTotalUnassigned,
    grandTotalSuspended,
  ]);
  deptRowStyles[totalRowIdx] = 'totalRow';

  return [
    {
      name: 'Students Master',
      title: `${EVENT_INFO.title.toUpperCase()} — VERIFIED STUDENTS MASTER ROSTER`,
      subtitle: `Verified Students: ${sortedStudents.length} | In Registered Team: ${inRegisteredCount} | In Draft Team: ${inDraftCount} | Not in Team: ${unassignedCount} | Exported: ${exportedAtIST} IST`,
      headers: masterHeaders,
      rows: masterRows,
      autoFilter: true,
      rowStyles: masterRowStyles,
      cellStyles: masterCellStyles,
      wrapColumns: [4, 14],
    },
    {
      name: 'Dept & Year Summary',
      title: `${EVENT_INFO.title.toUpperCase()} — DEPARTMENT & YEAR SUMMARY`,
      subtitle: `${EVENT_INFO.institution} | Exported: ${exportedAtIST} IST`,
      headers: deptHeaders,
      rows: deptRows,
      merges: deptMerges,
      rowStyles: deptRowStyles,
      cellStyles: deptCellStyles,
      wrapColumns: [1],
    },
  ];
}
