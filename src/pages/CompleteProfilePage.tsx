import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useNavigate } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { DEFAULT_DEPARTMENTS, DEFAULT_SECTIONS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { deriveYearFromRoll, normalizeRollNumber, profileSchema, type ProfileFormValues } from '../lib/validation';
import { completeStudentProfile, fetchDepartments, fetchSections } from '../services/api';
import type { AcademicDepartment, AcademicSection } from '../types/database';

export function CompleteProfilePage() {
  const { user, profile, refreshUserState } = useAuth();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState<AcademicDepartment[]>(DEFAULT_DEPARTMENTS);
  const [sections, setSections] = useState<AcademicSection[]>(DEFAULT_SECTIONS);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const googleName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    '';
  const googleAvatar =
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    null;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile?.full_name ?? googleName,
      roll_number: profile?.roll_number ?? '',
      department_code: profile?.department_code ?? 'CSE',
      section_code: profile?.section_code ?? 'A',
    },
  });

  useEffect(() => {
    if (googleName) {
      setValue('full_name', googleName);
    }
  }, [googleName, setValue]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchDepartments(), fetchSections()]).then(([deptRes, secRes]) => {
      if (!active) return;
      if (deptRes.status === 'fulfilled' && deptRes.value.length > 0) {
        setDepartments(deptRes.value);
      }
      if (secRes.status === 'fulfilled' && secRes.value.length > 0) {
        setSections(secRes.value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (profile?.roll_number) {
    return <Navigate to="/dashboard" replace />;
  }

  const watchedRoll = watch('roll_number') ?? '';
  const derivedYear = deriveYearFromRoll(watchedRoll);

  const onSubmit = async (values: ProfileFormValues) => {
    setSubmitError(null);
    try {
      await completeStudentProfile({
        full_name: values.full_name.trim(),
        roll_number: normalizeRollNumber(values.roll_number),
        department_code: values.department_code,
        section_code: values.section_code,
        avatar_url: googleAvatar,
      });
      await refreshUserState();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  return (
    <PortalLayout>
      <div className="portal-card" style={{ maxWidth: 640, marginInline: 'auto' }}>
        <span className="status-badge badge-pending">Step 1 of 1 &bull; Academic Profile</span>
        <h1
          style={{
            margin: '0.65rem 0 0.35rem',
            fontFamily: 'var(--font-serif)',
            fontWeight: 400,
            fontSize: '2.2rem',
            color: 'var(--ink-primary)',
          }}
        >
          Complete your student profile
        </h1>
        <p className="field-hint" style={{ fontSize: '0.92rem', marginBottom: '1rem' }}>
          Only verified 2nd Year (<code>25...</code>) and 3rd Year (<code>24...</code>) Mepco students may
          create or join hackathon teams.
        </p>

        <div className="onboarding-google-badge">
          {googleAvatar && (
            <img src={googleAvatar} alt="" className="onboarding-avatar" referrerPolicy="no-referrer" />
          )}
          <div>
            <strong>{googleName || 'Verified Mepco Student'}</strong>
            <span>{user?.email ?? ''}</span>
          </div>
        </div>

        <div className="alert-banner alert-info">
          <strong>Identity Verification:</strong> When an official college eligibility roster is imported,
          your roll number is verified directly against your <code>@mepcoeng.ac.in</code> record.
        </div>

        {submitError && (
          <div className="alert-banner alert-error" role="alert">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="field-group">
            <label htmlFor="profile-email" className="field-label">
              Verified College Email (Google)
            </label>
            <input
              id="profile-email"
              type="email"
              className="field-input"
              value={user?.email ?? ''}
              readOnly
            />
          </div>

          <div className="field-group">
            <label htmlFor="profile-name" className="field-label">
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              className="field-input"
              placeholder="e.g., Aaravinth S"
              {...register('full_name')}
            />
            {errors.full_name && <span className="field-error">{errors.full_name.message}</span>}
          </div>

          <div className="field-group">
            <label htmlFor="profile-roll" className="field-label">
              Roll Number
            </label>
            <input
              id="profile-roll"
              type="text"
              className="field-input"
              placeholder="e.g., 24CS042 or 25ECE18"
              {...register('roll_number', {
                onChange: (e) => {
                  setValue('roll_number', normalizeRollNumber(e.target.value), { shouldValidate: true });
                },
              })}
            />
            <span className="field-hint">
              Uppercase alphanumeric starting with <code>24</code> (3rd Year) or <code>25</code> (2nd Year).
              {derivedYear && (
                <>
                  {' '}
                  &bull; Detected: <strong>{derivedYear} Year</strong>
                </>
              )}
            </span>
            {errors.roll_number && <span className="field-error">{errors.roll_number.message}</span>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
            <div className="field-group">
              <label htmlFor="profile-dept" className="field-label">
                Department
              </label>
              <select id="profile-dept" className="field-select" {...register('department_code')}>
                {departments.map((dept) => (
                  <option key={dept.code} value={dept.code}>
                    {dept.code} &mdash; {dept.name}
                  </option>
                ))}
              </select>
              {errors.department_code && (
                <span className="field-error">{errors.department_code.message}</span>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="profile-section" className="field-label">
                Section
              </label>
              <select id="profile-section" className="field-select" {...register('section_code')}>
                {sections.map((sec) => (
                  <option key={sec.code} value={sec.code}>
                    Section {sec.code}
                  </option>
                ))}
              </select>
              {errors.section_code && (
                <span className="field-error">{errors.section_code.message}</span>
              )}
            </div>
          </div>

          <button type="submit" className="btn-primary-blue btn-full" disabled={isSubmitting}>
            {isSubmitting ? 'Saving Academic Profile...' : 'Save & Continue to Dashboard'}
          </button>
        </form>
      </div>
    </PortalLayout>
  );
}
