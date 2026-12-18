import { describe, expect, it } from 'vitest';
import { buildStudentsWorkbookSheets, buildTeamsWorkbookSheets } from '../lib/adminExports';
import { buildXlsxBytes } from '../lib/excel';
import type { ProblemStatement, StudentProfile, Team, TeamMemberView } from '../types/database';

describe('buildXlsxBytes', () => {
  it('generates a valid stored ZIP containing OOXML workbook entries', () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Teams: 2027/List',
        headers: ['Team Code', 'Team Name', 'Members'],
        rows: [
          ['IND27-0001', 'Alpha & <Beta>', 5],
          ['IND27-0002', '=SUM(1,2)', 4],
        ],
      },
    ]);

    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('[Content_Types].xml');
    expect(text).toContain('xl/workbook.xml');
    expect(text).toContain('xl/styles.xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('name="Teams  2027 List"');
    expect(text).toContain('Alpha &amp; &lt;Beta&gt;');
    expect(text).toContain('t="inlineStr"');
    expect(text).toContain('=SUM(1,2)');
    expect(text).toContain('<v>5</v>');
  });

  it('writes banners, autoFilter before mergeCells, and custom merges cleanly', () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Grouped',
        title: 'MEPCO TECHSPRINT',
        subtitle: 'Official Roster',
        headers: ['Team', 'Member', 'Roll'],
        rows: [
          ['Warriors', 'Abishek', '24BCS161'],
          [null, 'Raghul', '24BCS173'],
        ],
        merges: [{ startRow: 0, endRow: 1, startCol: 0, endCol: 0 }],
        autoFilter: true,
      },
    ]);

    const text = new TextDecoder().decode(bytes);
    // Title banner (row 1) + subtitle (row 2) merge A..C; header is row 3; team merges rows 4..5
    expect(text).toContain('<mergeCell ref="A1:C1"/>');
    expect(text).toContain('<mergeCell ref="A2:C2"/>');
    expect(text).toContain('<mergeCell ref="A4:A5"/>');
    expect(text).toContain('<pane ySplit="3" topLeftCell="A4"');
    expect(text).toContain('<autoFilter ref="A3:C5"/>');
    // Strict OOXML ordering: sheetData -> autoFilter -> mergeCells
    const sheetDataIdx = text.indexOf('</sheetData>');
    const autoFilterIdx = text.indexOf('<autoFilter');
    const mergeCellsIdx = text.indexOf('<mergeCells');
    expect(sheetDataIdx).toBeGreaterThan(-1);
    expect(autoFilterIdx).toBeGreaterThan(sheetDataIdx);
    expect(mergeCellsIdx).toBeGreaterThan(autoFilterIdx);
  });
});

describe('adminExports', () => {
  const problems: ProblemStatement[] = [
    {
      id: 19,
      domain: 'CSE / IT / AI / DS',
      title: 'AI-Assisted Industrial Knowledge and Troubleshooting',
      context: '',
      challenge: '',
      demo: '',
      mix: '',
    },
  ];

  const students: StudentProfile[] = [
    {
      id: 's1',
      email: 'abishek@mepcoeng.ac.in',
      full_name: 'Abishek V H',
      roll_number: '24BCS161',
      department_code: 'CSE',
      section_code: 'C',
      year_of_study: 3,
      roster_verified: true,
      is_suspended: false,
      created_at: '2026-12-10T10:00:00.000Z',
      updated_at: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 's2',
      email: 'mca1@mepcoeng.ac.in',
      full_name: 'Priya K',
      roll_number: '26MCA001',
      department_code: 'MCA',
      section_code: 'A',
      year_of_study: 1,
      roster_verified: true,
      is_suspended: false,
      created_at: '2026-12-10T10:05:00.000Z',
      updated_at: '2026-12-10T10:05:00.000Z',
    },
    {
      id: 's3',
      email: 'draft@mepcoeng.ac.in',
      full_name: 'Karthik R',
      roll_number: '25BIT010',
      department_code: 'IT',
      section_code: 'A',
      year_of_study: 2,
      roster_verified: true,
      is_suspended: false,
      created_at: '2026-12-10T10:10:00.000Z',
      updated_at: '2026-12-10T10:10:00.000Z',
    },
  ];

  const teams: (Team & { member_count: number })[] = [
    {
      id: 't1',
      team_code: 'IND27-0006',
      team_name: 'Warriors',
      leader_id: 's1',
      selected_ps_id: 19,
      status: 'registered',
      declaration_accepted_at: '2026-12-14T15:26:00.000Z',
      registered_at: '2026-12-14T15:26:00.000Z',
      created_at: '2026-12-14T15:00:00.000Z',
      updated_at: '2026-12-14T15:26:00.000Z',
      member_count: 2,
    },
    {
      id: 't2',
      team_code: 'IND27-0007',
      team_name: 'Draft Builders',
      leader_id: 's3',
      selected_ps_id: 19,
      status: 'draft',
      declaration_accepted_at: null,
      registered_at: null,
      created_at: '2026-12-14T16:00:00.000Z',
      updated_at: '2026-12-14T16:00:00.000Z',
      member_count: 1,
    },
  ];

  const memberships: TeamMemberView[] = [
    {
      id: 'm2',
      team_id: 't1',
      student_id: 's2',
      role: 'member',
      joined_at: '2026-12-14T15:10:00.000Z',
      full_name: 'Priya K',
      roll_number: '26MCA001',
      email: 'mca1@mepcoeng.ac.in',
      department_code: 'MCA',
      section_code: 'A',
      year_of_study: 1,
    },
    {
      id: 'm1',
      team_id: 't1',
      student_id: 's1',
      role: 'leader',
      joined_at: '2026-12-14T15:00:00.000Z',
      full_name: 'Abishek V H',
      roll_number: '24BCS161',
      email: 'abishek@mepcoeng.ac.in',
      department_code: 'CSE',
      section_code: 'C',
      year_of_study: 3,
    },
    {
      id: 'm3',
      team_id: 't2',
      student_id: 's3',
      role: 'leader',
      joined_at: '2026-12-14T16:00:00.000Z',
      full_name: 'Karthik R',
      roll_number: '25BIT010',
      email: 'draft@mepcoeng.ac.in',
      department_code: 'IT',
      section_code: 'A',
      year_of_study: 2,
    },
  ];

  it('builds 4 structured sheets for Teams workbook with merged group view and flat certificate roster', () => {
    const sheets = buildTeamsWorkbookSheets({
      students,
      teams,
      memberships,
      problems,
      exportedAt: new Date('2026-12-18T10:00:00.000Z'),
    });

    expect(sheets.map((s) => s.name)).toEqual([
      'Registered Teams',
      'Certificate Roster',
      'All Teams Summary',
      'PS & Dept Summary',
    ]);

    // Registered Teams merges team columns (cols 0..5) vertically across rows 0..1
    const grouped = sheets[0];
    expect(grouped.rows).toHaveLength(2);
    expect(grouped.rows[0][6]).toBe('Team Leader'); // Leader ordered first
    expect(grouped.rows[0][8]).toBe('Abishek V H');
    expect(grouped.rows[1][6]).toBe('Member');
    expect(grouped.rows[1][8]).toBe('Priya K');
    expect(grouped.merges).toHaveLength(6);

    // Certificate Roster is flat, unmerged, with full department names for registered members only
    const cert = sheets[1];
    expect(cert.merges).toBeUndefined();
    expect(cert.autoFilter).toBe(true);
    expect(cert.rows).toHaveLength(2);
    expect(cert.rows[0][4]).toBe('Computer Science and Engineering');
    expect(cert.rows[1][4]).toBe('Master of Computer Applications');
    expect(cert.rows[1][6]).toBe('1st Year');

    // All Teams Summary includes both registered and draft teams
    expect(sheets[2].rows).toHaveLength(2);
    expect(sheets[2].rows[0][3]).toBe('REGISTERED');
    expect(sheets[2].rows[1][3]).toBe('DRAFT');

    const bytes = buildXlsxBytes(sheets);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });

  it('builds 2 structured sheets for Students workbook with team participation mapping and merged dept summary', () => {
    const sheets = buildStudentsWorkbookSheets({
      students,
      teams,
      memberships,
      problems,
      exportedAt: new Date('2026-12-18T10:00:00.000Z'),
    });

    expect(sheets.map((s) => s.name)).toEqual(['Students Master', 'Dept & Year Summary']);

    const master = sheets[0];
    expect(master.autoFilter).toBe(true);
    expect(master.rows).toHaveLength(3);
    // Sorted by roll number: 24BCS161, 25BIT010, 26MCA001
    expect(master.rows[0][1]).toBe('24BCS161');
    expect(master.rows[0][9]).toBe('In Registered Team');
    expect(master.rows[1][1]).toBe('25BIT010');
    expect(master.rows[1][9]).toBe('In Draft Team');
    expect(master.rows[2][1]).toBe('26MCA001');
    expect(master.rows[2][4]).toBe('Master of Computer Applications');

    const deptSummary = sheets[1];
    expect((deptSummary.merges ?? []).length).toBeGreaterThan(0);

    const bytes = buildXlsxBytes(sheets);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });
});
