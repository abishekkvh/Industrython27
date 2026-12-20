import { describe, expect, it } from 'vitest';
import { getErrorMessage, isRegistrationWindowOpen } from '../lib/format';
import {
  deriveYearFromRoll,
  emailSchema,
  isAllowedMepcoEmail,
  normalizeEmail,
  normalizeRollNumber,
  profileSchema,
  rollNumberSchema,
  teamNameSchema,
} from '../lib/validation';

describe('College Email Domain Validation', () => {
  it('accepts exact @mepcoeng.ac.in addresses regardless of case or surrounding whitespace', () => {
    expect(isAllowedMepcoEmail('24CS001@mepcoeng.ac.in')).toBe(true);
    expect(isAllowedMepcoEmail('  student.name@MEPCOENG.AC.IN  ')).toBe(true);
    expect(normalizeEmail('  24CS001@MEPCOENG.AC.IN ')).toBe('24cs001@mepcoeng.ac.in');
    expect(emailSchema.safeParse('25ece12@mepcoeng.ac.in').success).toBe(true);
  });

  it('rejects lookalike, subdomain, and external email domains', () => {
    const invalidEmails = [
      'student@gmail.com',
      'student@mepcoeng.ac.in.evil.com',
      'student@sub.mepcoeng.ac.in',
      'student@mepcoeng.in',
      'student@mepco-eng.ac.in',
      'mepcoeng.ac.in',
      '',
    ];
    for (const email of invalidEmails) {
      expect(isAllowedMepcoEmail(email)).toBe(false);
      expect(emailSchema.safeParse(email).success).toBe(false);
    }
  });
});

describe('Roll Number & Year Derivation', () => {
  it('normalizes and accepts valid 2nd, 3rd year, and 1st year MCA roll numbers', () => {
    expect(normalizeRollNumber(' 24cs042 ')).toBe('24CS042');
    expect(rollNumberSchema.safeParse('24CS042').success).toBe(true);
    expect(rollNumberSchema.safeParse('25ECE18').success).toBe(true);
    expect(rollNumberSchema.safeParse('26MCA001').success).toBe(true);
    expect(rollNumberSchema.safeParse('24IT9').success).toBe(true);
  });

  it('derives year 3 for 24 prefix, year 2 for 25 prefix, and year 1 for 26 prefix in MCA', () => {
    expect(deriveYearFromRoll('24CS042')).toBe(3);
    expect(deriveYearFromRoll('25EEE10')).toBe(2);
    expect(deriveYearFromRoll('26MCA001', 'MCA')).toBe(1);
    expect(deriveYearFromRoll('25MCA001', 'MCA')).toBeNull();
    expect(deriveYearFromRoll('24MCA001', 'MCA')).toBeNull();
    expect(deriveYearFromRoll('23CS001')).toBeNull();
    expect(deriveYearFromRoll('26CS001')).toBeNull();
    expect(deriveYearFromRoll('26CS001', 'CSE')).toBeNull();
  });

  it('rejects ineligible prefixes and malformed roll numbers', () => {
    expect(rollNumberSchema.safeParse('23CS001').success).toBe(false);
    expect(rollNumberSchema.safeParse('27CS001').success).toBe(false);
    expect(rollNumberSchema.safeParse('24').success).toBe(false);
    expect(rollNumberSchema.safeParse('24CS001234').success).toBe(false);
    expect(rollNumberSchema.safeParse('24-CS-01').success).toBe(false);
  });

  it('validates complete academic profile schema including MCA 1st year (26...) restriction', () => {
    expect(
      profileSchema.safeParse({
        full_name: 'Aaravinth S',
        roll_number: '24CS042',
        department_code: 'CSE',
        section_code: 'A',
      }).success
    ).toBe(true);

    expect(
      profileSchema.safeParse({
        full_name: 'Kavin M',
        roll_number: '26MCA012',
        department_code: 'MCA',
        section_code: 'A',
      }).success
    ).toBe(true);

    expect(
      profileSchema.safeParse({
        full_name: 'Kavin M',
        roll_number: '25MCA012',
        department_code: 'MCA',
        section_code: 'A',
      }).success
    ).toBe(false);

    expect(
      profileSchema.safeParse({
        full_name: 'Kavin M',
        roll_number: '24MCA012',
        department_code: 'MCA',
        section_code: 'A',
      }).success
    ).toBe(false);

    expect(
      profileSchema.safeParse({
        full_name: 'Arjun P',
        roll_number: '26CS001',
        department_code: 'CSE',
        section_code: 'A',
      }).success
    ).toBe(false);

    expect(
      profileSchema.safeParse({
        full_name: 'A',
        roll_number: '24CS042',
        department_code: 'CSE',
        section_code: 'A',
      }).success
    ).toBe(false);
  });

  it('validates team name length', () => {
    expect(teamNameSchema.safeParse({ team_name: 'Quantum Builders' }).success).toBe(true);
    expect(teamNameSchema.safeParse({ team_name: 'AB' }).success).toBe(false);
  });

  it('extracts messages from Supabase PostgrestError plain objects and maps unique constraint errors cleanly', () => {
    expect(
      getErrorMessage({ code: 'P0001', message: 'Registration window is currently closed.' }, 'Fallback')
    ).toBe('Registration window is currently closed.');

    expect(
      getErrorMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "uq_pending_invite_per_team_student"',
      })
    ).toBe('This student already has a pending invitation from your team.');

    expect(
      getErrorMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "uq_active_team_name_ci"',
      })
    ).toBe('A team with this name already exists. Please choose a different team name.');

    expect(
      isRegistrationWindowOpen({
        id: 1,
        event_name: 'Mepco TechSprint',
        event_date: '2027-02-25',
        registration_enabled: false,
        registration_opens_at: null,
        registration_closes_at: null,
        updated_at: '',
      }).open
    ).toBe(false);
  });
});
