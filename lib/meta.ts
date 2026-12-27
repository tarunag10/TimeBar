import pkg from '../package.json';

export const APP_NAME = 'TimeBar';
export const APP_VERSION: string = (pkg as { version?: string }).version ?? '0.0.0';
export const JURISDICTION = 'england_wales';
export const JURISDICTION_LABEL = 'England & Wales';

/**
 * Scope note shown alongside results: TimeBar applies England & Wales
 * limitation law only. Scotland and Northern Ireland have separate regimes.
 */
export const JURISDICTION_NOTE =
  'TimeBar applies England & Wales law only. Scotland (Prescription and Limitation (Scotland) Act 1973, 5-year negative prescription) and Northern Ireland (Limitation (Northern Ireland) Order 1989) apply different rules.';

/** Standard legal disclaimer for results, API responses and exports. */
export const LEGAL_DISCLAIMER =
  'TimeBar provides an informational estimate of limitation dates, not legal advice. Limitation analysis depends on case facts, disputed evidence and judicial discretion; human practitioner review is required before relying on any date.';
