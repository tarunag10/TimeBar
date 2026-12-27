import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { calculate } from '@/lib/engine/calculate';
import { CalculationInput, CalculationResult } from '@/types/rules';

/**
 * Deterministic eval runner for TimeBar.
 *
 * Each case file under `evals/cases/*.json` holds golden cases:
 *   { id, claimType, asOf, answers, expect: { ... } }
 * The engine is deterministic given a frozen `asOf` date, so these run without
 * network, LLM calls or snapshots. `npm test` runs them in CI; `npm run eval`
 * runs only this suite.
 */

type Expected = {
  status?: CalculationResult['status'];
  ruleVersion?: string;
  primaryExpiryDate?: string;
  adjustedExpiryDate?: string | null;
  daysRemaining?: number;
  appliedModifiersContains?: string[];
  warningsContain?: string[];
  warningsAbsent?: string[];
  scenarioLatestExpiryDate?: string;
};

type EvalCase = {
  id: string;
  claimType: string;
  asOf: string;
  answers: Record<string, string | boolean>;
  expect: Expected;
};

type EvalFile = { description: string; cases: EvalCase[] };

const casesDir = path.resolve(__dirname, 'cases');
const caseFiles = fs
  .readdirSync(casesDir)
  .filter((file) => file.endsWith('.json'))
  .sort();

function loadCases(): { file: string; evalCase: EvalCase }[] {
  const loaded: { file: string; evalCase: EvalCase }[] = [];
  for (const file of caseFiles) {
    const parsed = JSON.parse(fs.readFileSync(path.join(casesDir, file), 'utf8')) as EvalFile;
    for (const evalCase of parsed.cases) {
      loaded.push({ file, evalCase });
    }
  }
  return loaded;
}

const allCases = loadCases();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TimeBar golden evals', () => {
  it('has case files with unique case ids', () => {
    expect(caseFiles.length).toBeGreaterThanOrEqual(3);
    const ids = allCases.map(({ evalCase }) => evalCase.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(allCases.length).toBeGreaterThanOrEqual(40);
  });

  it.each(allCases.map(({ file, evalCase }) => [`${file} :: ${evalCase.id}`, evalCase] as const))(
    '%s',
    (_label, evalCase) => {
      vi.setSystemTime(new Date(`${evalCase.asOf}T12:00:00Z`));
      const result = calculate({
        claimType: evalCase.claimType as CalculationInput['claimType'],
        answers: evalCase.answers,
      });
      const expected = evalCase.expect;

      if (expected.status !== undefined) {
        expect(result.status, 'status').toBe(expected.status);
      }
      if (expected.ruleVersion !== undefined) {
        expect(result.ruleVersion, 'ruleVersion').toBe(expected.ruleVersion);
      }
      if (expected.primaryExpiryDate !== undefined) {
        expect(result.primaryExpiryDate, 'primaryExpiryDate').toBe(expected.primaryExpiryDate);
      }
      if ('adjustedExpiryDate' in expected) {
        expect(result.adjustedExpiryDate ?? null, 'adjustedExpiryDate').toBe(expected.adjustedExpiryDate);
      }
      if (expected.daysRemaining !== undefined) {
        expect(result.daysRemaining, 'daysRemaining').toBe(expected.daysRemaining);
      }
      for (const modifier of expected.appliedModifiersContains ?? []) {
        expect(result.appliedModifiers.join(' | '), `appliedModifiers contains "${modifier}"`).toContain(modifier);
      }
      const warningText = result.warnings.join(' | ');
      for (const warning of expected.warningsContain ?? []) {
        expect(warningText, `warnings contain "${warning}"`).toContain(warning);
      }
      for (const warning of expected.warningsAbsent ?? []) {
        expect(warningText, `warnings absent "${warning}"`).not.toContain(warning);
      }
      if (expected.scenarioLatestExpiryDate !== undefined) {
        const latest = result.scenarioTimelines.find((s) => s.id === 'latest_arguable');
        expect(latest?.expiryDate, 'latest_arguable expiry').toBe(expected.scenarioLatestExpiryDate);
      }
    }
  );
});
