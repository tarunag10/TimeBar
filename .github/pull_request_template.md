## Summary

<!-- What changed and why? Reference the statute section for legal-logic changes. -->

## Type of change

- [ ] Bug fix (limitation arithmetic / date handling / input validation)
- [ ] Feature (new claim type, rule, API or UI)
- [ ] Accessibility / UX
- [ ] Tests / evals
- [ ] Docs / hygiene

## Verification

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test` (includes `evals/`)
- [ ] `npm run build`

## Legal checklist (if calculation logic changed)

- [ ] Base period and start rule match the cited statute
- [ ] Inclusive expiry day documented in tests (accrual day excluded; expiry date = last day to issue)
- [ ] Leap day / month-end behaviour tested
- [ ] Modifiers only extend the period (never shorten)
- [ ] Longstop reference and period correct (s.14B 15 years; CPA 1987 10 years)
- [ ] `evals/cases/*.json` updated if behaviour intentionally changed
- [ ] CHANGELOG `[Unreleased]` updated
