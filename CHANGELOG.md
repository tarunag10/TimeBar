# Changelog

All notable changes to TimeBar are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and versions use
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-27

### Fixed — limitation arithmetic and input handling

- **Modifiers can no longer shorten a limitation period.** Disability (s.28) and fraud (s.32)
  dates now only extend the base expiry; previously a disability that ceased before accrual
  (or before a later knowledge date on s.11 claims) produced an earlier expiry.
- **Acknowledgment and part payment respect s.29(7).** Fresh accrual no longer revives a claim
  that was already time-barred at the acknowledgment/payment date, and multiple events are
  applied chronologically within the running period.
- **Invalid calendar dates no longer crash or roll over.** `2020-02-31` is now rejected by
  validation and returned as an actionable `manual_review` warning instead of throwing
  (`Invalid time value`); the Zod schema now validates date answers per field.
- **Unknown claim types no longer throw.** `calculate()` returns a `manual_review` result for
  invalid or prototype-key claim types; `getRule()` callers use the new `hasRule()` guard.
- **Product liability longstop text and 10-year period.** Longstop warnings now cite the
  correct statute/period (`10-year longstop (Consumer Protection Act 1987, Sch.1 para.1)` for
  product liability; s.14B for professional negligence/latent damage) and warn when the
  act/supply date falls back to the accrual date.
- **Product liability "latest arguable" scenario** now uses the rule's 3-year base period
  rather than a hard-coded 6 years.
- **Knowledge start rules:** "Unsure" or missing knowledge dates trigger manual review for all
  knowledge-dependent rules (personal injury, clinical negligence, fatal accident, professional
  negligence, latent damage, product liability); any other boolean answer of "Unsure" is
  surfaced as manual review.
- **s.33 discretion warning** now also covers clinical negligence and fatal accident claims.
- **ICS export**: DTSTAMP is written in UTC, TEXT values are escaped, lines are folded to 75
  octets, the calendar ends with CRLF, and an unknown claim type returns null.
- **Share links**: decoding validates shape, claim type (own properties only), scalar answers
  and a size bound; `toString`-style prototype keys no longer pass.
- **localStorage**: malformed history/analytics JSON is ignored; "Clear all stored data" also
  removes draft and onboarding keys.
- **Test environment**: Node 22+ experimental global `localStorage` no longer shadows jsdom's
  Storage (fixes 9 baseline storage test failures on Node 26).

### Added

- `POST /api/calculate` (deterministic JSON output + metadata/disclaimer) and `GET /api/meta`
  (app version, rule versions, jurisdiction note, disclaimer).
- `evals/cases/*.json` golden fixtures and `evals/evals.test.ts` runner (`npm run eval`).
- App version in the footer/about page; jurisdiction note (England & Wales only) and
  "human practitioner review required" disclaimer in the UI, exports and API.
- Explanation step clarifying inclusive counting (expiry date is the last day to issue).
- Accessibility: `aria-pressed` boolean answers, labelled groups, progress bar semantics, help
  tooltip `aria-expanded` + Escape, accordion `aria-expanded`, status `role="status"`, keyboard
  restore in calculation history, timeline text alternative.
- Repo hygiene: README, LICENSE (MIT), SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md,
  CHANGELOG.md, PR/issue templates, dependabot, .editorconfig.

### Changed

- Package renamed to `timebar`; `npm run eval` added.
- Coverage page no longer lists fatal accident and product liability as excluded.

## [0.1.0] - 2026-04 (initial)

- 20 England & Wales claim types, s.28/s.29/s.32 modifiers, manual review states, reasoning
  trail, share links, calendar export, print report, dark/light theme, localStorage history.
