# Security Policy

## Reporting a vulnerability

Please report security issues privately by opening a GitHub Security Advisory
("Report a vulnerability" on the repository's Security tab) or by emailing the maintainer.
Include the affected version/commit, steps to reproduce and any relevant payload.

Please do not open public issues for suspected vulnerabilities until a fix is released.

## Scope

TimeBar is a client-side Next.js application. Areas in scope:

- Input handling for share links (`?s=`) and the JSON API (`POST /api/calculate`).
- Rule data loading and validation (`lib/rules/index.ts`).
- DOM rendering (no `dangerouslySetInnerHTML` except the static theme bootstrap script).
- Dependency vulnerabilities.

Out of scope: legal-advice accuracy disputes (please open a normal issue with the statute
reference and a reproducible example), and issues in third-party hosting infrastructure.

## Response

We aim to acknowledge reports within 5 working days and to release a fix or mitigation as
soon as is practical. Supported versions: the latest release on `main`.
