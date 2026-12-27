import { parseISO } from 'date-fns';
import { Rule } from '@/types/rules';
import { addPeriod } from './utils';

export type ModifierResult = {
  adjustedExpiry: Date | null;
  appliedModifiers: string[];
  warnings: string[];
};

const ACK_LABEL = 'Acknowledgment — fresh accrual (s.29 Limitation Act 1980)';
const PAY_LABEL = 'Part payment — fresh accrual (s.29 Limitation Act 1980)';

type FreshAccrualEvent = {
  date: Date;
  appliedLabel: string;
  barredWarning: string;
  precedesWarning: string;
};

export function applyModifiers(
  rule: Rule,
  answers: Record<string, string | boolean | undefined>,
  startDate: Date,
  baseExpiry: Date,
): ModifierResult {
  // Start from the base expiry: modifiers are postponements or fresh accruals,
  // so they may only extend the period, never shorten it.
  let expiry = baseExpiry;
  const appliedModifiers: string[] = [];
  const warnings: string[] = [];

  // Disability postponement — s.28 Limitation Act 1980.
  // Where the claimant was under a disability at accrual, the action may be
  // brought within the base period running from the date the disability ceased
  // (or death, whichever first; death is not modelled here).
  if (
    rule.supportedModifiers.includes('disability') &&
    answers.disability_at_accrual === true
  ) {
    const ceasedStr = answers.disability_ceased_date as string | undefined;
    if (ceasedStr) {
      const ceasedDate = parseISO(ceasedStr);
      // Section 28(1) defaults to six years, subject to express exceptions
      // for defamation (4A), contribution (5), injury/death (6) and product liability (7).
      const years = rule.claimType === 'defamation' ? 1 : rule.claimType === 'contribution' ? 2 :
        ['personal_injury', 'clinical_negligence', 'fatal_accident', 'product_liability'].includes(rule.claimType) ? 3 : 6;
      let disabilityExpiry = addPeriod(ceasedDate, { unit: 'years', value: years });
      // Section 28(4): 30-year disability-only outer limit for land or money charged on land.
      if (['recovery_of_land', 'mortgage_principal', 'mortgage_interest'].includes(rule.claimType)) {
        const cap = addPeriod(startDate, { unit: 'years', value: 30 });
        if (disabilityExpiry > cap) disabilityExpiry = cap;
      }
      if (disabilityExpiry.getTime() > expiry.getTime()) {
        expiry = disabilityExpiry;
        appliedModifiers.push('Disability (s.28 Limitation Act 1980)');
      } else if (ceasedDate.getTime() < startDate.getTime()) {
        warnings.push(
          'Disability ceased date precedes the accrual date. The s.28 Limitation Act 1980 extension does not extend the base period, so the base expiry has been retained.'
        );
      }
    } else {
      warnings.push(
        'Disability is ongoing. The limitation period does not run while the claimant is under a disability. A definitive expiry date cannot be calculated until disability ceases.'
      );
    }
  }

  // Fraud / concealment / mistake postponement — s.32 Limitation Act 1980.
  // Time runs from the date the claimant discovered (or could with reasonable
  // diligence have discovered) the fraud, concealment or mistake. A discovery
  // date before accrual is not a postponement: the period still runs from accrual.
  if (
    rule.supportedModifiers.includes('fraud_concealment_mistake') &&
    answers.fraud_concealment === true
  ) {
    const discoveryStr = answers.discovery_date as string | undefined;
    if (discoveryStr) {
      const discoveryDate = parseISO(discoveryStr);
      const effectiveStart = discoveryDate.getTime() > startDate.getTime() ? discoveryDate : startDate;
      const fraudExpiry = addPeriod(effectiveStart, rule.basePeriod);
      if (fraudExpiry.getTime() > expiry.getTime()) {
        expiry = fraudExpiry;
        appliedModifiers.push('Fraud/concealment/mistake postponement (s.32 Limitation Act 1980)');
      }
    } else {
      warnings.push(
        'Fraud, concealment, or mistake indicated but discovery date not provided. Cannot calculate postponed limitation period.'
      );
    }
  }

  // Acknowledgment and part payment — fresh accrual from the date of the
  // acknowledgment or payment (s.29(5) Limitation Act 1980). Under s.29(7) a
  // right of action once barred is not revived by a later acknowledgment or
  // payment, so each event is applied chronologically only if it falls within
  // the period running at that date.
  const events: FreshAccrualEvent[] = [];

  if (
    rule.supportedModifiers.includes('acknowledgment') &&
    answers.acknowledgment === true
  ) {
    const ackStr = answers.acknowledgment_date as string | undefined;
    if (ackStr) {
      events.push({
        date: parseISO(ackStr),
        appliedLabel: ACK_LABEL,
        barredWarning:
          'Acknowledgment was made after the claim was already time-barred. A barred claim is not revived by a later acknowledgment (s.29(7) Limitation Act 1980).',
        precedesWarning:
          'Acknowledgment date precedes the accrual date. This acknowledgment cannot cause fresh accrual.',
      });
    } else {
      warnings.push(
        'Acknowledgment indicated but acknowledgment date not provided. Fresh accrual could not be calculated.'
      );
    }
  }

  if (
    rule.supportedModifiers.includes('part_payment') &&
    answers.part_payment === true
  ) {
    const payStr = answers.part_payment_date as string | undefined;
    if (payStr) {
      events.push({
        date: parseISO(payStr),
        appliedLabel: PAY_LABEL,
        barredWarning:
          'Part payment was made after the claim was already time-barred. A barred claim is not revived by a later payment (s.29(7) Limitation Act 1980).',
        precedesWarning:
          'Part payment date precedes the accrual date. This payment cannot cause fresh accrual.',
      });
    } else {
      warnings.push(
        'Part payment indicated but part payment date not provided. Fresh accrual could not be calculated.'
      );
    }
  }

  events.sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const event of events) {
    if (event.date.getTime() < startDate.getTime()) {
      warnings.push(event.precedesWarning);
      continue;
    }
    if (event.date.getTime() > expiry.getTime()) {
      warnings.push(event.barredWarning);
      continue;
    }
    const freshExpiry = addPeriod(event.date, rule.basePeriod);
    if (freshExpiry.getTime() > expiry.getTime()) {
      expiry = freshExpiry;
      appliedModifiers.push(event.appliedLabel);
    }
  }

  // Only return an adjusted expiry when it is later than the base expiry.
  const adjusted = expiry.getTime() > baseExpiry.getTime() ? expiry : null;

  return {
    adjustedExpiry: adjusted,
    appliedModifiers,
    warnings,
  };
}
