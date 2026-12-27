import { NextResponse } from 'next/server';
import { rules } from '@/lib/rules';
import {
  APP_NAME,
  APP_VERSION,
  JURISDICTION,
  JURISDICTION_LABEL,
  JURISDICTION_NOTE,
  LEGAL_DISCLAIMER,
} from '@/lib/meta';

/** GET /api/meta — service metadata, rule versions and legal disclaimers. */
export function GET() {
  return NextResponse.json({
    name: APP_NAME,
    appVersion: APP_VERSION,
    jurisdiction: JURISDICTION,
    jurisdictionLabel: JURISDICTION_LABEL,
    jurisdictionNote: JURISDICTION_NOTE,
    disclaimer: LEGAL_DISCLAIMER,
    ruleCount: Object.keys(rules).length,
    rules: Object.values(rules).map((rule) => ({
      claimType: rule.claimType,
      title: rule.title,
      statuteRef: rule.statuteRef,
      version: rule.version,
      lastReviewed: rule.lastReviewed,
      basePeriod: rule.basePeriod,
    })),
  });
}
