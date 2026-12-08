import { describe, expect, it } from 'vitest';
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
  it('normalizes and accepts valid 2nd and 3rd year roll numbers', () => {
    expect(normalizeRollNumber(' 24cs042 ')).toBe('24CS042');
    expect(rollNumberSchema.safeParse('24CS042').success).toBe(true);
    expect(rollNumberSchema.safeParse('25ECE18').success).toBe(true);
    expect(rollNumberSchema.safeParse('24IT9').success).toBe(true);
  });

  it('derives year 3 for 24 prefix and year 2 for 25 prefix', () => {
    expect(deriveYearFromRoll('24CS042')).toBe(3);
    expect(deriveYearFromRoll('25EEE10')).toBe(2);
    expect(deriveYearFromRoll('23CS001')).toBeNull();
    expect(deriveYearFromRoll('26CS001')).toBeNull();
  });

  it('rejects 1st year, 4th year, and malformed roll numbers', () => {
    expect(rollNumberSchema.safeParse('23CS001').success).toBe(false);
    expect(rollNumberSchema.safeParse('26CS001').success).toBe(false);
    expect(rollNumberSchema.safeParse('24').success).toBe(false);
    expect(rollNumberSchema.safeParse('24CS001234').success).toBe(false);
    expect(rollNumberSchema.safeParse('24-CS-01').success).toBe(false);
  });

  it('validates complete academic profile schema', () => {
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
});
