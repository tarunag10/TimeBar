import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  calculatorInputSchema,
  CLAIM_TYPES,
  dateFieldSchema,
  validateDateInline,
  validateDateRange,
} from '../calculatorSchema';
import { rules } from '@/lib/rules';

const FROZEN_DATE = new Date('2025-01-15T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_DATE);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('calculatorInputSchema', () => {
  it('accepts every claim type defined by the rules and types', () => {
    expect(CLAIM_TYPES).toHaveLength(Object.keys(rules).length);
    for (const claimType of CLAIM_TYPES) {
      const parsed = calculatorInputSchema.safeParse({
        claimType,
        answers: { accrual_date: '2020-01-01' },
      });
      expect(parsed.success, `${claimType} rejected`).toBe(true);
    }
    expect([...CLAIM_TYPES].sort()).toEqual(Object.keys(rules).sort());
  });

  it('accepts string, boolean and undefined answer values', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2020-01-01',
        disability_at_accrual: false,
        acknowledgment_date: undefined,
      },
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects an unknown claim type', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'not_a_claim',
      answers: {},
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects missing answers and non-scalar answer values', () => {
    expect(calculatorInputSchema.safeParse({ claimType: 'simple_contract' }).success).toBe(false);
    expect(
      calculatorInputSchema.safeParse({
        claimType: 'simple_contract',
        answers: { nested: { value: 1 } },
      }).success
    ).toBe(false);
    expect(
      calculatorInputSchema.safeParse({
        claimType: 'simple_contract',
        answers: { amount: 100 },
      }).success
    ).toBe(false);
  });
});

describe('dateFieldSchema', () => {
  it('accepts YYYY-MM-DD dates', () => {
    expect(dateFieldSchema.safeParse('2020-02-29').success).toBe(true);
  });

  it('rejects wrong formats', () => {
    for (const value of ['2020-1-1', '01/01/2020', '20200101', '2020-01-01T00:00:00Z', '']) {
      expect(dateFieldSchema.safeParse(value).success, value).toBe(false);
    }
  });

  it('rejects unparseable dates', () => {
    expect(dateFieldSchema.safeParse('2020-13-45').success).toBe(false);
  });
});

describe('validateDateRange', () => {
  it('accepts dates within 1900-2100', () => {
    expect(validateDateRange('1900-01-01')).toBeNull();
    expect(validateDateRange('2020-06-15')).toBeNull();
    expect(validateDateRange('2100-12-31')).toBeNull();
  });

  it('reports years before 1900', () => {
    expect(validateDateRange('1899-12-31')).toContain('1900 or later');
  });

  it('reports years after 2100', () => {
    expect(validateDateRange('2101-01-01')).toContain('2100 or earlier');
  });

  it('reports format errors when the year cannot be read', () => {
    expect(validateDateRange('not-a-date')).toContain('Invalid date format');
  });
});

describe('validateDateInline', () => {
  it('returns null for a valid past date', () => {
    expect(validateDateInline('2020-01-01')).toBeNull();
  });

  it('reports malformed dates', () => {
    expect(validateDateInline('01/01/2020')).toBe('Enter the date in DD/MM/YYYY format.');
    expect(validateDateInline('2020-13-45')).toContain('Invalid date');
  });

  it('reports range errors', () => {
    expect(validateDateInline('1899-01-01')).toContain('1900 or later');
  });

  it('reports future dates relative to today', () => {
    expect(validateDateInline('2025-01-16')).toContain('future');
    expect(validateDateInline('2025-01-15')).toBeNull();
  });

  it('enforces mustBeAfter ordering and supports a custom label', () => {
    expect(
      validateDateInline('2019-12-31', { mustBeAfter: '2020-01-01', afterLabel: 'the accrual date' })
    ).toContain('must not be before the accrual date');
    expect(
      validateDateInline('2020-01-01', { mustBeAfter: '2020-01-01', afterLabel: 'the accrual date' })
    ).toBeNull();
    expect(validateDateInline('2019-12-31', { mustBeAfter: '2020-01-01' })).toContain(
      'the earlier date'
    );
  });
});
