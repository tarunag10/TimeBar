# Contributing to TimeBar

Thanks for helping improve TimeBar. This project is a deterministic England & Wales
limitation calculator; correctness of the date arithmetic and statute references matters most.

## Development setup

```bash
npm ci
npm run dev          # http://localhost:3000
```

Node 22.22 or later is required.

## Checks before opening a PR

```bash
npm run lint
npm run typecheck
npm test             # unit/integration tests + golden evals
npm run eval         # evals only
npm run build
```

All four must pass. Do not weaken or delete existing tests to make CI green.

## Making changes

- **Rule data** lives in `lib/rules/ew.*.v1.json`. Every rule is validated by Zod at load time
  and checked by `lib/rules/__tests__`. If you change a statute reference, base period,
  longstop or question, bump the rule `version` and `lastReviewed`, and add a test.
- **Arithmetic** lives in `lib/engine/`. Add a focused unit test in
  `lib/engine/__tests__/` for every bug fix or edge case (leap days, month ends, inclusive
  expiry day, s.29(7) bar, longstop caps, disabled-claimant extensions).
- **Golden cases**: add or update `evals/cases/*.json` when behaviour intentionally changes.
  Each case is deterministic given its `asOf` date and asserts status/expiry/modifiers/warnings.
- **Dates**: use strict `YYYY-MM-DD` calendar dates; `2020-02-31` is not valid. The engine
  excludes the accrual day and treats the expiry date as the last day to issue proceedings.
- **Modifiers** may only extend a limitation period, never shorten it.
- Keep changes focused; avoid mass reformatting.

## Commit / PR conventions

- Explain *what* and *why*; reference the statute section where relevant.
- Note any change to legal logic explicitly in the PR description and CHANGELOG `[Unreleased]`.
- Do not commit secrets, build output or `.superpowers/**/state/` runtime files.
