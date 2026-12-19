import type { AcademicDepartment, AcademicSection } from '../types/database';

export const EVENT_INFO = {
  title: 'Mepco TechSprint',
  theme: 'Engineering Solutions for Industry 2030',
  institution: 'Mepco Schlenk Engineering College (Autonomous), Sivakasi',
  eventDateLabel: 'February 25–26, 2027',
  eventDateShort: 'FEB 25–26, 2027',
  eligibilityLabel: '2nd & 3rd Year · 1st Year MCA',
  timezone: 'Asia/Kolkata',
} as const;

export const AUTH_CONFIG = {
  allowedEmailDomain: '@mepcoeng.ac.in',
  otpLength: 6,
  otpValiditySeconds: 300,
  resendCooldownSeconds: 60,
} as const;

/**
 * Provisional roll number pattern.
 * Must start with 24 (Third Year), 25 (Second Year), or 26 (First Year MCA), 3 to 8 alphanumeric chars total.
 * Kept centralized because exact institutional roll number format should be confirmed by organizers.
 */
export const ROLL_NUMBER_CONFIG = {
  pattern: /^(24|25|26)[A-Z0-9]{1,6}$/,
  maxLength: 8,
  prefixToYear: {
    '24': 3 as const,
    '25': 2 as const,
  },
} as const;

export const TEAM_RULES = {
  minConfirmedMembers: 4,
  maxConfirmedMembers: 6,
  teamNameMinLength: 3,
  teamNameMaxLength: 50,
} as const;

/**
 * Configurable academic departments (distinct from the 7 Problem Statement domains).
 */
export const DEFAULT_DEPARTMENTS: AcademicDepartment[] = [
  { code: 'CSE', name: 'Computer Science and Engineering', is_active: true },
  { code: 'IT', name: 'Information Technology', is_active: true },
  { code: 'AIDS', name: 'Artificial Intelligence and Data Science', is_active: true },
  { code: 'ECE', name: 'Electronics and Communication Engineering', is_active: true },
  { code: 'EEE', name: 'Electrical and Electronics Engineering', is_active: true },
  { code: 'MECH', name: 'Mechanical Engineering', is_active: true },
  { code: 'CIVIL', name: 'Civil Engineering', is_active: true },
  { code: 'BME', name: 'Biomedical Engineering', is_active: true },
  { code: 'BT', name: 'Biotechnology', is_active: true },
  { code: 'MCA', name: 'Master of Computer Applications', is_active: true },
];

export const DEFAULT_SECTIONS: AcademicSection[] = [
  { code: 'A', label: 'Section A', is_active: true },
  { code: 'B', label: 'Section B', is_active: true },
  { code: 'C', label: 'Section C', is_active: true },
  { code: 'D', label: 'Section D', is_active: true },
];
