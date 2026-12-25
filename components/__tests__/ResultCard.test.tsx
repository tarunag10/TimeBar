import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ResultCard from '../ResultCard';
import { CalculationResult, ScenarioTimeline } from '@/types/rules';

function scenario(overrides: Partial<ScenarioTimeline>): ScenarioTimeline {
  return {
    id: 'calculated',
    label: 'Calculated Date',
    expiryDate: '2027-06-15',
    daysRemaining: -400,
    riskBand: 'medium',
    basis: 'Primary engine output using the facts currently entered.',
    ...overrides,
  };
}

function makeResult(overrides: Partial<CalculationResult> = {}): CalculationResult {
  return {
    status: 'live',
    primaryExpiryDate: '2027-06-15',
    daysRemaining: 100,
    urgencyLevel: 'important',
    confidenceLevel: 'high',
    scenarioSummary: 'The claim appears in time.',
    nextActions: ['Maintain active monitoring and re-check limitation if facts change.'],
    reviewChecklist: ['Accrual/start date supported by documentary evidence.'],
    proceduralMilestones: [],
    scenarioTimelines: [],
    statuteRefs: [{ act: 'Limitation Act 1980', section: 's.5', label: 'Simple contract' }],
    explanationSteps: [],
    warnings: [],
    appliedModifiers: [],
    ruleVersion: '1.0.0',
    ...overrides,
  };
}

const props = {
  claimType: 'simple_contract',
  accrualDate: '2020-01-01',
  answers: { accrual_date: '2020-01-01' },
};

describe('ResultCard', () => {
  it('renders the calculated expiry date, days remaining and confidence', () => {
    const scenarios: ScenarioTimeline[] = [
      scenario({ id: 'earliest_risk', label: 'Earliest Risk Date', expiryDate: '2026-01-01', daysRemaining: -35, riskBand: 'high', basis: 'Strict accrual-based reading.' }),
      scenario({ expiryDate: '2027-06-15', daysRemaining: 100 }),
    ];
    render(
      <ResultCard
        {...props}
        result={makeResult({ scenarioTimelines: scenarios })}
      />
    );

    expect(screen.getByText('15 June 2027')).toBeInTheDocument();
    expect(screen.getByText('100 days remaining')).toBeInTheDocument();
    expect(screen.getByText('Confidence: high')).toBeInTheDocument();
    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByText(/Base date: 15 June 2027/)).toBeInTheDocument();

    // Scenario model distinguishes the earliest risk date from the calculated date.
    expect(screen.getByText('Earliest Risk Date')).toBeInTheDocument();
    expect(screen.getByText('Calculated Date')).toBeInTheDocument();
    expect(screen.getAllByText(/risk$/i).length).toBeGreaterThanOrEqual(2);
  });

  it('renders the adjusted expiry date and applied modifiers', () => {
    render(
      <ResultCard
        {...props}
        result={makeResult({
          adjustedExpiryDate: '2028-01-10',
          appliedModifiers: ['Disability (s.28 Limitation Act 1980)'],
        })}
      />
    );

    expect(screen.getByText('10 January 2028')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Base date: 15 June 2027 · Disability (s.28 Limitation Act 1980)'
      )
    ).toBeInTheDocument();
  });

  it('renders the manual review state and its warnings', () => {
    render(
      <ResultCard
        {...props}
        result={makeResult({
          status: 'manual_review',
          primaryExpiryDate: undefined,
          daysRemaining: undefined,
          urgencyLevel: 'critical',
          confidenceLevel: 'low',
          warnings: ['Disability status is uncertain — manual review required.'],
          scenarioSummary: 'This scenario requires specialist legal review.',
        })}
      />
    );

    expect(screen.getByText('Manual Review Required')).toBeInTheDocument();
    expect(screen.getByText('Confidence: low')).toBeInTheDocument();
    expect(screen.getByText('REVIEW')).toBeInTheDocument();
    expect(
      screen.getByText('Disability status is uncertain — manual review required.')
    ).toBeInTheDocument();
    expect(screen.queryByText('15 June 2027')).not.toBeInTheDocument();
  });

  it('renders days overdue for an expired claim', () => {
    render(
      <ResultCard
        {...props}
        result={makeResult({
          status: 'expired',
          primaryExpiryDate: '2025-01-10',
          daysRemaining: -5,
          urgencyLevel: 'critical',
          confidenceLevel: 'medium',
        })}
      />
    );

    expect(screen.getByText('5 days overdue')).toBeInTheDocument();
    expect(screen.getByText('EXPIRED')).toBeInTheDocument();
    expect(screen.getByText('Confidence: medium')).toBeInTheDocument();
  });

  it('renders "Expires today" from status', () => {
    render(
      <ResultCard
        {...props}
        result={makeResult({
          status: 'expires_today',
          daysRemaining: 0,
          urgencyLevel: 'critical',
        })}
      />
    );
    expect(screen.getByText('Expires today')).toBeInTheDocument();
  });
});
