# TimeBar — England & Wales Limitation Period Calculator

TimeBar estimates limitation deadlines for common England & Wales civil claims with
statute-grounded rules, a transparent reasoning trail and deterministic calculations.

> **Not legal advice.** Limitation analysis depends on case facts, disputed evidence and
> judicial discretion. Human practitioner review is required before relying on any date.
> TimeBar covers **England & Wales only** — Scotland (Prescription and Limitation (Scotland)
> Act 1973, 5-year negative prescription) and Northern Ireland (Limitation (Northern Ireland)
> Order 1989) apply different rules.

## What it does

- **20 claim types** — simple contract (s.5), deed/specialty (s.8), debt recovery (s.5), tort
  (s.2), personal injury (s.11), clinical negligence (s.11), fatal accident (s.12), defamation
  (s.4A), professional negligence (s.2/s.14A with s.14B longstop), latent damage (s.14A/14B),
  product liability (CPA 1987, s.11A with 10-year longstop), contribution (s.10), recovery of
  land (s.15), breach of trust (s.21), judgment enforcement (s.24), mortgage principal (s.20(1)),
  mortgage interest (s.20(5)), conversion (s.2/s.3), unjust enrichment (s.5 by analogy),
  Human Rights Act (s.7(5)).
- **Modifiers** — disability postponement (s.28), fraud/concealment/mistake (s.32), and
  acknowledgment / part payment fresh accrual (s.29, including the s.29(7) bar on reviving a
  claim that is already time-barred).
- **Reasoning trail** — every result explains the start date, base period, modifiers, longstop
  interaction and warnings, with statute references.
- **Answer is inclusive**: the accrual day is excluded and the calculated expiry date is the
  last day on which proceedings may be issued. Leap-day and month-end anniversaries are
  handled by clamping to the last day of the month (e.g. 29 Feb 2020 + 6 years → 28 Feb 2026).
- **Uncertainty is surfaced** — "Unsure" answers, unknown dates of knowledge, missing act dates
  and discretion-sensitive claims return `manual_review` with an explanation rather than a
  false-precision date.
- **Private by default** — calculations run in the browser; history and drafts stay in
  `localStorage` and can be cleared from the About page.
- **Share links, calendar export (.ics), print report, JSON API** (`POST /api/calculate`,
  `GET /api/meta`).

## Getting started

```bash
npm ci
npm run dev        # http://localhost:3000
```

| Command | Purpose |
| --- | --- |
| `npm test` | Vitest unit/integration tests **and** golden evals (`evals/`) |
| `npm run eval` | Deterministic golden eval cases only |
| `npm run lint` | ESLint (next/core-web-vitals + TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Production Next.js build |

Requires Node 22.22+.

## API

```bash
curl -s http://localhost:3000/api/meta
curl -s -X POST http://localhost:3000/api/calculate \
  -H 'content-type: application/json' \
  -d '{"claimType":"simple_contract","answers":{"accrual_date":"2020-01-01"}}'
```

`POST /api/calculate` returns the `CalculationResult` plus `meta` (app version, rule version,
jurisdiction note, disclaimer). Invalid input returns HTTP 400 with `issues` listing the
field path and an actionable message (e.g. an impossible date such as `2020-02-31`).

## How it is organised

- `lib/engine/calculate.ts` — entry point; validation, start-date, longstop, modifiers, milestones.
- `lib/engine/modifiers.ts` — s.28/s.29/s.32 modifiers (modifiers can only extend a period).
- `lib/engine/explain.ts` — plain-English reasoning trail.
- `lib/rules/ew.*.v1.json` — versioned rule data (base period, start rule, longstop, questions).
- `lib/validation/calculatorSchema.ts` — Zod input schema and strict calendar-date checks.
- `lib/meta.ts` — app version, jurisdiction note, legal disclaimer.
- `evals/cases/*.json` + `evals/evals.test.ts` — deterministic golden cases (no network/LLM).
- `docs/audit/` — codebase audit history; `england-wales-limitation-calculator-prd.md` — PRD.

## Disclaimer

TimeBar provides an informational estimate, not legal advice, and human practitioner review is
required. It does not account for standstill agreements, bespoke contractual tolling, foreign
limitation rules, arbitration/adjudication deadlines, insolvency stays, or the full CPR
procedural timetable. See the Coverage page in the app for the current scope.

## License

MIT — see [LICENSE](./LICENSE).
