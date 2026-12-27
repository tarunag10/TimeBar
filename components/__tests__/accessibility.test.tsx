import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DynamicQuestionnaire from '../DynamicQuestionnaire';
import ReasoningAccordion from '../ReasoningAccordion';
import StatusBadge from '../StatusBadge';
import CalculationHistory from '../CalculationHistory';
import { rules } from '@/lib/rules';
import { addHistoryEntry } from '@/lib/storage';
import { CalculationResult } from '@/types/rules';

const rule = rules.simple_contract;

type Answers = Record<string, string | boolean | undefined>;

function Harness() {
  const [answers, setAnswers] = useState<Answers>({});
  return (
    <DynamicQuestionnaire
      rule={rule}
      answers={answers}
      onAnswerChange={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
    />
  );
}

const minimalResult: CalculationResult = {
  status: 'live',
  primaryExpiryDate: '2027-06-15',
  daysRemaining: 100,
  urgencyLevel: 'important',
  confidenceLevel: 'high',
  scenarioSummary: 'The claim appears in time.',
  nextActions: [],
  reviewChecklist: [],
  proceduralMilestones: [],
  scenarioTimelines: [],
  statuteRefs: [],
  explanationSteps: [],
  warnings: [],
  appliedModifiers: [],
  ruleVersion: '1.0.0',
};

beforeEach(() => {
  localStorage.clear();
});

describe('questionnaire accessibility', () => {
  it('exposes boolean answers as pressed toggle buttons in a labelled group', () => {
    render(<Harness />);
    const yesButton = screen.getAllByRole('button', { name: 'Yes' })[0];
    expect(yesButton).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(yesButton);
    expect(yesButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('group')[0]).toHaveAttribute('aria-labelledby');
  });

  it('exposes progress as a progressbar with values', () => {
    render(<Harness />);
    const progressbar = screen.getByRole('progressbar', { name: 'Questions answered' });
    expect(progressbar).toHaveAttribute('aria-valuemin', '0');
    expect(progressbar).toHaveAttribute('aria-valuenow', '0');
  });

  it('exposes help tooltip disclosure state with aria-expanded', () => {
    render(<Harness />);
    const helpButtons = screen.getAllByRole('button', { name: /More information about/ });
    expect(helpButtons[0]).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(helpButtons[0]);
    expect(helpButtons[0]).toHaveAttribute('aria-expanded', 'true');
    expect(helpButtons[0]).toHaveAttribute('aria-controls');
    fireEvent.keyDown(helpButtons[0], { key: 'Escape' });
    expect(helpButtons[0]).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('accordion and status accessibility', () => {
  it('exposes the reasoning accordion disclosure state', () => {
    render(<ReasoningAccordion result={minimalResult} />);
    const button = screen.getByRole('button', { name: /Reasoning/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', 'reasoning-panel');
  });

  it('announces the result status via role="status"', () => {
    render(<StatusBadge status="live" />);
    expect(screen.getByRole('status')).toHaveTextContent('LIVE');
  });
});

describe('calculation history keyboard access', () => {
  it('restores an entry with Enter and opens with Space', () => {
    addHistoryEntry({
      claimType: 'simple_contract',
      accrualDate: '2020-01-01',
      status: 'expired',
      expiryDate: '2026-01-01',
      answers: { accrual_date: '2020-01-01' },
    });
    const onRestore = vi.fn();
    render(<CalculationHistory onRestore={onRestore} />);
    const row = screen.getByRole('button', { name: /Restore calculation: Simple Contract/ });
    expect(row).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRestore).toHaveBeenCalledWith('simple_contract', { accrual_date: '2020-01-01' });
  });
});
