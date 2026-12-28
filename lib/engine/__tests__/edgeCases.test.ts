import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { calculate } from '../calculate';
import { applyModifiers } from '../modifiers';
import { addPeriod } from '../utils';
import { rules } from '@/lib/rules';

// Freeze time at 2025-01-15T12:00:00Z for deterministic tests.
const FROZEN_DATE = new Date('2025-01-15T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_DATE);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('invalid input handling', () => {
  it('returns manual review instead of throwing for an unknown claim type', () => {
    const result = calculate({ claimType: 'not_a_claim' as never, answers: { accrual_date: '2020-01-01' } });
    expect(result.status).toBe('manual_review');
    expect(result.ruleVersion).toBe('unknown');
    expect(result.warnings[0]).toContain('Invalid input data');
    expect(result.statuteRefs).toEqual([]);
  });

  it('treats prototype keys such as "toString" as unknown claim types', () => {
    const result = calculate({ claimType: 'toString' as never, answers: {} });
    expect(result.status).toBe('manual_review');
    expect(result.ruleVersion).toBe('unknown');
  });

  it('handles impossible calendar dates as validation errors (not a crash)', () => {
    for (const bad of ['2020-02-30', '2020-02-31', '2021-02-29', '2020-04-31', '2020-13-01']) {
      const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: bad } });
      expect(result.status, bad).toBe('manual_review');
      expect(result.warnings.join(' '), bad).toMatch(/not a valid date/);
    }
  });

  it('reports the offending field in the validation warning', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: { accrual_date: '2020-01-01', liquidated_claim_confirmed: true, acknowledgment: true, acknowledgment_date: '2020-02-31' },
    });
    expect(result.status).toBe('manual_review');
    expect(result.warnings.join(' ')).toContain('acknowledgment_date');
  });

  it('accepts a genuinely valid leap day', () => {
    const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2020-02-29' } });
    expect(result.status).not.toBe('manual_review');
    expect(result.primaryExpiryDate).toBe('2026-02-28');
  });

  it('missing accrual date still returns manual review', () => {
    const result = calculate({ claimType: 'simple_contract', answers: {} });
    expect(result.status).toBe('manual_review');
    expect(result.warnings).toContain('Required date information is missing.');
  });
});

describe('date arithmetic — leap years and month ends', () => {
  it('excludes the day of accrual and treats the anniversary as the last day to issue', () => {
    const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2020-06-14' } });
    expect(result.primaryExpiryDate).toBe('2026-06-14');
    expect(result.daysRemaining).toBe(515);
  });

  it('6 years from 29 February 2020 ends on 28 February 2026', () => {
    const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2020-02-29' } });
    expect(result.primaryExpiryDate).toBe('2026-02-28');
  });

  it('6 years from 29 February 2024 ends on 28 February 2030; a 4-year period keeps 29 February', () => {
    const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2024-02-29' } });
    expect(result.primaryExpiryDate).toBe('2030-02-28');
    expect(addPeriod(new Date(2024, 1, 29), { unit: 'years', value: 4 })).toEqual(new Date(2028, 1, 29));
  });

  it('keeps month-end accrual dates on the same day of month', () => {
    const result = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2021-01-31' } });
    expect(result.primaryExpiryDate).toBe('2027-01-31');
  });

  it('clamps a month-end period to the last day of a shorter month (addPeriod months)', () => {
    expect(addPeriod(new Date(2021, 0, 31), { unit: 'months', value: 1 })).toEqual(new Date(2021, 1, 28));
    expect(addPeriod(new Date(2020, 0, 31), { unit: 'months', value: 1 })).toEqual(new Date(2020, 1, 29));
  });

  it('a claim expiring today is live; one day later it is expired', () => {
    const expiryToday = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2019-01-15' } });
    expect(expiryToday.primaryExpiryDate).toBe('2025-01-15');
    expect(expiryToday.daysRemaining).toBe(0);
    expect(expiryToday.status).toBe('expires_today');

    const expiryYesterday = calculate({ claimType: 'simple_contract', answers: { accrual_date: '2019-01-14' } });
    expect(expiryYesterday.primaryExpiryDate).toBe('2025-01-14');
    expect(expiryYesterday.daysRemaining).toBe(-1);
    expect(expiryYesterday.status).toBe('expired');
  });
});

describe('disability postponement (s.28) — must never shorten the base period', () => {
  it('retains the base expiry where the disability ceased long before accrual', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2020-01-01',
        disability_at_accrual: true,
        disability_ceased_date: '2019-06-01',
      },
    });
    expect(result.primaryExpiryDate).toBe('2026-01-01');
    expect(result.adjustedExpiryDate).toBeUndefined();
    expect(result.daysRemaining).toBe(351);
    expect(result.status).toBe('live');
    expect(result.warnings.join(' ')).toContain('Disability ceased date precedes the accrual date');
  });

  it('does not shorten a knowledge-later personal injury period', () => {
    const result = calculate({
      claimType: 'personal_injury',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: true,
        knowledge_date: '2023-06-01',
        disability_at_accrual: true,
        disability_ceased_date: '2021-01-01',
        fraud_concealment: false,
      },
    });
    // Base period: 3 years from date of knowledge (2023-06-01) = 2026-06-01.
    expect(result.primaryExpiryDate).toBe('2026-06-01');
    // Disability ceased 2021-01-01 + 3 years = 2024-01-01, earlier than base.
    expect(result.adjustedExpiryDate).toBeUndefined();
    expect(result.status).toBe('live');
  });

  it('applies the disability extension when it is later than the base expiry', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2010-01-01',
        disability_at_accrual: true,
        disability_ceased_date: '2023-01-01',
      },
    });
    expect(result.adjustedExpiryDate).toBe('2029-01-01');
    expect(result.appliedModifiers).toContain('Disability (s.28 Limitation Act 1980)');
  });
});

describe('acknowledgment and part payment (s.29)', () => {
  it('extends when the acknowledgment is made within the running period', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2023-01-01',
        liquidated_claim_confirmed: true, acknowledgment: true,
        acknowledgment_date: '2024-06-01',
      },
    });
    expect(result.adjustedExpiryDate).toBe('2030-06-01');
    expect(result.appliedModifiers).toContain('Acknowledgment — fresh accrual (s.29 Limitation Act 1980)');
  });

  it('does not revive a claim already barred before the acknowledgment (s.29(7))', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2010-01-01',
        liquidated_claim_confirmed: true, acknowledgment: true,
        acknowledgment_date: '2020-01-01',
      },
    });
    expect(result.primaryExpiryDate).toBe('2016-01-01');
    expect(result.adjustedExpiryDate).toBeUndefined();
    expect(result.status).toBe('expired');
    expect(result.warnings.join(' ')).toContain('s.29(7)');
  });

  it('does not revive a barred claim by part payment', () => {
    const result = calculate({
      claimType: 'debt_recovery',
      answers: {
        accrual_date: '2010-01-01',
        part_payment: true,
        part_payment_date: '2020-01-01',
      },
    });
    expect(result.adjustedExpiryDate).toBeUndefined();
    expect(result.warnings.join(' ')).toContain('Part payment was made after the claim was already time-barred');
  });

  it('chains acknowledgments chronologically when each falls within the extended period', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2023-01-01',
        liquidated_claim_confirmed: true, acknowledgment: true,
        acknowledgment_date: '2024-06-01', // extends to 2030-06-01
        part_payment: true,
        part_payment_date: '2029-06-01', // within extended period, extends to 2035-06-01
      },
    });
    expect(result.adjustedExpiryDate).toBe('2035-06-01');
    expect(result.appliedModifiers).toHaveLength(2);
  });

  it('warns when acknowledgment is indicated without a date', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: { liquidated_claim_confirmed: true, accrual_date: '2023-01-01', acknowledgment: true },
    });
    expect(result.warnings).toContain(
      'Acknowledgment indicated but acknowledgment date not provided. Fresh accrual could not be calculated.'
    );
  });

  it('warns when part payment is indicated without a date', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: { liquidated_claim_confirmed: true, accrual_date: '2023-01-01', part_payment: true },
    });
    expect(result.warnings).toContain(
      'Part payment indicated but part payment date not provided. Fresh accrual could not be calculated.'
    );
  });
});

describe('fraud / concealment (s.32)', () => {
  it('postpones from discovery when discovery is later than accrual', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2020-01-01',
        fraud_concealment: true,
        discovery_date: '2023-01-01',
      },
    });
    expect(result.adjustedExpiryDate).toBe('2029-01-01');
  });

  it('does not shorten the period when discovery predates accrual', () => {
    const result = calculate({
      claimType: 'simple_contract',
      answers: {
        accrual_date: '2020-01-01',
        fraud_concealment: true,
        discovery_date: '2015-01-01',
      },
    });
    expect(result.primaryExpiryDate).toBe('2026-01-01');
    expect(result.adjustedExpiryDate).toBeUndefined();
  });
});

describe('knowledge start rules and "unsure" answers', () => {
  it('knowledge "unsure" on personal injury triggers manual review', () => {
    const result = calculate({
      claimType: 'personal_injury',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: 'unsure',
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.status).toBe('manual_review');
    expect(result.warnings.join(' ')).toContain('uncertainty about the claimant');
  });

  it('knowledge indicated as known but with no date triggers manual review', () => {
    const result = calculate({
      claimType: 'personal_injury',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: true,
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.status).toBe('manual_review');
    expect(result.warnings.join(' ')).toContain('date of knowledge is known but no date was provided');
  });

  it('clinical negligence knowledge unknown triggers manual review', () => {
    const result = calculate({
      claimType: 'clinical_negligence',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: false,
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.status).toBe('manual_review');
  });

  it('an "unsure" answer to another boolean question triggers manual review', () => {
    const result = calculate({
      claimType: 'defamation',
      answers: {
        accrual_date: '2024-01-01',
        multiple_publications: 'unsure',
      },
    });
    expect(result.status).toBe('manual_review');
    expect(result.warnings.join(' ')).toContain('You answered "Unsure"');
  });

  it('knowledge date earlier than accrual uses the accrual date (later-of rule)', () => {
    const result = calculate({
      claimType: 'personal_injury',
      answers: {
        accrual_date: '2022-06-01',
        knowledge_date_known: true,
        knowledge_date: '2020-01-01',
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.primaryExpiryDate).toBe('2025-06-01');
    expect(result.status).toBe('live');
  });
});

describe('longstop caps (s.14B and CPA 1987)', () => {
  it('caps professional negligence at 15 years from the act/omission date', () => {
    const result = calculate({
      claimType: 'professional_negligence',
      answers: {
        act_or_omission_date: '2000-01-01',
        accrual_date: '2015-01-01',
        knowledge_date_known: true,
        knowledge_date: '2020-01-01',
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.adjustedExpiryDate).toBe('2015-01-01');
    expect(result.warnings.join(' ')).toContain('15-year longstop (s.14B Limitation Act 1980)');
    expect(result.appliedModifiers.join(' ')).toContain('Longstop cap (15 years');
  });

  it('product liability longstop is 10 years from supply under the CPA 1987', () => {
    const result = calculate({
      claimType: 'product_liability',
      answers: {
        act_or_omission_date: '2010-01-01',
        accrual_date: '2019-01-01',
        knowledge_date_known: true,
        knowledge_date: '2019-01-01',
        disability_at_accrual: false,
      },
    });
    expect(result.adjustedExpiryDate).toBe('2020-01-01');
    const text = result.warnings.join(' ');
    expect(text).toContain('10-year longstop (s.11A(3) Limitation Act 1980; CPA 1987 s.4)');
    expect(text).not.toContain('15-year longstop');
  });

  it('warns when the act/omission date falls back to the accrual date', () => {
    const result = calculate({
      claimType: 'professional_negligence',
      answers: {
        accrual_date: '2020-01-01',
        knowledge_date_known: true,
        knowledge_date: '2021-01-01',
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.warnings.join(' ')).toContain('Act/omission date not provided');
  });

  it('product liability "latest arguable" scenario uses the 3-year base period, not 6 years', () => {
    const result = calculate({
      claimType: 'product_liability',
      answers: {
        act_or_omission_date: '2020-01-01',
        accrual_date: '2020-01-01',
        knowledge_date_known: true,
        knowledge_date: '2021-01-01',
        disability_at_accrual: false,
      },
    });
    expect(result.primaryExpiryDate).toBe('2024-01-01');
    const latest = result.scenarioTimelines.find((s) => s.id === 'latest_arguable');
    expect(latest?.expiryDate).toBe('2024-01-01');
  });

  it('applies a modifier only when it is later than the base expiry', () => {
    const rule = rules.simple_contract;
    const baseExpiry = new Date(2026, 0, 1);
    const result = applyModifiers(
      rule,
      { disability_at_accrual: true, disability_ceased_date: '2019-01-01' },
      new Date(2020, 0, 1),
      baseExpiry
    );
    expect(result.adjustedExpiry).toBeNull();
    expect(result.appliedModifiers).toEqual([]);
  });
});

describe('claim-specific discretion warnings', () => {
  it('clinical negligence includes the s.33 discretion warning', () => {
    const result = calculate({
      claimType: 'clinical_negligence',
      answers: {
        accrual_date: '2024-01-01',
        knowledge_date_known: true,
        knowledge_date: '2024-01-01',
        disability_at_accrual: false,
        fraud_concealment: false,
      },
    });
    expect(result.warnings.join(' ')).toContain('s.33 Limitation Act 1980');
  });

  it('fatal accident includes the s.33 discretion warning', () => {
    const result = calculate({
      claimType: 'fatal_accident',
      answers: {
        accrual_date: '2024-01-01',
        knowledge_date_known: true,
        knowledge_date: '2024-01-01',
        disability_at_accrual: false,
      },
    });
    expect(result.warnings.join(' ')).toContain('s.33 Limitation Act 1980');
  });
});
