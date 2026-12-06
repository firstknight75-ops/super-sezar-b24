# super-sezar-b24

Next.js 16 decision-support app for a single company (4 users). See `docs/` for architecture and refactor notes.

## Masar B (performance) — deferred with documented trigger

Masar B is **intentionally deferred**. Do not start it until one of:

- **2,000 active cases**, or
- **readState memory reaches 200 MB**

— whichever comes first.

Baseline (Phase 1 measurement, 1000 cases): `readState` = 55 ms, ~95 KB/case.
`simulateCaseLab` = 2 ms, `allocateStrategicPortfolio` (16 candidates) = 33 ms.

Full notes: `docs/MASAR_B_TRIGGER.md` (if present) or the conversation log.