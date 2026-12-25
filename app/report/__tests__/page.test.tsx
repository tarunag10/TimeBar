import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { format, parseISO } from 'date-fns';
import ReportPage from '../page';
import { calculate } from '@/lib/engine/calculate';
import { encodeShareState } from '@/lib/share';

let searchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParams,
}));

beforeEach(() => {
  searchParams = new URLSearchParams();
});

describe('ReportPage', () => {
  it('renders the invalid-link state when no share parameter is present', () => {
    render(<ReportPage />);
    expect(screen.getByText('Invalid Report Link')).toBeInTheDocument();
  });

  it('renders the invalid-link state for a corrupted share parameter', () => {
    searchParams = new URLSearchParams('s=not-a-valid-state');
    render(<ReportPage />);
    expect(screen.getByText('Invalid Report Link')).toBeInTheDocument();
  });

  it('renders the report using the same calculation as the engine', () => {
    const answers = { accrual_date: '2020-01-01', disability_at_accrual: false };
    const state = { claimType: 'simple_contract', answers };
    const expected = calculate({ claimType: 'simple_contract', answers });
    searchParams = new URLSearchParams(`s=${encodeShareState(state)}`);

    render(<ReportPage />);

    expect(screen.getByText('TimeBar — Limitation Period Report')).toBeInTheDocument();
    expect(screen.getByText(/Simple Contract · Limitation Act 1980, s\.5/)).toBeInTheDocument();
    expect(screen.getByText('Result Summary')).toBeInTheDocument();
    expect(
      screen.getAllByText(format(parseISO(expected.primaryExpiryDate!), 'd MMMM yyyy')).length
    ).toBeGreaterThan(0);
    expect(screen.getByText(expected.status.replace('_', ' ').toUpperCase())).toBeInTheDocument();
    expect(screen.getByText(expected.scenarioSummary)).toBeInTheDocument();
    expect(screen.getByText('Reasoning Trail')).toBeInTheDocument();
    expect(screen.getAllByText(/Selected claim type: Simple Contract/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Accrual date: 1 January 2020/)).toBeInTheDocument();
    expect(screen.getByText('Statute References')).toBeInTheDocument();
    expect(screen.getAllByText(/Limitation Act 1980, s\.5/).length).toBeGreaterThan(0);
  });

  it('renders manual review warnings when the engine returns manual review', () => {
    const state = {
      claimType: 'simple_contract',
      answers: { accrual_date: '2020-01-01', disability_at_accrual: 'unsure' },
    };
    const expected = calculate({ claimType: 'simple_contract', answers: state.answers });
    searchParams = new URLSearchParams(`s=${encodeShareState(state)}`);

    render(<ReportPage />);

    expect(expected.status).toBe('manual_review');
    expect(screen.getByText('MANUAL REVIEW')).toBeInTheDocument();
    expect(screen.getByText('Warnings')).toBeInTheDocument();
    expect(screen.getAllByText(/uncertainty about whether the claimant was under a disability/).length).toBeGreaterThan(0);
  });
});
