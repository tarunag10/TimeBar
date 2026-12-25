import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DynamicQuestionnaire from '../DynamicQuestionnaire';
import { rules } from '@/lib/rules';

const rule = rules.simple_contract;
const initialVisibleCount = rule.questions.filter((q) => !q.showWhen).length;

type Answers = Record<string, string | boolean | undefined>;

function Harness({
  initialAnswers = {},
  onAnswerChange,
}: {
  initialAnswers?: Answers;
  onAnswerChange?: (id: string, value: string | boolean | undefined) => void;
}) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  return (
    <DynamicQuestionnaire
      rule={rule}
      answers={answers}
      onAnswerChange={(id, value) => {
        onAnswerChange?.(id, value);
        setAnswers((prev) => ({ ...prev, [id]: value }));
      }}
    />
  );
}

describe('DynamicQuestionnaire', () => {
  it('renders all initially visible questions and the progress counter', () => {
    render(<Harness />);
    expect(screen.getByText(`0 of ${initialVisibleCount}`)).toBeInTheDocument();
    expect(screen.getByLabelText('Date of breach')).toBeInTheDocument();
    // Conditional question is hidden until its dependency is answered.
    expect(screen.queryByLabelText('Date disability ceased')).not.toBeInTheDocument();
  });

  it('shows and hides conditional questions based on answers', () => {
    render(<Harness />);

    const disableQuestionIndex = rule.questions.findIndex((q) => q.id === 'disability_at_accrual');
    const yesButton = screen.getAllByRole('button', { name: 'Yes' })[
      rule.questions.slice(0, disableQuestionIndex).filter((q) => q.type === 'boolean' && !q.showWhen).length
    ];
    fireEvent.click(yesButton);

    expect(screen.getByLabelText('Date disability ceased')).toBeInTheDocument();
    expect(screen.getByText(`1 of ${initialVisibleCount + 1}`)).toBeInTheDocument();

    // "No" hides it again.
    fireEvent.click(screen.getAllByRole('button', { name: 'No' })[0]);
    expect(screen.queryByLabelText('Date disability ceased')).not.toBeInTheDocument();
  });

  it('reports answer changes through onAnswerChange', () => {
    const onAnswerChange = vi.fn();
    render(<Harness onAnswerChange={onAnswerChange} />);

    // disability_at_accrual is the first boolean question rendered.
    fireEvent.click(screen.getAllByRole('button', { name: 'Yes' })[0]);
    expect(onAnswerChange).toHaveBeenCalledWith('disability_at_accrual', true);

    const accrualInput = screen.getByLabelText('Date of breach');
    fireEvent.change(accrualInput, { target: { value: '2020-01-01' } });
    expect(onAnswerChange).toHaveBeenCalledWith('accrual_date', '2020-01-01');
  });

  it('supports "Unsure" answers', () => {
    const onAnswerChange = vi.fn();
    render(<Harness onAnswerChange={onAnswerChange} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Unsure' })[0]);
    expect(onAnswerChange).toHaveBeenCalledWith('disability_at_accrual', 'unsure');
  });

  it('marks required questions with an accessible required indicator', () => {
    render(<Harness />);
    expect(screen.getAllByLabelText('required').length).toBeGreaterThan(0);
  });

  it('validates date range on blur', async () => {
    render(<Harness initialAnswers={{ accrual_date: '2020-01-01' }} />);
    const input = screen.getByLabelText('Date of breach');
    fireEvent.change(input, { target: { value: '1899-01-01' } });
    fireEvent.blur(input);
    expect(await screen.findByText(/Year must be 1900 or later/)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('validates date ordering relative to the accrual date on blur', async () => {
    render(
      <Harness
        initialAnswers={{ accrual_date: '2020-01-01', disability_at_accrual: true }}
      />
    );
    const input = screen.getByLabelText('Date disability ceased');
    fireEvent.change(input, { target: { value: '2019-06-01' } });
    fireEvent.blur(input);
    expect(await screen.findByText(/must not be before the accrual date/)).toBeInTheDocument();
  });

  it('clears the error for a valid date', async () => {
    render(
      <Harness
        initialAnswers={{ accrual_date: '2020-01-01', disability_at_accrual: true }}
      />
    );
    const input = screen.getByLabelText('Date disability ceased');
    fireEvent.change(input, { target: { value: '2019-06-01' } });
    fireEvent.blur(input);
    expect(await screen.findByText(/must not be before the accrual date/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '2021-06-01' } });
    fireEvent.blur(input);
    expect(screen.queryByText(/must not be before the accrual date/)).not.toBeInTheDocument();
  });
});
