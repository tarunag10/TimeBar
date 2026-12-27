import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  calculatorInputSchema,
  dateFieldSchema,
  isValidIsoDate,
  parseIsoDateStrict,
  validateDateInline,
} from '../calculatorSchema';

const FROZEN_DATE = new Date('2025-01-15T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_DATE);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('strict calendar dates', () => {
  it('accepts real dates including leap days', () => {
    for (const value of ['1900-01-01', '2020-02-29', '2024-02-29', '2100-12-31']) {
      expect(isValidIsoDate(value), value).toBe(true);
      expect(dateFieldSchema.safeParse(value).success, value).toBe(true);
    }
  });

  it('rejects dates that JS Date would otherwise roll over', () => {
    for (const value of ['2020-02-30', '2020-02-31', '2021-02-29', '2020-04-31', '2020-06-31']) {
      expect(isValidIsoDate(value), value).toBe(false);
      expect(dateFieldSchema.safeParse(value).success, value).toBe(false);
    }
  });

  it('parses to local midnight and round-trips', () => {
    const parsed = parseIsoDateStrict('2020-02-29');
    expect(parsed).not.toBeNull();
    expect(parsed!.getFullYear()).toBe(2020);
    expect(parsed!.getMonth()).toBe(1);
    expect(parsed!.getDate()).toBe(29);
    expect(parseIsoDateStrict('2020-02-30')).toBeNull();
  });

  it('validateDateInline rejects impossible dates with an actionable message', () => {
    expect(validateDateInline('2020-02-31')).toContain('Invalid date');
    expect(validateDateInline('2021-02-29', { mustBeAfter: '2020-01-01' })).toContain('Invalid date');
    expect(validateDateInline('2020-02-29')).toBeNull();
  });
});

describe('calculatorInputSchema validates answer dates', () => {
  it('accepts valid date answers', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2020-02-29',
        knowledge_date_known: true,
        knowledge_date: '2020-06-01',
      },
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects an impossible accrual date with the field path and value', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'simple_contract',
      answers: { accrual_date: '2020-02-31' },
    });
    expect(parsed.success).toBe(false);
    const message = parsed.error!.issues.map((i) => i.message).join(' ');
    expect(message).toContain('accrual_date');
    expect(message).toContain('2020-02-31');
    expect(parsed.error!.issues[0].path).toEqual(['answers', 'accrual_date']);
  });

  it('rejects an impossible date on any known date field', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'professional_negligence',
      answers: {
        accrual_date: '2020-01-01',
        act_or_omission_date: '2019-02-29',
        knowledge_date_known: true,
        knowledge_date: '2021-01-01',
      },
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues.map((i) => i.path.join('.'))).toContain('answers.act_or_omission_date');
  });

  it('leaves non-date string answers alone', () => {
    const parsed = calculatorInputSchema.safeParse({
      claimType: 'personal_injury',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: 'unsure',
        disability_at_accrual: 'unsure',
      },
    });
    expect(parsed.success).toBe(true);
  });
});
