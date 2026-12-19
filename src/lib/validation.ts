import { z } from 'zod';
import { AUTH_CONFIG, ROLL_NUMBER_CONFIG, TEAM_RULES } from '../config/constants';
import type { StudyYear } from '../types/database';

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Strict domain check: rejects lookalike domains, subdomains, or extra @ symbols.
 */
export function isAllowedMepcoEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [localPart, domainPart] = parts;
  if (!localPart || !/^[a-z0-9._+-]+$/i.test(localPart)) return false;
  return `@${domainPart}` === AUTH_CONFIG.allowedEmailDomain;
}

export function normalizeRollNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function deriveYearFromRoll(rawRoll: string, departmentCode?: string): StudyYear | null {
  const normalized = normalizeRollNumber(rawRoll);
  if (!ROLL_NUMBER_CONFIG.pattern.test(normalized)) return null;
  const prefix = normalized.slice(0, 2);
  if (departmentCode === 'MCA') {
    return prefix === '26' ? 1 : null;
  }
  return ROLL_NUMBER_CONFIG.prefixToYear[prefix as keyof typeof ROLL_NUMBER_CONFIG.prefixToYear] ?? null;
}

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your college email address.')
  .email('Enter a valid email address.')
  .refine(isAllowedMepcoEmail, {
    message: `Only official ${AUTH_CONFIG.allowedEmailDomain} college email addresses are permitted.`,
  });

export const rollNumberSchema = z
  .string()
  .transform(normalizeRollNumber)
  .refine((val) => val.length >= 3 && val.length <= ROLL_NUMBER_CONFIG.maxLength, {
    message: `Roll number must be 3 to ${ROLL_NUMBER_CONFIG.maxLength} characters.`,
  })
  .refine((val) => ROLL_NUMBER_CONFIG.pattern.test(val), {
    message: 'Roll number must start with 24 (3rd Year), 25 (2nd Year), or 26 (1st Year MCA) followed by alphanumeric characters.',
  });

export const profileSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(80, 'Full name must be 80 characters or fewer.')
      .regex(/^[a-zA-Z.\s'-]+$/, 'Use letters, spaces, periods, apostrophes, or hyphens only.'),
    roll_number: rollNumberSchema,
    department_code: z.string().min(1, 'Select your academic department.'),
    section_code: z.string().min(1, 'Select your section.'),
  })
  .superRefine((values, ctx) => {
    const roll = normalizeRollNumber(values.roll_number);
    if (values.department_code === 'MCA' && !roll.startsWith('26')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['roll_number'],
        message: 'MCA eligibility is open to 1st Year (26...) students only.',
      });
    } else if (values.department_code && values.department_code !== 'MCA' && roll.startsWith('26')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['roll_number'],
        message: 'Roll numbers starting with 26 are valid for 1st Year MCA only. 2nd & 3rd Year students must start with 25 or 24.',
      });
    }
  });

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const teamNameSchema = z.object({
  team_name: z
    .string()
    .trim()
    .min(TEAM_RULES.teamNameMinLength, `Team name must be at least ${TEAM_RULES.teamNameMinLength} characters.`)
    .max(TEAM_RULES.teamNameMaxLength, `Team name must be ${TEAM_RULES.teamNameMaxLength} characters or fewer.`)
    .regex(/^[a-zA-Z0-9\s\-_&'.]+$/, 'Team name contains unsupported characters.'),
});

export type TeamNameFormValues = z.infer<typeof teamNameSchema>;
