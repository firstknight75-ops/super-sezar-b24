# Masar B (performance) — deferred with documented trigger

Masar B is **intentionally deferred**. Do not start until one of:

- **2,000 active cases**, or
- **readState memory reaches 200 MB**

— whichever comes first.

## Baseline (Phase 1 measurement, 1000 cases)

| Metric | Value |
|---|---|
| readState @ 100 cases | 8.4 ms |
| readState @ 500 cases | 29.2 ms |
| readState @ 1000 cases | 54.9 ms, ~95 MB |
| simulateCaseLab (256 draws + contested) | 2.1 ms |
| allocateStrategicPortfolio (16 candidates) | 33.0 ms |

Scaling: readState is linear in N (~95 KB/case, ~55 ms/1000 cases).
No single function/query consumes >70% of readState time; `load()` is a unit of full-table scans + in-memory joins.

## Why deferred

Current performance (55 ms / 1000 cases) is acceptable for the 4-user / single-company target.
10× (10000 cases) ≈ 550 ms + ~950 MB — not imminent at 0 production cases.
Masar B is a multi-file contract change (readState indexing + heavy-compute extraction) — better as a dedicated session.

## Re-open condition

Open Masar B when: 2,000 active cases OR 200 MB readState memory, whichever first.
Start with `readState` (not simulateCaseLab or allocateStrategicPortfolio).