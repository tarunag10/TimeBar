import { describe, it, expect } from 'vitest';
import { buildExplanation } from '../explain';
import { buildScenarioTimelines } from '../scenarios';
import { rules } from '@/lib/rules';
import { ModifierResult } from '@/lib/engine/modifiers';

// ────────────────────────────────────────────
// explain.ts
// ────────────────────────────────────────────
const noModifiers: ModifierResult = {
  adjustedExpiry: null,
  appliedModifiers: [],
  warnings: [],
};

describe('buildExplanation — base steps', () => {
  it('explains the claim type, base period and accrual start date', () => {
    const steps = buildExplanation(
      rules.simple_contract,
      {},
      new Date('2020-01-15'),
      new Date('2026-01-15'),
      noModifiers
    );
    expect(steps[0]).toBe('Selected claim type: Simple Contract');
    expect(steps[1]).toBe(
      'Base limitation period: 6 years (Limitation Act 1980, s.5)'
    );
    expect(steps[2]).toBe('Start date: 15 January 2020 (date of accrual)');
    expect(steps).toContain('No limitation modifiers applied');
    expect(steps).toContain('Base expiry date: 15 January 2026');
    expect(steps).toContain('Likely limitation expiry: 15 January 2026');
  });

  it('describes the publication start rule for defamation', () => {
    const steps = buildExplanation(
      rules.defamation,
      {},
      new Date('2020-03-01'),
      new Date('2021-03-01'),
      noModifiers
    );
    expect(steps).toContain('Start date: 1 March 2020 (date of publication)');
  });

  it('describes the later-of knowledge start rule when knowledge is known', () => {
    const steps = buildExplanation(
      rules.personal_injury,
      { knowledge_date_known: true, knowledge_date: '2020-02-01' },
      new Date('2020-02-01'),
      new Date('2023-02-01'),
      noModifiers
    );
    expect(steps).toContain(
      'Start date: 1 February 2020 (later of date of injury and date of knowledge)'
    );
  });

  it('falls back to the injury start date when knowledge is unknown', () => {
    const steps = buildExplanation(
      rules.personal_injury,
      { knowledge_date_known: false },
      new Date('2020-01-01'),
      new Date('2023-01-01'),
      noModifiers
    );
    expect(steps).toContain('Start date: 1 January 2020 (date of injury)');
  });

  it('describes the knowledge_with_longstop primary rule with and without knowledge', () => {
    const withKnowledge = buildExplanation(
      rules.professional_negligence,
      { knowledge_date_known: true, knowledge_date: '2021-06-01' },
      new Date('2020-01-01'),
      new Date('2026-01-01'),
      noModifiers,
      new Date('2035-01-01'),
      false
    );
    expect(withKnowledge).toContain(
      'Primary rule: later of 6 years from accrual and 3 years from date of knowledge (s.2 and s.14A Limitation Act 1980)'
    );
    expect(withKnowledge).toContain('Longstop date: 1 January 2035');

    const withoutKnowledge = buildExplanation(
      rules.professional_negligence,
      { knowledge_date_known: false },
      new Date('2020-01-01'),
      new Date('2026-01-01'),
      noModifiers
    );
    expect(withoutKnowledge).toContain(
      'Primary rule: 6 years from accrual (knowledge date not available for s.14A alternative)'
    );
  });
});

describe('buildExplanation — modifiers, longstop and warnings', () => {
  it('lists applied modifiers and the adjusted expiry date', () => {
    const steps = buildExplanation(
      rules.simple_contract,
      {},
      new Date('2020-01-01'),
      new Date('2026-01-01'),
      {
        adjustedExpiry: new Date('2028-05-10'),
        appliedModifiers: ['Acknowledgment — fresh accrual (s.29 Limitation Act 1980)'],
        warnings: [],
      }
    );
    expect(steps).toContain(
      'Modifier applied: Acknowledgment — fresh accrual (s.29 Limitation Act 1980)'
    );
    expect(steps).toContain('Adjusted expiry date: 10 May 2028');
    expect(steps).toContain('Likely limitation expiry: 10 May 2028');
  });

  it('caps the final date at the longstop when applied', () => {
    const steps = buildExplanation(
      rules.professional_negligence,
      {},
      new Date('2005-01-01'),
      new Date('2011-01-01'),
      {
        adjustedExpiry: new Date('2014-01-01'),
        appliedModifiers: [],
        warnings: [],
      },
      new Date('2020-01-01'),
      true
    );
    expect(steps).toContain('Longstop date: 1 January 2020');
    expect(steps).toContain('Longstop applied: final date capped by longstop');
    expect(steps).toContain('Likely limitation expiry: 1 January 2020');
  });

  it('prefixes each modifier warning with "Warning:"', () => {
    const steps = buildExplanation(
      rules.simple_contract,
      {},
      new Date('2020-01-01'),
      new Date('2026-01-01'),
      {
        adjustedExpiry: null,
        appliedModifiers: [],
        warnings: ['Disability is ongoing.', 'Acknowledgment date precedes the accrual date.'],
      }
    );
    expect(steps).toContain('Warning: Disability is ongoing.');
    expect(steps).toContain('Warning: Acknowledgment date precedes the accrual date.');
  });
});

// ────────────────────────────────────────────
// scenarios.ts (ranking + longstop interaction)
// ────────────────────────────────────────────
describe('buildScenarioTimelines', () => {
  const rule = rules.simple_contract;
  const baseExpiry = new Date('2026-01-01');
  const finalExpiry = new Date('2026-01-01');

  it('returns no scenarios without an accrual date', () => {
    expect(buildScenarioTimelines(rule, {}, baseExpiry, finalExpiry, null, null)).toEqual([]);
  });

  it('produces ordered earliest, calculated and latest scenarios', () => {
    const scenarios = buildScenarioTimelines(
      rule,
      { accrual_date: '2020-01-01' },
      baseExpiry,
      finalExpiry,
      null,
      null
    );
    expect(scenarios.map((s) => s.id)).toEqual(['earliest_risk', 'calculated', 'latest_arguable']);
    const [earliest, calculated, latest] = scenarios;
    expect(earliest).toMatchObject({ expiryDate: '2026-01-01', riskBand: 'high' });
    expect(calculated).toMatchObject({
      expiryDate: '2026-01-01',
      riskBand: 'medium',
      label: 'Calculated Date',
    });
    expect(latest.expiryDate).toBe('2026-01-01');
    expect(latest.riskBand).toBe('low');
    expect(typeof calculated.daysRemaining).toBe('number');
  });

  it('uses the knowledge date for the latest arguable date when later', () => {
    const pi = rules.personal_injury;
    const scenarios = buildScenarioTimelines(
      pi,
      {
        accrual_date: '2020-01-01',
        knowledge_date_known: true,
        knowledge_date: '2022-01-01',
      },
      new Date('2023-01-01'),
      new Date('2024-01-01'),
      null,
      null
    );
    const latest = scenarios.find((s) => s.id === 'latest_arguable')!;
    expect(latest.expiryDate).toBe('2025-01-01');
    expect(latest.daysRemaining).toBeGreaterThan(
      scenarios.find((s) => s.id === 'calculated')!.daysRemaining
    );
  });

  it('lets sustained modifiers move the latest arguable date later', () => {
    const scenarios = buildScenarioTimelines(
      rule,
      { accrual_date: '2020-01-01' },
      baseExpiry,
      finalExpiry,
      new Date('2028-01-01'),
      null
    );
    expect(scenarios).toHaveLength(3);
    const latest = scenarios.find((s) => s.id === 'latest_arguable')!;
    expect(latest.expiryDate).toBe('2028-01-01');
    expect(latest.basis).toContain('postponement/fresh-accrual');
    expect(scenarios.map((s) => s.id)).toEqual(['earliest_risk', 'calculated', 'latest_arguable']);
  });

  it('caps the earliest risk date at the longstop for knowledge_with_longstop rules', () => {
    const pn = rules.professional_negligence;
    const scenarios = buildScenarioTimelines(
      pn,
      { accrual_date: '2015-01-01', act_or_omission_date: '2000-01-01' },
      new Date('2021-01-01'),
      new Date('2021-01-01'),
      null,
      new Date('2015-01-01')
    );
    const earliest = scenarios.find((s) => s.id === 'earliest_risk')!;
    // accrual + 6y = 2021 exceeds the 15-year longstop = 2015
    expect(earliest.expiryDate).toBe('2015-01-01');
  });

  it('caps the latest arguable knowledge date at the longstop', () => {
    const pn = rules.professional_negligence;
    const scenarios = buildScenarioTimelines(
      pn,
      {
        accrual_date: '2000-01-01',
        act_or_omission_date: '2000-01-01',
        knowledge_date_known: true,
        knowledge_date: '2019-01-01',
      },
      new Date('2006-01-01'),
      new Date('2010-01-01'),
      null,
      new Date('2015-01-01')
    );
    const latest = scenarios.find((s) => s.id === 'latest_arguable')!;
    expect(latest.expiryDate).toBe('2015-01-01');
    expect(latest.basis).toContain('longstop');
  });
});
