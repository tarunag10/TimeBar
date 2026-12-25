import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { rules, getRule, claimCategories, claimTypes } from '../index';
import { Rule } from '@/types/rules';

const rulesDir = path.resolve(__dirname, '..');
const jsonFiles = fs
  .readdirSync(rulesDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

const loadedRules = Object.values(rules);

describe('rule data files', () => {
  it('has one JSON file per registered claim type', () => {
    expect(jsonFiles).toHaveLength(loadedRules.length);
    expect(loadedRules).toHaveLength(20);
  });

  it.each(jsonFiles)('%s is valid JSON with a matching id and filename', (file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(rulesDir, file), 'utf8')) as Rule;
    expect(raw.id).toMatch(/^ew-[a-z0-9-]+-v1$/);
    expect(file).toBe(`ew.${raw.claimType.replace(/_/g, '-')}.v1.json`);
    expect(rules[raw.claimType]).toEqual(raw);
  });

  it('has unique rule ids and unique claim types', () => {
    const ids = loadedRules.map((r) => r.id);
    const claimTypesInRules = loadedRules.map((r) => r.claimType);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(claimTypesInRules).size).toBe(claimTypesInRules.length);
  });

  it('every rule has metadata and a positive base period', () => {
    for (const rule of loadedRules) {
      expect(rule.jurisdiction).toBe('england_wales');
      expect(rule.title.length).toBeGreaterThan(0);
      expect(rule.statuteRef.act.length).toBeGreaterThan(0);
      expect(rule.statuteRef.section.length).toBeGreaterThan(0);
      expect(rule.statuteRef.label.length).toBeGreaterThan(0);
      expect(rule.version.length).toBeGreaterThan(0);
      expect(rule.lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(['years', 'months', 'days']).toContain(rule.basePeriod.unit);
      expect(rule.basePeriod.value).toBeGreaterThan(0);
      expect(Array.isArray(rule.supportedModifiers)).toBe(true);
      expect(new Set(rule.supportedModifiers).size).toBe(rule.supportedModifiers.length);
      expect(Array.isArray(rule.manualReviewTriggers)).toBe(true);
    }
  });

  it('every rule has a required accrual date question and unique question ids', () => {
    for (const rule of loadedRules) {
      const ids = rule.questions.map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
      const accrual = rule.questions.find((q) => q.id === 'accrual_date');
      expect(accrual, `${rule.claimType} missing accrual_date`).toBeDefined();
      expect(accrual!.type).toBe('date');
      expect(accrual!.required).toBe(true);
    }
  });

  it('question showWhen references an earlier question and select questions have options', () => {
    for (const rule of loadedRules) {
      const questionIds = new Set(rule.questions.map((q) => q.id));
      for (const question of rule.questions) {
        if (question.showWhen) {
          expect(
            questionIds.has(question.showWhen.field),
            `${rule.claimType}.${question.id} showWhen references unknown field ${question.showWhen.field}`
          ).toBe(true);
        }
        if (question.type === 'select') {
          expect(question.options?.length, `${rule.claimType}.${question.id} has no options`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('longstop period is present for knowledge_with_longstop rules and absent otherwise', () => {
    for (const rule of loadedRules) {
      if (rule.startRule === 'knowledge_with_longstop') {
        expect(rule.longstopPeriod, `${rule.claimType} missing longstopPeriod`).toBeDefined();
        expect(rule.longstopPeriod!.value).toBeGreaterThan(0);
      } else {
        expect(rule.longstopPeriod).toBeUndefined();
      }
    }
  });
});

describe('rule registry', () => {
  it('getRule returns the rule for a known claim type', () => {
    for (const rule of loadedRules) {
      expect(getRule(rule.claimType)).toBe(rule);
    }
  });

  it('getRule returns undefined for an unknown claim type', () => {
    expect(getRule('not_a_claim' as Rule['claimType'])).toBeUndefined();
  });

  it('claimCategories cover every registered rule exactly once', () => {
    const categoryKeys = claimTypes.map((c) => c.key);
    expect(new Set(categoryKeys).size).toBe(categoryKeys.length);
    expect(categoryKeys.sort()).toEqual(Object.keys(rules).sort());
    expect(claimCategories.flatMap((c) => c.items)).toHaveLength(loadedRules.length);
  });
});
