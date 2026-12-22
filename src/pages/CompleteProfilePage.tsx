import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useNavigate } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { DEFAULT_DEPARTMENTS, DEFAULT_SECTIONS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { formatStudyYear, getErrorMessage } from '../lib/format';
import {
  getCachedDepartments,
  getCachedSections,
  loadDepartments,
  loadSections,
} from '../lib/referenceCache';
import { deriveYearFromRoll, normalizeRollNumber, profileSchema, type ProfileFormValues } from '../lib/validation';
import { completeStudentProfile } from '../services/api';
import type { AcademicDepartment, AcademicSection } from '../types/database';

export function CompleteProfilePage() {
  const { user, profile, isAdmin, refreshUserState } = useAuth();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState<AcademicDepartment[]>(() =>
    getCachedDepartments(DEFAULT_DEPARTMENTS)
  );
  const [sections, setSections] = useState<AcademicSection[]>(() =>
    getCachedSections(DEFAULT_SECTIONS)
  );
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
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile?.full_name ?? googleName,
      roll_number: profile?.roll_number ?? '',
      department_code: profile?.department_code ?? '',
      section_code: profile?.section_code ?? '',
    },
  });

  useEffect(() => {
    if (googleName) {
      setValue('full_name', googleName);
    }
  }, [googleName, setValue]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([loadDepartments(), loadSections()]).then(([deptRes, secRes]) => {
      if (!active) return;
      if (deptRes.status === 'rejected' || secRes.status === 'rejected') {
        setSubmitError('Unable to load current event data. Please reload to retry.');
      }
      if (deptRes.status === 'fulfilled') {
        setDepartments(deptRes.value);
      }
      if (secRes.status === 'fulfilled') {
        setSections(secRes.value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (isAdmin && !profile?.roll_number) {
    return <Navigate to="/admin" replace />;
  }

  if (profile?.roll_number) {
    return <Navigate to="/dashboard" replace />;
  }

  const watchedRoll = watch('roll_number') ?? '';
  const watchedDept = watch('department_code') ?? '';
  const derivedYear = deriveYearFromRoll(watchedRoll, watchedDept);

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
      setSubmitError(getErrorMessage(err, 'Unable to save your profile. Please check your details.'));
    }
  };

  return (
    <PortalLayout>
      <div className="onboarding-shell">
        <span className="status-badge badge-pending">Quick Onboarding</span>
        <h1 className="onboarding-title">Set up your student card</h1>
        <p className="field-hint" style={{ fontSize: '0.88rem' }}>
          Open to 2nd Year (<code>25...</code>), 3rd Year (<code>24...</code>), and 1st Year MCA (<code>26...</code>) Mepco students.
        </p>

        <div className="onboarding-google-badge">
          {googleAvatar && (
            <img src={googleAvatar} alt="" className="onboarding-avatar" referrerPolicy="no-referrer" />
          )}
          <div>
            <strong>{googleName || 'Mepco Student'}</strong>
            <span>{user?.email ?? ''}</span>
          </div>
        </div>

        {submitError && (
          <div className="alert-banner alert-error" role="alert">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="onboarding-two-col">
            <div className="field-group">
              <label htmlFor="profile-name" className="field-label">
                Full Name
              </label>
              <input
                id="profile-name"
                autoComplete="name"
                type="text"
                className="field-input"
                placeholder="e.g., Abishek V H"
                {...register('full_name')}
              />
              {errors.full_name && <span className="field-error">{errors.full_name.message}</span>}
            </div>

            <div className="field-group">
              <label htmlFor="profile-roll" className="field-label">
                Roll Number
                {derivedYear && (
                  <span className="year-pill-detected">
                    {formatStudyYear(derivedYear)}
                  </span>
                )}
              </label>
              <input
                id="profile-roll"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                type="text"
                className="field-input"
                placeholder="e.g., 24BCS161, 25ECE042, or 26MCA001"
                {...register('roll_number', {
                  onChange: (e) => {
                    setValue('roll_number', normalizeRollNumber(e.target.value), { shouldValidate: true });
                  },
                })}
              />
              {errors.roll_number && <span className="field-error">{errors.roll_number.message}</span>}
            </div>
          </div>

          <div className="onboarding-two-col">
            <div className="field-group">
              <label htmlFor="profile-dept" className="field-label">
                Department
              </label>
              <select
                id="profile-dept"
                className="field-select"
                {...register('department_code', {
                  onChange: () => {
                    if (watchedRoll.trim()) void trigger('roll_number');
                  },
                })}
              >
                <option value="">Select department</option>
                {departments.map((dept) => (
                  <option key={dept.code} value={dept.code}>
                    {dept.code} — {dept.name}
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
                <option value="">Select section</option>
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
            {isSubmitting ? 'Saving Profile...' : 'Continue to Workspace'}
          </button>
        </form>
      </div>
    </PortalLayout>
  );
}
