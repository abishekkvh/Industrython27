import { useCallback, useEffect, useMemo, useState } from 'react';
import { PortalLayout } from '../components/layout/PortalLayout';
import { AdminCoordinatorDetailsModal } from '../components/portal/AdminCoordinatorDetailsModal';
import { AdminTeamDetailsModal } from '../components/portal/AdminTeamDetailsModal';
import { buildStudentsWorkbookSheets, buildTeamsWorkbookSheets } from '../lib/adminExports';
import { downloadExcel } from '../lib/excel';
import { invalidateReferenceCache } from '../lib/referenceCache';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import {
  downloadCsv,
  formatISTDateTime,
  fromISTDateTimeLocal,
  getErrorMessage,
  toISTDateTimeLocal,
} from '../lib/format';
import { isAllowedMepcoEmail, normalizeEmail, normalizeRollNumber } from '../lib/validation';
import * as api from '../services/api';
import {
  adminImportRosterRows,
  adminReviewChangeRequest,
  adminSetStudentSuspended,
  adminToggleProblemStatement,
  adminUpdateEventSettings,
  adminUpdateResourceUrl,
  fetchAdminSnapshot,
} from '../services/api';
import type {
  AuditLogEntry,
  ChangeRequest,
  CoordinatorRecord,
  EventSettings,
  OfficialResource,
  ProblemStatement,
  StudentProfile,
  Team,
  TeamMemberView,
} from '../types/database';

type AdminTab = 'teams' | 'students' | 'requests' | 'coordinators' | 'event' | 'resources' | 'audit';

interface AdminSnapshot {
  students: StudentProfile[];
  teams: (Team & { member_count: number })[];
  memberships: TeamMemberView[];
  changeRequests: ChangeRequest[];
  auditLogs: AuditLogEntry[];
  settings: EventSettings | null;
  resources: OfficialResource[];
  problems: ProblemStatement[];
}

export function AdminPage() {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [coordinators, setCoordinators] = useState<CoordinatorRecord[]>([]);
  const { showSuccess, showError } = useToast();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('teams');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [regEnabled, setRegEnabled] = useState(false);
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [pdfUrl, setPdfUrl] = useState('');
  const [pptxUrl, setPptxUrl] = useState('');
  const [rosterCsv, setRosterCsv] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedCoordinator, setSelectedCoordinator] = useState<CoordinatorRecord | null>(null);

  const [coordEmail, setCoordEmail] = useState('');
  const [coordName, setCoordName] = useState('');
  const [coordDesignation, setCoordDesignation] = useState('');
  const [coordQualification, setCoordQualification] = useState('');
  const [coordExperience, setCoordExperience] = useState('');
  const [coordPhone, setCoordPhone] = useState('');
  const [coordRole, setCoordRole] = useState<'organizer' | 'super_admin'>('organizer');
  const [coordBusy, setCoordBusy] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const listCoordsFn =
        'adminListCoordinators' in api && typeof api.adminListCoordinators === 'function'
          ? api.adminListCoordinators
          : null;
      const [data, coords] = await Promise.all([
        fetchAdminSnapshot(),
        listCoordsFn ? Promise.resolve(listCoordsFn()).catch(() => []) : Promise.resolve([]),
      ]);
      setSnapshot(data);
      setCoordinators(coords);
      if (data.settings) {
        setRegEnabled(data.settings.registration_enabled);
        setOpensAt(toISTDateTimeLocal(data.settings.registration_opens_at));
        setClosesAt(toISTDateTimeLocal(data.settings.registration_closes_at));
      }
      const pdf = data.resources.find((r) => r.resource_key === 'guidelines_pdf');
      const pptx = data.resources.find((r) => r.resource_key === 'template_pptx');
      setPdfUrl(pdf?.public_url ?? '');
      setPptxUrl(pptx?.public_url ?? '');
    } catch (err) {
      setSnapshot(null);
      setErrorMsg(getErrorMessage(err, 'Unable to load admin snapshot.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleSaveWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await adminUpdateEventSettings(
        regEnabled,
        fromISTDateTimeLocal(opensAt),
        fromISTDateTimeLocal(closesAt)
      );
      invalidateReferenceCache('event_settings');
      await loadSnapshot();
      setInfoMsg('Event registration window updated.');
      showSuccess('Window Updated!', 'Event registration window settings were saved.');
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to update registration window.');
      setErrorMsg(message);
      showError('Update Failed', message);
    }
  };

  const handleReviewRequest = async (id: string, decision: 'approved' | 'rejected') => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await adminReviewChangeRequest(id, decision, reviewNotes[id] ?? '');
      await loadSnapshot();
      setInfoMsg(`Change request ${decision}.`);
      showSuccess(`Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`, `Change request ${decision}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to review request.';
      setErrorMsg(message);
      showError('Review Failed', message);
    }
  };

  const handleTogglePs = async (psId: number, currentActive: boolean) => {
    setErrorMsg(null);
    try {
      await adminToggleProblemStatement(psId, !currentActive);
      invalidateReferenceCache('problems');
      await loadSnapshot();
      showSuccess('Challenge Updated', `PS #${String(psId).padStart(2, '0')} is now ${!currentActive ? 'active' : 'hidden'}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update problem statement.';
      setErrorMsg(message);
      showError('Update Failed', message);
    }
  };

  const handleToggleSuspend = async (studentId: string, currentSuspended: boolean) => {
    setErrorMsg(null);
    try {
      await adminSetStudentSuspended(studentId, !currentSuspended);
      await loadSnapshot();
      showSuccess(
        currentSuspended ? 'Account Restored' : 'Account Suspended',
        currentSuspended ? 'Student access has been restored.' : 'Student access has been suspended.'
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update student suspension.';
      setErrorMsg(message);
      showError('Action Failed', message);
    }
  };

  const handleUpdateResource = async (key: 'guidelines_pdf' | 'template_pptx', url: string) => {
    setErrorMsg(null);
    setInfoMsg(null);
    const filename =
      key === 'guidelines_pdf'
        ? 'TECHSPRINT_2027_Idea_Submission_Template.docx'
        : 'Mepco-TechSprint-Presentation-Template.pptx';
    try {
      await adminUpdateResourceUrl(key, url.trim(), filename);
      invalidateReferenceCache('resources');
      await loadSnapshot();
      setInfoMsg(`Updated ${key} URL.`);
      showSuccess('Resource Updated!', `Updated ${key} URL.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update resource URL.';
      setErrorMsg(message);
      showError('Update Failed', message);
    }
  };

  const handleImportRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const lines = rosterCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMsg('Paste CSV rows with columns: email,roll_number,full_name,department_code,section_code,year_of_study');
      return;
    }

    const dataLines = lines[0].toLowerCase().startsWith('email,') ? lines.slice(1) : lines;
    const rows = dataLines.map((line) => {
      const [email = '', roll = '', fullName = '', dept = '', sec = '', year = '2'] = line
        .split(',')
        .map((s) => s.trim());
      const deptCode = dept.toUpperCase();
      const parsedYear = Number(year);
      const yearOfStudy = (
        parsedYear === 1 || deptCode === 'MCA' ? 1 : parsedYear === 3 ? 3 : 2
      ) as 1 | 2 | 3;
      return {
        email: normalizeEmail(email),
        roll_number: normalizeRollNumber(roll),
        full_name: fullName,
        department_code: deptCode,
        section_code: sec.toUpperCase(),
        year_of_study: yearOfStudy,
      };
    });

    try {
      const count = await adminImportRosterRows(rows);
      setRosterCsv('');
      setInfoMsg(`Imported/updated ${count} roster records.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import roster rows.');
    }
  };

  const handleGrantCoordinator = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const email = normalizeEmail(coordEmail);
    const fullName = coordName.trim();
    if (!isAllowedMepcoEmail(email)) {
      const msg = 'Enter an official @mepcoeng.ac.in email address.';
      setErrorMsg(msg);
      showError('Invalid Email', msg);
      return;
    }
    if (fullName.length < 2 || fullName.length > 80) {
      const msg = 'Enter a coordinator name between 2 and 80 characters.';
      setErrorMsg(msg);
      showError('Invalid Name', msg);
      return;
    }

    const grantFn =
      'adminGrantCoordinator' in api && typeof api.adminGrantCoordinator === 'function'
        ? api.adminGrantCoordinator
        : null;
    if (!grantFn) return;

    setCoordBusy(true);
    try {
      const res = await grantFn({
        email,
        full_name: fullName,
        designation: coordDesignation,
        qualification: coordQualification,
        experience: coordExperience,
        phone: coordPhone,
        role: coordRole,
      });
      setCoordEmail('');
      setCoordName('');
      setCoordDesignation('');
      setCoordQualification('');
      setCoordExperience('');
      setCoordPhone('');
      setCoordRole('organizer');
      await loadSnapshot();
      const statusText =
        res.status === 'active'
          ? `${res.full_name} (${res.email}) now has active admin access.`
          : `${res.full_name} (${res.email}) is pre-approved and will enter Admin automatically on first Google login.`;
      setInfoMsg(statusText);
      showSuccess('Coordinator Saved!', statusText);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to add coordinator.');
      setErrorMsg(msg);
      showError('Coordinator Update Failed', msg);
    } finally {
      setCoordBusy(false);
    }
  };

  const handleRevokeCoordinator = async (email: string, fullName: string) => {
    const revokeFn =
      'adminRevokeCoordinator' in api && typeof api.adminRevokeCoordinator === 'function'
        ? api.adminRevokeCoordinator
        : null;
    if (!revokeFn) return;

    setErrorMsg(null);
    setInfoMsg(null);
    setCoordBusy(true);
    try {
      await revokeFn(email);
      setSelectedCoordinator((prev) => (prev?.email === email ? null : prev));
      await loadSnapshot();
      const msg = `Revoked admin access for ${fullName} (${email}).`;
      setInfoMsg(msg);
      showSuccess('Coordinator Removed', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to remove coordinator.');
      setErrorMsg(msg);
      showError('Action Failed', msg);
    } finally {
      setCoordBusy(false);
    }
  };

  const activeTeams = useMemo(
    () => (snapshot?.teams ?? []).filter((t) => t.status !== 'cancelled'),
    [snapshot?.teams]
  );

  const getTeamExportRows = () =>
    activeTeams.map((t) => [
      t.team_code,
      t.team_name,
      t.status,
      t.member_count,
      t.selected_ps_id ?? '',
      formatISTDateTime(t.registered_at),
    ]);

  const teamExportHeaders = [
    'Team Code',
    'Team Name',
    'Status',
    'Members',
    'PS ID',
    'Registered At (IST)',
  ];

  const getStudentExportRows = () =>
    snapshot
      ? snapshot.students.map((s) => [
          s.roll_number ?? '',
          s.full_name,
          s.email,
          s.department_code ?? '',
          s.section_code ?? '',
          s.year_of_study ?? '',
          s.is_suspended ? 'YES' : 'NO',
        ])
      : [];

  const studentExportHeaders = [
    'Roll Number',
    'Full Name',
    'Email',
    'Department',
    'Section',
    'Year',
    'Suspended',
  ];

  const exportTeamsCsv = () => {
    if (!snapshot) return;
    downloadCsv('mepco-techsprint-teams.csv', teamExportHeaders, getTeamExportRows());
  };

  const exportTeamsExcel = () => {
    if (!snapshot) return;
    downloadExcel('mepco-techsprint-teams.xlsx', buildTeamsWorkbookSheets(snapshot));
  };

  const exportStudentsCsv = () => {
    if (!snapshot) return;
    downloadCsv('mepco-techsprint-students.csv', studentExportHeaders, getStudentExportRows());
  };

  const exportStudentsExcel = () => {
    if (!snapshot) return;
    downloadExcel('mepco-techsprint-students.xlsx', buildStudentsWorkbookSheets(snapshot));
  };

  const teamsIndexed = useMemo(
    () =>
      activeTeams.map((t) => ({
        team: t,
        haystack: `${t.team_code} ${t.team_name} ${t.status} ${t.selected_ps_id ? `#${String(t.selected_ps_id).padStart(2, '0')}` : ''}`.toLowerCase(),
      })),
    [activeTeams]
  );

  const studentsIndexed = useMemo(
    () =>
      (snapshot?.students ?? []).map((s) => ({
        student: s,
        haystack: `${s.roll_number ?? ''} ${s.full_name} ${s.email} ${s.department_code ?? ''} ${s.section_code ?? ''}`.toLowerCase(),
      })),
    [snapshot?.students]
  );

  const q = searchQuery.trim().toLowerCase();
  const filteredTeams = useMemo(
    () => (q ? teamsIndexed.filter((item) => item.haystack.includes(q)).map((item) => item.team) : activeTeams),
    [teamsIndexed, activeTeams, q]
  );
  const filteredStudents = useMemo(
    () => (q ? studentsIndexed.filter((item) => item.haystack.includes(q)).map((item) => item.student) : snapshot?.students ?? []),
    [studentsIndexed, snapshot?.students, q]
  );

  if (!snapshot) return <PortalLayout><section className="portal-card">
    {loading ? <p role="status">Loading coordinator data…</p> : <>
      <h1>Coordinator data unavailable</h1><p className="alert-banner alert-error" role="alert">{errorMsg}</p>
      <button className="cta-yellow" onClick={() => void loadSnapshot()}>Retry loading</button>
    </>}
  </section></PortalLayout>;

  const registeredCount = activeTeams.filter((t) => t.status === 'registered').length;
  const pendingReqCount =
    snapshot?.changeRequests.filter((r) => r.status === 'pending').length ?? 0;
  const selectedTeam = selectedTeamId
    ? activeTeams.find((t) => t.id === selectedTeamId) ?? null
    : null;
  const selectedTeamMembers = selectedTeam
    ? snapshot.memberships.filter((m) => m.team_id === selectedTeam.id)
    : [];
  const selectedTeamProblem = selectedTeam?.selected_ps_id
    ? snapshot.problems.find((p) => p.id === selectedTeam.selected_ps_id) ?? null
    : null;

  return (
    <PortalLayout>
      <section className="portal-hero-banner">
        <div>
          <span className="status-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            Coordinator Console
          </span>
          <h1>Mepco TechSprint Admin</h1>
          <p>Manage registration windows, problem statements, teams, students, and audit logs.</p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-soft" onClick={exportTeamsCsv}>
            Export Teams CSV
          </button>
          <button type="button" className="btn-soft" onClick={exportTeamsExcel}>
            Export Teams Excel
          </button>
          <button type="button" className="btn-soft" onClick={exportStudentsCsv}>
            Export Students CSV
          </button>
          <button type="button" className="btn-soft" onClick={exportStudentsExcel}>
            Export Students Excel
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="alert-banner alert-error" role="alert">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="alert-banner alert-success" role="status">
          {infoMsg}
        </div>
      )}

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <span>Verified Students</span>
          <strong>{snapshot?.students.length ?? 0}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Total Teams</span>
          <strong>{activeTeams.length}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Registered Teams</span>
          <strong>{registeredCount}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Pending Requests</span>
          <strong>{pendingReqCount}</strong>
        </div>
        <div className="admin-stat-card">
          <span>No. of Views</span>
          <strong>{(snapshot?.settings?.site_views ?? 0).toLocaleString('en-IN')}</strong>
        </div>
      </div>

      <div className="admin-tabs" role="tablist">
        {(
          [
            ['teams', 'Teams'],
            ['students', 'Students'],
            ['requests', 'Change Requests'],
            ['coordinators', 'Coordinators'],
            ['event', 'Window & PS'],
            ['resources', 'Resources & Roster'],
            ['audit', 'Audit Logs'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={`admin-tab-btn${activeTab === key ? ' is-active' : ''}`}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && !snapshot ? (
        <div className="portal-card">Loading admin records...</div>
      ) : (
        <>
          {(activeTab === 'teams' || activeTab === 'students') && (
            <div className="field-group" style={{ maxWidth: 420 }}>
              <input
                type="search"
                className="field-input"
                placeholder={`Search ${activeTab}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          )}

          {activeTab === 'teams' && (
            <div className="admin-table-wrap" role="region" aria-label="Scrollable admin records" tabIndex={0}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Team Code</th>
                    <th>Team Name</th>
                    <th>Status</th>
                    <th>Members</th>
                    <th>PS #</th>
                    <th>Registered At (IST)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeams.map((t) => (
                    <tr
                      key={t.id}
                      className="is-clickable"
                      onClick={() => setSelectedTeamId(t.id)}
                    >
                      <td>
                        <button
                          type="button"
                          className="admin-team-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTeamId(t.id);
                          }}
                        >
                          {t.team_code}
                        </button>
                      </td>
                      <td>{t.team_name}</td>
                      <td>
                        <span
                          className={`status-badge ${
                            t.status === 'registered' ? 'badge-registered' : 'badge-draft'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td>{t.member_count}</td>
                      <td>{t.selected_ps_id ? `#${String(t.selected_ps_id).padStart(2, '0')}` : '—'}</td>
                      <td>{formatISTDateTime(t.registered_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'students' && (
            <div className="admin-table-wrap" role="region" aria-label="Scrollable admin records" tabIndex={0}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Roll Number</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Dept / Sec / Year</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.roll_number ?? '—'}</strong>
                      </td>
                      <td>{s.full_name}</td>
                      <td>{s.email}</td>
                      <td>
                        {s.department_code ?? '—'}-{s.section_code ?? '—'} · Yr {s.year_of_study ?? '—'}
                      </td>
                      <td>
                        <span
                          className={`status-badge ${
                            s.is_suspended ? 'badge-rejected' : 'badge-registered'
                          }`}
                        >
                          {s.is_suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={s.is_suspended ? 'btn-soft' : 'btn-danger-soft'}
                          onClick={() => handleToggleSuspend(s.id, s.is_suspended)}
                        >
                          {s.is_suspended ? 'Restore' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="invite-list">
              {(snapshot?.changeRequests ?? []).length === 0 ? (
                <div className="portal-card">No change requests submitted yet.</div>
              ) : (
                snapshot?.changeRequests.map((r) => (
                  <div key={r.id} className="portal-card">
                    <div className="portal-card-head">
                      <div>
                        <strong>
                          {r.team_code} &bull; {r.team_name}
                        </strong>
                        <span className="field-hint" style={{ display: 'block' }}>
                          Type: {r.request_type.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <span
                        className={`status-badge ${
                          r.status === 'approved'
                            ? 'badge-registered'
                            : r.status === 'rejected'
                            ? 'badge-rejected'
                            : 'badge-pending'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.92rem' }}>{r.reason}</p>
                    <dl className="request-payload">{Object.entries(r.payload).map(([key, value]) => <div key={key}><dt>{key.replace(/_/g, ' ')}</dt><dd>{String(value)}</dd></div>)}</dl>
                    {r.status === 'pending' && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="field-input"
                          style={{ maxWidth: 340 }}
                          placeholder="Optional admin notes..."
                          value={reviewNotes[r.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn-primary-blue"
                          onClick={() => handleReviewRequest(r.id, 'approved')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn-danger-soft"
                          onClick={() => handleReviewRequest(r.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'coordinators' && (
            <div className="dash-grid">
              <div className="portal-card dash-col-5">
                <h2>Add Faculty / Coordinator Admin</h2>
                <p className="field-hint" style={{ marginTop: '0.35rem' }}>
                  Pre-approve any <code>@mepcoeng.ac.in</code> teacher or coordinator. If they haven&apos;t signed in yet, they skip student onboarding and land directly in Admin on first Google login.
                </p>

                <form onSubmit={handleGrantCoordinator} style={{ marginTop: '1rem' }}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="coord-email">
                      Official College Email
                    </label>
                    <input
                      id="coord-email"
                      type="email"
                      className="field-input"
                      placeholder="name@mepcoeng.ac.in"
                      value={coordEmail}
                      onChange={(e) => setCoordEmail(e.target.value)}
                      disabled={coordBusy}
                      required
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="coord-name">
                      Full Name
                    </label>
                    <input
                      id="coord-name"
                      type="text"
                      className="field-input"
                      placeholder="e.g., Dr. A. Faculty"
                      value={coordName}
                      onChange={(e) => setCoordName(e.target.value)}
                      disabled={coordBusy}
                      required
                    />
                  </div>

                  <div className="onboarding-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="coord-designation">
                        Designation
                      </label>
                      <input
                        id="coord-designation"
                        type="text"
                        className="field-input"
                        placeholder="e.g., Assistant Professor"
                        value={coordDesignation}
                        onChange={(e) => setCoordDesignation(e.target.value)}
                        disabled={coordBusy}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor="coord-qualification">
                        Qualification
                      </label>
                      <input
                        id="coord-qualification"
                        type="text"
                        className="field-input"
                        placeholder="e.g., M.E., Ph.D."
                        value={coordQualification}
                        onChange={(e) => setCoordQualification(e.target.value)}
                        disabled={coordBusy}
                      />
                    </div>
                  </div>

                  <div className="onboarding-two-col">
                    <div className="field-group">
                      <label className="field-label" htmlFor="coord-experience">
                        Teaching Exp.
                      </label>
                      <input
                        id="coord-experience"
                        type="text"
                        className="field-input"
                        placeholder="e.g., 8 Years"
                        value={coordExperience}
                        onChange={(e) => setCoordExperience(e.target.value)}
                        disabled={coordBusy}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor="coord-phone">
                        Phone / Extension
                      </label>
                      <input
                        id="coord-phone"
                        type="text"
                        className="field-input"
                        placeholder="e.g., 04562-000000"
                        value={coordPhone}
                        onChange={(e) => setCoordPhone(e.target.value)}
                        disabled={coordBusy}
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="coord-role">
                      Admin Role
                    </label>
                    <select
                      id="coord-role"
                      className="field-select"
                      value={coordRole}
                      onChange={(e) => setCoordRole(e.target.value as 'organizer' | 'super_admin')}
                      disabled={coordBusy}
                    >
                      <option value="organizer">Organizer (Coordinator Console)</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </div>

                  <button type="submit" className="btn-primary-blue" disabled={coordBusy}>
                    {coordBusy ? 'Saving...' : 'Grant Admin Access'}
                  </button>
                </form>
              </div>

              <div className="portal-card dash-col-7">
                <div className="portal-card-head">
                  <h2>Faculty &amp; Student Coordinators</h2>
                  <span className="status-badge badge-pending">{coordinators.length} Listed</span>
                </div>

                <div className="admin-table-wrap" role="region" aria-label="Coordinators table" tabIndex={0}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coordinators.map((c) => {
                        const isSelf = normalizeEmail(user?.email ?? '') === normalizeEmail(c.email);
                        return (
                          <tr
                            key={c.email}
                            className="is-clickable"
                            onClick={() => setSelectedCoordinator(c)}
                          >
                            <td>
                              <button
                                type="button"
                                className="admin-team-link-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCoordinator(c);
                                }}
                              >
                                {c.full_name}
                              </button>
                            </td>
                            <td>{c.email}</td>
                            <td>{c.role === 'super_admin' ? 'Super Admin' : 'Organizer'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn-danger-soft"
                                disabled={coordBusy || isSelf}
                                title={isSelf ? 'You cannot revoke your own admin access' : undefined}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRevokeCoordinator(c.email, c.full_name);
                                }}
                              >
                                {isSelf ? 'You' : 'Revoke'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {coordinators.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '1.25rem' }}>
                            No coordinator records loaded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'event' && (
            <div className="dash-grid">
              <div className="portal-card dash-col-6">
                <h2>Registration Window (Asia/Kolkata)</h2>
                <form onSubmit={handleSaveWindow} style={{ marginTop: '1rem' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      marginBottom: '1rem',
                      fontWeight: 700,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={regEnabled}
                      onChange={(e) => setRegEnabled(e.target.checked)}
                    />
                    <span>Registration Enabled</span>
                  </label>

                  <div className="field-group">
                    <label className="field-label" htmlFor="opens-at">
                      Opens At (Asia/Kolkata IST — Optional)
                    </label>
                    <input
                      id="opens-at"
                      type="datetime-local"
                      className="field-input"
                      value={opensAt}
                      onChange={(e) => setOpensAt(e.target.value)}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="closes-at">
                      Closes At (Asia/Kolkata IST — Optional)
                    </label>
                    <input
                      id="closes-at"
                      type="datetime-local"
                      className="field-input"
                      value={closesAt}
                      onChange={(e) => setClosesAt(e.target.value)}
                    />
                    <span className="field-hint">
                      Leave dates empty to open registration immediately until manually closed.
                    </span>
                  </div>

                  <button type="submit" className="btn-primary-blue">
                    Save Registration Window
                  </button>
                </form>
              </div>

              <div className="portal-card dash-col-6">
                <h2>Problem Statements &amp; Team Counts</h2>
                <div className="member-list" style={{ marginTop: '1rem', maxHeight: 380, overflowY: 'auto' }}>
                  {(snapshot?.problems ?? []).map((p) => {
                    const psTeams = (snapshot?.teams ?? []).filter((t) => t.selected_ps_id === p.id);
                    const psRegistered = psTeams.filter((t) => t.status === 'registered').length;
                    const psDraft = psTeams.filter((t) => t.status === 'draft').length;
                    return (
                      <div key={p.id} className="member-row">
                        <div className="member-info">
                          <strong>
                            #{String(p.id).padStart(2, '0')} {p.title}
                          </strong>
                          <span>
                            {p.domain} &bull; {psRegistered} registered, {psDraft} draft
                          </span>
                        </div>
                        <button
                          type="button"
                          className={p.is_active !== false ? 'btn-soft' : 'btn-danger-soft'}
                          onClick={() => handleTogglePs(p.id, p.is_active !== false)}
                        >
                          {p.is_active !== false ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'resources' && (
            <div className="dash-grid">
              <div className="portal-card dash-col-6">
                <h2>Starter Kit Resource URLs</h2>
                <div className="field-group" style={{ marginTop: '1rem' }}>
                  <label className="field-label" htmlFor="pdf-url">
                    Submission Guidelines PDF URL
                  </label>
                  <input
                    id="pdf-url"
                    type="url"
                    className="field-input"
                    value={pdfUrl}
                    onChange={(e) => setPdfUrl(e.target.value)}
                    placeholder="https://..."
                  />
                  <button
                    type="button"
                    className="btn-primary-blue"
                    style={{ marginTop: '0.5rem', alignSelf: 'flex-start' }}
                    onClick={() => handleUpdateResource('guidelines_pdf', pdfUrl)}
                  >
                    Save PDF URL
                  </button>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="pptx-url">
                    Editable Presentation Template PPTX URL
                  </label>
                  <input
                    id="pptx-url"
                    type="url"
                    className="field-input"
                    value={pptxUrl}
                    onChange={(e) => setPptxUrl(e.target.value)}
                    placeholder="https://..."
                  />
                  <button
                    type="button"
                    className="btn-primary-blue"
                    style={{ marginTop: '0.5rem', alignSelf: 'flex-start' }}
                    onClick={() => handleUpdateResource('template_pptx', pptxUrl)}
                  >
                    Save PPTX URL
                  </button>
                </div>
              </div>

              <div className="portal-card dash-col-6">
                <h2>Import Eligibility Roster (CSV)</h2>
                <form onSubmit={handleImportRoster} style={{ marginTop: '1rem' }}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="roster-csv">
                      CSV Rows (email,roll_number,full_name,department_code,section_code,year_of_study)
                    </label>
                    <textarea
                      id="roster-csv"
                      rows={6}
                      className="field-textarea"
                      placeholder="24cs001@mepcoeng.ac.in,24CS001,Aaravinth S,CSE,A,3"
                      value={rosterCsv}
                      onChange={(e) => setRosterCsv(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn-primary-blue">
                    Import Roster Rows
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="admin-table-wrap" role="region" aria-label="Scrollable admin records" tabIndex={0}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Time (IST)</th>
                    <th>Actor Role</th>
                    <th>Action</th>
                    <th>Entity</th>
                  </tr>
                </thead>
                <tbody>
                  {(snapshot?.auditLogs ?? []).map((log) => (
                    <tr key={log.id}>
                      <td>{formatISTDateTime(log.created_at)}</td>
                      <td>{log.actor_role}</td>
                      <td>
                        <strong>{log.action}</strong>
                      </td>
                      <td>
                        {log.entity_type} {log.entity_id ? `(${log.entity_id})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <AdminTeamDetailsModal
        team={selectedTeam}
        members={selectedTeamMembers}
        problem={selectedTeamProblem}
        onClose={() => setSelectedTeamId(null)}
      />

      <AdminCoordinatorDetailsModal
        coordinator={selectedCoordinator}
        currentUserEmail={user?.email}
        busy={coordBusy}
        onRevoke={(email, fullName) => void handleRevokeCoordinator(email, fullName)}
        onClose={() => setSelectedCoordinator(null)}
      />
    </PortalLayout>
  );
}
