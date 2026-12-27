import { format } from 'date-fns';
import { Rule } from '@/types/rules';
import { ModifierResult } from './modifiers';

function formatDate(date: Date): string {
  return format(date, 'd MMMM yyyy');
}

export function buildExplanation(
  rule: Rule,
  answers: Record<string, string | boolean | undefined>,
  startDate: Date,
  baseExpiry: Date,
  modifierResult: ModifierResult,
  longstopExpiry?: Date | null,
  longstopApplied?: boolean,
): string[] {
  const steps: string[] = [];

  // Step 1: Claim type
  steps.push(`Selected claim type: ${rule.title}`);

  // Step 2: Base period
  steps.push(
    `Base limitation period: ${rule.basePeriod.value} ${rule.basePeriod.unit} (${rule.statuteRef.act}, ${rule.statuteRef.section})`
  );

  // Step 3: Start date
  if (rule.startRule === 'later_of_accrual_or_knowledge') {
    const knowledgeKnown = answers.knowledge_date_known;
    if (knowledgeKnown === true && answers.knowledge_date) {
      const accrualStr = formatDate(startDate);
      steps.push(
        `Start date: ${accrualStr} (later of date of injury and date of knowledge)`
      );
    } else {
      steps.push(`Start date: ${formatDate(startDate)} (date of injury)`);
    }
  } else if (rule.startRule === 'knowledge_with_longstop') {
    const knowledgeKnown = answers.knowledge_date_known;
    const knowledgeStatute = rule.claimType === 'product_liability' ? 's.11A' : 's.14A';
    const primaryStatute = rule.claimType === 'product_liability'
      ? 's.11A Limitation Act 1980'
      : 's.2 and s.14A Limitation Act 1980';
    if (knowledgeKnown === true && answers.knowledge_date) {
      steps.push(
        `Primary rule: later of ${rule.basePeriod.value} ${rule.basePeriod.unit} from accrual and 3 years from date of knowledge (${primaryStatute})`
      );
    } else {
      steps.push(
        `Primary rule: ${rule.basePeriod.value} ${rule.basePeriod.unit} from accrual (knowledge date not available for ${knowledgeStatute} alternative)`
      );
    }
  } else if (rule.startRule === 'publication') {
    steps.push(`Start date: ${formatDate(startDate)} (date of publication)`);
  } else {
    steps.push(`Start date: ${formatDate(startDate)} (date of accrual)`);
  }

  // Step 4: Modifiers
  if (modifierResult.appliedModifiers.length > 0) {
    for (const mod of modifierResult.appliedModifiers) {
      steps.push(`Modifier applied: ${mod}`);
    }
  } else {
    steps.push('No limitation modifiers applied');
  }

  // Step 5: Final date
  const finalExpiry = longstopApplied && longstopExpiry
    ? longstopExpiry
    : (modifierResult.adjustedExpiry || baseExpiry);
  steps.push(`Base expiry date: ${formatDate(baseExpiry)}`);
  if (modifierResult.adjustedExpiry) {
    steps.push(`Adjusted expiry date: ${formatDate(modifierResult.adjustedExpiry)}`);
  }
  if (longstopExpiry) {
    steps.push(`Longstop date: ${formatDate(longstopExpiry)}`);
    if (longstopApplied) {
      steps.push('Longstop applied: final date capped by longstop');
    }
  }
  steps.push(`Likely limitation expiry: ${formatDate(finalExpiry)}`);
  if (rule.claimType === 'hra_claim') {
    steps.push('Counting: HRA s.7(5) includes the date of the act; stricter procedural deadlines and equitable extension require review.');
  } else steps.push(
    `Counting: the day of accrual is excluded (exclusive counting). The expiry date of ${formatDate(finalExpiry)} is the last day on which proceedings may be issued — the claim is in time if issued on or before that date. Verify court opening hours and issue formalities before relying on the final day.`
  );

  // Step 6: Warnings
  if (modifierResult.warnings.length > 0) {
    for (const warning of modifierResult.warnings) {
      steps.push(`Warning: ${warning}`);
    }
  }

  return steps;
}
