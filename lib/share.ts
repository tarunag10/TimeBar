import LZString from 'lz-string';
import { hasRule } from '@/lib/rules';

// ── Types ──────────────────────────────────

export type ShareState = {
  claimType: string;
  answers: Record<string, string | boolean | undefined>;
};

/** Upper bound on a share token (~4 KB of URL state is plenty). */
export const MAX_SHARE_TOKEN_LENGTH = 4096;

// ── Encode / Decode ────────────────────────

/**
 * Encode claim type + answers into a URL-safe compressed string.
 * Uses lz-string compressToEncodedURIComponent for short URLs.
 */
export function encodeShareState(state: ShareState): string {
  const json = JSON.stringify(state);
  return LZString.compressToEncodedURIComponent(json);
}

/**
 * Decode a compressed share string back into ShareState.
 * Returns null if the string is invalid, corrupted, oversized or does not
 * match the expected shape (unknown claim type, non-scalar answers).
 */
export function decodeShareState(encoded: string): ShareState | null {
  try {
    if (!encoded || encoded.length > MAX_SHARE_TOKEN_LENGTH) return null;
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.claimType !== 'string' || !hasRule(record.claimType)) return null;
    if (
      typeof record.answers !== 'object' ||
      record.answers === null ||
      Array.isArray(record.answers)
    ) {
      return null;
    }
    const answers: Record<string, string | boolean | undefined> = {};
    for (const [key, value] of Object.entries(record.answers as Record<string, unknown>)) {
      if (typeof value === 'string') {
        if (value.length > 64) return null;
        answers[key] = value;
      } else if (typeof value === 'boolean') {
        answers[key] = value;
      } else if (value !== undefined) {
        return null;
      }
    }
    return { claimType: record.claimType, answers };
  } catch {
    return null;
  }
}

/**
 * Build a full shareable URL from the current page origin + claim state.
 */
export function buildShareURL(state: ShareState): string {
  const encoded = encodeShareState(state);
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return `${base}/?s=${encoded}`;
}
