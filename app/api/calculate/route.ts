import { NextResponse } from 'next/server';
import { calculate } from '@/lib/engine/calculate';
import { calculatorInputSchema } from '@/lib/validation/calculatorSchema';
import {
  APP_VERSION,
  JURISDICTION,
  JURISDICTION_NOTE,
  LEGAL_DISCLAIMER,
} from '@/lib/meta';

/**
 * POST /api/calculate — deterministic JSON output for integration and audit.
 * Body: { claimType: string, answers: Record<string, string | boolean> }.
 * Returns the CalculationResult plus rule/app versions and legal disclaimers.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const parsed = calculatorInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Invalid calculation input.',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const result = calculate(parsed.data);
  return NextResponse.json({
    result,
    meta: {
      appVersion: APP_VERSION,
      ruleVersion: result.ruleVersion,
      jurisdiction: JURISDICTION,
      jurisdictionNote: JURISDICTION_NOTE,
      disclaimer: LEGAL_DISCLAIMER,
    },
  });
}
