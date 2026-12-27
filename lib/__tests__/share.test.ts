import { describe, it, expect } from 'vitest';
import LZString from 'lz-string';
import { encodeShareState, decodeShareState, MAX_SHARE_TOKEN_LENGTH } from '../share';

describe('share state encoding', () => {
  it('round-trips a valid state', () => {
    const state = {
      claimType: 'simple_contract',
      answers: { accrual_date: '2020-01-01', disability_at_accrual: false },
    };
    expect(decodeShareState(encodeShareState(state))).toEqual(state);
  });

  it('returns null for a corrupted token', () => {
    expect(decodeShareState('not-a-valid-state')).toBeNull();
  });

  it('returns null for null, array or non-scalar answers', () => {
    const withNull = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 'simple_contract', answers: null })
    );
    expect(decodeShareState(withNull)).toBeNull();

    const withArray = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 'simple_contract', answers: [] })
    );
    expect(decodeShareState(withArray)).toBeNull();

    const withNested = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 'simple_contract', answers: { accrual_date: { value: 1 } } })
    );
    expect(decodeShareState(withNested)).toBeNull();
  });

  it('rejects prototype-key claim types such as "toString"', () => {
    const token = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 'toString', answers: {} })
    );
    expect(decodeShareState(token)).toBeNull();
  });

  it('rejects an unknown claim type', () => {
    const token = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 'not_a_claim', answers: {} })
    );
    expect(decodeShareState(token)).toBeNull();
  });

  it('rejects oversized tokens before decompressing', () => {
    expect(decodeShareState('a'.repeat(MAX_SHARE_TOKEN_LENGTH + 1))).toBeNull();
  });

  it('rejects a non-string claim type', () => {
    const token = LZString.compressToEncodedURIComponent(
      JSON.stringify({ claimType: 42, answers: {} })
    );
    expect(decodeShareState(token)).toBeNull();
  });
});
