import { z } from 'zod';
import { format } from 'date-fns';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Strictly validate a `YYYY-MM-DD` calendar date.
 *
 * `new Date('2020-02-31')` rolls over to 2 March and `Date`-based checks happily
 * accept it, while `date-fns` `parseISO` returns an Invalid Date that later
 * crashes `format()`. This helper checks the round-trip so only real calendar
 * dates pass (including leap days such as 2020-02-29).
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Parse a `YYYY-MM-DD` string into a local-midnight Date, or return null when
 * the string is not a real calendar date. Dates are constructed in local time
 * to match `date-fns` `parseISO` used by the engine.
 */
export function parseIsoDateStrict(value: string): Date | null {
  if (!isValidIsoDate(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  return new Date(year, month - 1, day);
}

const dateString = z
  .string()
  .regex(ISO_DATE_PATTERN, 'Date must be in YYYY-MM-DD format')
  .refine(isValidIsoDate, { message: 'Invalid date' });

/**
 * All supported claim types. Kept in sync with `Rule['claimType']` in
 * `types/rules.ts`; a mismatch here silently fails validation in `calculate()`.
 */
export const CLAIM_TYPES = [
  'simple_contract',
  'tort_non_pi',
  'personal_injury',
  'defamation',
  'deed_specialty',
  'professional_negligence',
  'debt_recovery',
  'contribution',
  'recovery_of_land',
  'breach_of_trust',
  'judgment_enforcement',
  'mortgage_principal',
  'mortgage_interest',
  'clinical_negligence',
  'fatal_accident',
  'product_liability',
  'conversion',
  'unjust_enrichment',
  'latent_damage',
  'hra_claim',
] as const;

/**
 * Answer keys that carry dates. Values must be real `YYYY-MM-DD` calendar dates
 * when provided (the engine parses them with `parseISO`, which returns an
 * Invalid Date for e.g. `2020-02-31` and would throw during formatting).
 */
export const DATE_ANSWER_KEYS = [
  'accrual_date',
  'act_or_omission_date',
  'knowledge_date',
  'discovery_date',
  'disability_ceased_date',
  'acknowledgment_date',
  'part_payment_date',
] as const;

export const calculatorInputSchema = z
  .object({
    claimType: z.enum(CLAIM_TYPES),
    answers: z.record(z.string(), z.union([z.string(), z.boolean(), z.undefined()])),
  })
  .superRefine((input, ctx) => {
    if (input.answers.section32_ground !== undefined && !['deliberate_concealment', 'fraud', 'mistake', 'unsure', ''].includes(input.answers.section32_ground as string)) {
      ctx.addIssue({ code: 'custom', path: ['answers', 'section32_ground'], message: 'Unknown section 32 ground' });
    }
    for (const key of ['knowledge_date_known','disability_at_accrual','fraud_concealment','acknowledgment','part_payment','liquidated_claim_confirmed','latent_damage','multiple_publications','multiple_interest_periods','fraudulent_breach','trust_property_recovery']) {
      const value = input.answers[key];
      if (value !== undefined && typeof value !== 'boolean' && value !== 'unsure') {
        ctx.addIssue({code:'custom',path:['answers',key],message:'Expected yes, no or unsure'});
      }
    }
    for (const key of DATE_ANSWER_KEYS) {
      const value = input.answers[key];
      if (value !== undefined && (typeof value !== 'string' || (value !== '' && !isValidIsoDate(value)))) {
        ctx.addIssue({
          code: 'custom',
          path: ['answers', key],
          message: `${key}: "${value}" is not a valid date (expected YYYY-MM-DD, e.g. 2020-02-29)`,
        });
      }
    }
  });

export const dateFieldSchema = dateString;

/** Minimum year for date inputs — dates before 1900 are almost certainly errors */
export const DATE_MIN_YEAR = 1900;
/** Maximum year for date inputs — dates after 2100 are almost certainly errors */
export const DATE_MAX_YEAR = 2100;

/**
 * Validate that a date string falls within a reasonable year range.
 * Returns an error message or null if valid.
 */
export function validateDateRange(dateStr: string): string | null {
  const year = parseInt(dateStr.slice(0, 4), 10);
  if (isNaN(year)) return 'Invalid date format.';
  if (year < DATE_MIN_YEAR) return `Year must be ${DATE_MIN_YEAR} or later. Dates before ${DATE_MIN_YEAR} are not accepted.`;
  if (year > DATE_MAX_YEAR) return `Year must be ${DATE_MAX_YEAR} or earlier. Dates after ${DATE_MAX_YEAR} are not accepted.`;
  return null;
}

export function validateDateNotFuture(dateStr: string): string | null {
  // Compare lexicographically to avoid UTC vs local timezone issues
  // with new Date('YYYY-MM-DD') parsing as midnight UTC.
  const today = format(new Date(), 'yyyy-MM-dd');
  if (dateStr > today) {
    return 'Date cannot be in the future for an accrual event that has already occurred.';
  }
  return null;
}

export function validateDateOrder(earlierStr: string, laterStr: string, context: string): string | null {
  // Compare lexicographically to avoid timezone parsing issues
  if (laterStr < earlierStr) {
    return `${context}: the second date cannot be before the first date.`;
  }
  return null;
}

/**
 * Comprehensive inline date validation for a single field.
 * Checks: format, real calendar date, range (1900–2100), future date, and
 * optional date ordering. Returns the first error found, or null if valid.
 */
export function validateDateInline(
  dateStr: string,
  options?: { mustBeAfter?: string; afterLabel?: string }
): string | null {
  // Format check
  if (!ISO_DATE_PATTERN.test(dateStr)) {
    return 'Enter the date in DD/MM/YYYY format.';
  }
  if (!isValidIsoDate(dateStr)) {
    return 'Invalid date. Please enter a valid date.';
  }

  // Range check
  const rangeError = validateDateRange(dateStr);
  if (rangeError) return rangeError;

  // Future date check (warning, not hard block for accrual_date)
  const futureError = validateDateNotFuture(dateStr);
  if (futureError) return futureError;

  // Date ordering check
  if (options?.mustBeAfter) {
    const label = options.afterLabel ?? 'the earlier date';
    const orderError = validateDateOrder(options.mustBeAfter, dateStr, `This date must not be before ${label}`);
    if (orderError) return orderError;
  }

  return null;
}
