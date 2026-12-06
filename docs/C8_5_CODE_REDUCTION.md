# C8.5 — Code reduction pass (no new features)

Status: **started 2026-12-06 (analysis phase)**. Scope is code *reduction* only.

## Four items

1. **useDcb** — `src/lib/dcb/store.ts` hook; used across `components/dcb/*` and `components/cycle/*`. Goal: reduce coupling; possibly move to a neutral location.
2. **SEZAR_COMMERCIAL unification** — currently env-only (`process.env.SEZAR_COMMERCIAL === "1"` in 8+ files: `cycle/route`, `scenario/route`, `health/route`, `evidence`, `intake`, `actions`, `detect`, `repository`, `transitions`). Goal: single gate, second guard (commercial-mode only, paired with diagnostic `ambiguousSourceKeys`).
3. **import-runs migration** — `src/lib/dcb/import-runs.ts` (uses `pg`) → move out of `dcb/`; update `api/import-runs/route.ts`. Also declare `pg`/`@types/pg` (done in L0).
4. **chart-theme unification** — duplicate copies: `src/lib/dcb/chart-theme.ts` and `src/components/cycle/chart-theme.ts` (temporary C8 copy). Goal: single source.

## dcb/ removal — analysis (NOT executed)

`src/lib/dcb/` and `src/components/dcb/` are the **entire UI + data layer** (~100+ files). Direct dependents:

- `src/app/page.tsx`, `src/app/(workspace)/layout.tsx`, `src/app/(workspace)/[...path]/page.tsx`
- `src/components/cycle/{desk,spaces,workspace-shell,integration,ui}.tsx`
- `src/lib/cycle/{seed,navigation}.ts`, `src/lib/access/{seed,server,policy,cycle-commands}.ts`
- `src/lib/raid/service.ts`, `src/app/api/{cycle,strategy,import-runs}/route.ts`
- `tests/dcb-isolation.test.mjs`

Deleting `dcb/` wholesale breaks the whole app. It cannot be a single pass. Recommended split:

- Slice A: move `lib/dcb/types.ts`, `lib/dcb/chart-theme.ts` to `lib/` (neutral) and update imports (low risk).
- Slice B: move `lib/dcb/import-runs.ts` out (item 3).
- Slice C: remove one screen at a time from `components/dcb/screens/` once its cycle equivalent exists.
- Slice D: delete `lib/dcb/data.ts` copies after access/seed fully own them (already mostly done in C8 Phase 1).

## Notes

- Code-reduction pass only — no new features.
- Masar B trigger: 2,000 active cases OR 200 MB readState memory. See `README.md`.