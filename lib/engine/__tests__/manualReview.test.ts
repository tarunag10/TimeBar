import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { checkManualReview } from '../manualReview';
import { rules } from '@/lib/rules';
import { Rule } from '@/types/rules';

const FROZEN_DATE = new Date('2025-01-15T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_DATE);
});

afterEach(() => {
  vi.useRealTimers();
});

function trigger(claimType: Rule['claimType'], answers: Record<string, string | boolean | undefined>) {
  return checkManualReview(rules[claimType], answers);
}

function expectManualReview(
  claimType: Rule['claimType'],
  answers: Record<string, string | boolean | undefined>,
  warningText: string
) {
  const result = trigger(claimType, answers);
  expect(result).not.toBeNull();
  expect(result!.status).toBe('manual_review');
  expect(result!.confidenceLevel).toBe('low');
  expect(result!.urgencyLevel).toBe('critical');
  expect(result!.warnings.some((w) => w.includes(warningText))).toBe(true);
  expect(result!.explanationSteps.some((s) => s.includes('Selected claim type:'))).toBe(true);
  expect(result!.explanationSteps[result!.explanationSteps.length - 1]).toContain(
    'Manual review required'
  );
  expect(result!.reviewChecklist.length).toBeGreaterThan(0);
  expect(result!.nextActions.length).toBeGreaterThan(0);
  expect(result!.proceduralMilestones.length).toBeGreaterThan(0);
  expect(result!.scenarioTimelines).toEqual([]);
  expect(result!.statuteRefs).toEqual([rules[claimType].statuteRef]);
  expect(result!.appliedModifiers).toEqual([]);
  expect(result!.ruleVersion).toBe(rules[claimType].version);
  return result!;
}

describe('checkManualReview — returns null when nothing triggers', () => {
  it('returns null for a clean scenario', () => {
    expect(
      trigger('simple_contract', {
        accrual_date: '2020-01-01',
        disability_at_accrual: false,
        fraud_concealment: false,
        acknowledgment: false,
        part_payment: false,
      })
    ).toBeNull();
  });
});

describe('checkManualReview — trigger conditions', () => {
  it('flags uncertain disability status', () => {
    const r = expectManualReview(
      'simple_contract',
      { disability_at_accrual: 'unsure' },
      'uncertainty about whether the claimant was under a disability'
    );
    expect(r.explanationSteps).toContain('Disability status is uncertain — manual review required.');
  });

  it('flags ongoing disability with no cease date', () => {
    const r = expectManualReview(
      'simple_contract',
      { disability_at_accrual: true },
      'Disability is ongoing and no cease date is available.'
    );
    expect(r.explanationSteps).toContain('Ongoing disability — limitation period suspended.');
  });

  it('does not flag ongoing disability when a cease date is provided', () => {
    expect(
      trigger('simple_contract', {
        disability_at_accrual: true,
        disability_ceased_date: '2021-01-01',
      })
    ).toBeNull();
  });

  it('flags latent damage for tort_non_pi claims', () => {
    const r = expectManualReview(
      'tort_non_pi',
      { latent_damage: true },
      's.14A Limitation Act 1980 (Latent Damage Act 1986)'
    );
    expect(r.explanationSteps).toContain('Possible latent damage — standard 6-year rule may not apply.');
  });

  it('ignores latent_damage for non-tort claims', () => {
    expect(trigger('simple_contract', { latent_damage: true })).toBeNull();
  });

  it('flags multiple publications for defamation', () => {
    expectManualReview(
      'defamation',
      { multiple_publications: true },
      'single publication rule under s.8 Defamation Act 2013'
    );
  });

  it('flags unknown knowledge date for personal injury', () => {
    expectManualReview(
      'personal_injury',
      { knowledge_date_known: false },
      's.11/s.14 Limitation Act 1980'
    );
  });

  it('flags unknown knowledge date for professional negligence', () => {
    expectManualReview(
      'professional_negligence',
      { knowledge_date_known: false },
      's.14A knowledge-based period'
    );
  });

  it('flags multiple interest periods for mortgage interest claims', () => {
    expectManualReview(
      'mortgage_interest',
      { multiple_interest_periods: true },
      'period-by-period analysis of each arrears tranche'
    );
  });

  it('flags judgment enforcement older than 6 years', () => {
    expectManualReview(
      'judgment_enforcement',
      { accrual_date: '2010-01-01' },
      'More than 6 years has elapsed since the judgment date.'
    );
  });

  it('does not flag judgment enforcement within 6 years or without a date', () => {
    expect(trigger('judgment_enforcement', { accrual_date: '2024-01-01' })).toBeNull();
    expect(trigger('judgment_enforcement', {})).toBeNull();
  });

  it('flags fraudulent breach of trust under s.21(1)(a)', () => {
    expectManualReview('breach_of_trust', { fraudulent_breach: true }, 's.21(1)(a)');
  });

  it('flags trust property recovery under s.21(1)(b)', () => {
    expectManualReview('breach_of_trust', { trust_property_recovery: true }, 's.21(1)(b)');
  });

  it('flags uncertain fraud/concealment/mistake status', () => {
    const r = expectManualReview(
      'simple_contract',
      { fraud_concealment: 'unsure' },
      'uncertainty about whether fraud, concealment, or mistake is relevant'
    );
    expect(r.explanationSteps).toContain(
      'Fraud/concealment/mistake status uncertain — manual review required.'
    );
  });

  it('combines multiple triggered conditions into one result', () => {
    const r = trigger('simple_contract', {
      disability_at_accrual: true,
      fraud_concealment: 'unsure',
    })!;
    expect(r.warnings).toHaveLength(2);
    expect(r.explanationSteps.length).toBeGreaterThan(3);
  });
});

describe('checkManualReview — claim-specific guidance', () => {
  it('adds s.14A/s.14B next action for professional negligence', () => {
    const r = trigger('professional_negligence', { knowledge_date_known: false })!;
    expect(r.nextActions.some((a) => a.includes('s.14A knowledge date and s.14B longstop'))).toBe(true);
  });

  it('adds s.21 next action for breach of trust', () => {
    const r = trigger('breach_of_trust', { fraudulent_breach: true })!;
    expect(r.nextActions.some((a) => a.includes('s.21 no-limitation exceptions'))).toBe(true);
  });

  it('adds CPR enforcement action for judgment enforcement', () => {
    const r = trigger('judgment_enforcement', { accrual_date: '2010-01-01' })!;
    expect(r.nextActions.some((a) => a.includes('Review CPR requirements for enforcement'))).toBe(true);
  });

  it('adds publication checklist item for defamation', () => {
    const r = trigger('defamation', { multiple_publications: true })!;
    expect(r.reviewChecklist.some((c) => c.includes('single-publication or multiple-publication'))).toBe(true);
  });

  it('adds tranche checklist item for mortgage interest', () => {
    const r = trigger('mortgage_interest', { multiple_interest_periods: true })!;
    expect(r.reviewChecklist.some((c) => c.includes('separate periods where interest accrued in tranches'))).toBe(true);
  });

  it('adds registered-land checklist item for recovery of land', () => {
    const r = trigger('recovery_of_land', { disability_at_accrual: 'unsure' })!;
    expect(r.reviewChecklist.some((c) => c.includes('Land Registration Act 2002'))).toBe(true);
  });
});
