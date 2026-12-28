import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextResponse } from 'next/server';
import { GET } from '../meta/route';
import { POST } from '../calculate/route';
import { APP_VERSION, LEGAL_DISCLAIMER } from '@/lib/meta';

const FROZEN_DATE = new Date('2025-01-15T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_DATE);
});

afterEach(() => {
  vi.useRealTimers();
});

function post(body: unknown) {
  return POST(
    new Request('http://localhost:3000/api/calculate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
}

describe('GET /api/meta', () => {
  it('returns app metadata, rule versions and disclaimers', async () => {
    const res = GET();
    expect(res).toBeInstanceOf(NextResponse);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.name).toBe('TimeBar');
    expect(json.appVersion).toBe(APP_VERSION);
    expect(json.jurisdiction).toBe('england_wales');
    expect(json.jurisdictionNote).toMatch(/Scotland/);
    expect(json.disclaimer).toBe(LEGAL_DISCLAIMER);
    expect(json.ruleCount).toBe(20);
    expect(json.rules).toHaveLength(20);
    expect(json.rules[0]).toMatchObject({ version: expect.any(String), lastReviewed: expect.any(String) });
  });
});

describe('POST /api/calculate', () => {
  it('returns a deterministic result with version and disclaimer metadata', async () => {
    const res = await post({
      claimType: 'simple_contract',
      answers: { accrual_date: '2020-01-01' },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.result.status).toBe('live');
    expect(json.result.primaryExpiryDate).toBe('2026-01-01');
    expect(json.result.ruleVersion).toBe('1.0.0');
    expect(json.meta.appVersion).toBe(APP_VERSION);
    expect(json.meta.ruleVersion).toBe('1.0.0');
    expect(json.meta.disclaimer).toBe(LEGAL_DISCLAIMER);
    expect(json.meta.jurisdictionNote).toMatch(/Scotland/);
  });

  it('returns 400 with actionable issues for an invalid claim type', async () => {
    const res = await post({ claimType: 'not_a_claim', answers: {} });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('Invalid calculation input.');
    expect(json.issues.map((i: { path: string }) => i.path)).toContain('claimType');
  });

  it('returns 400 for an impossible calendar date', async () => {
    const res = await post({ claimType: 'simple_contract', answers: { accrual_date: '2020-02-31' } });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.issues[0].path).toBe('answers.accrual_date');
    expect(json.issues[0].message).toMatch(/not a valid date/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await post('{not json');
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/valid JSON/);
  });
});

describe('date answer types', () => {
  it.each(['accrual_date', 'act_or_omission_date', 'knowledge_date', 'discovery_date', 'disability_ceased_date', 'acknowledgment_date', 'part_payment_date'])('rejects booleans for %s with a structured 400', async (key) => {
    for (const value of [true, false]) {
      const res = await post({ claimType: 'simple_contract', answers: { [key]: value } });
      expect(res.status).toBe(400);
      expect((await res.json()).issues.map((issue: { path: string }) => issue.path)).toContain(`answers.${key}`);
    }
  });
});

it('shares section 32 decision and dates with calculator', async () => {
  const answers={act_or_omission_date:'2019-01-01',accrual_date:'2020-01-01',knowledge_date_known:true,knowledge_date:'2023-01-01',fraud_concealment:true,discovery_date:'2021-01-01',section32_ground:'deliberate_concealment'};
  const response=await post({claimType:'professional_negligence',answers});
  expect(response.status).toBe(200);
  expect((await response.json()).result.adjustedExpiryDate).toBe('2027-01-01');
  const ambiguous=await post({claimType:'professional_negligence',answers:{...answers,section32_ground:'unsure'}});
  expect((await ambiguous.json()).result.status).toBe('manual_review');
});
