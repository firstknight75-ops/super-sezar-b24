# Design-system debt

Status: **open — last touched 2026-12-06 (Phase B)**.
Scope: items created or exposed by the design-token work. No behaviour change is implied by any entry.

## 1. `GaugeRing` hardcoded hex becomes stale when status tokens change

Phase A changed two status text colours for contrast (both failed 4.5:1):

| Token | Old | New | Contrast after |
|---|---|---|---|
| `--ok` | `#2b7a50` | `#1f6340` | 4.46 → 6.03 on `--ok-bg` |
| `--warn` | `#9a6a08` | `#805706` | 4.04 → 5.47 on `--warn-bg` |

`GaugeRing` receives its colour as a hex prop, bypassing the tokens:

- `src/components/dcb/screens/sources.tsx:136` — `color="#1e5a7a"`
- `src/components/dcb/screens/sources.tsx:137` — `color={srcGap > 0 ? "#b0213a" : "#2b7a50"}`
- `src/components/dcb/screens/sources.tsx:138` — `color="#6f7a89"`
- `src/components/dcb/screens/approvals.tsx:49` — `color={urgent > 0 ? "#b0213a" : "#2b7a50"}`

`#2b7a50` is now the **old** green. After the token change it renders a different shade from
`StatusBadge` success sitting on the same screen, so two "healthy" indicators disagree.

Fix: `GaugeRing` takes a **tone name** (`ok | warn | danger | info | neutral`) instead of a colour
string and resolves it to `var(--ok)` etc. That also unblocks dark mode (§6).

Affected screens: `sources`, `approvals`, `alerts`, `reliability` (all pass `size` plus a colour).

## 2. `cc-*` / `erp-*` presentational classes migrate to components

These duplicate the roles of the design-system components. They are not removed now; they are
replaced one screen at a time.

| Current class | File:line | Becomes |
|---|---|---|
| `.cc-badge` | `src/app/cycle.css:36` | `StatusBadge` / `Badge` |
| `.cc-btn` | `src/app/cycle.css:43` | `Button` |
| `.cc-chip` | `src/app/cycle.css:47` | `Button` (`ghost`, `icon-sm`) — also 34px, below the 38px touch minimum |
| `.erp-pill` | `src/app/erp.css:115` | `Badge` |
| `.cc-feedback` | `src/app/cycle.css:140` | `Alert` |

## 3. Legacy `chart-theme` aliases (remove in Phase 3)

`src/lib/chart-theme.ts` now reads CSS variables only. The semantic keys (`ok`/`warn`/`danger`/
`info`/`neutral`) are the target API. Six legacy keys remain as aliases so the ~20 existing charts
did not have to be touched, each pointing at the token that still holds the **exact old byte**:

| Alias | Value preserved | Points at | Why not the obvious token |
|---|---|---|---|
| `emerald` | `#2b7a50` | `--color-emerald-600` | `--ok` moved to `#1f6340` for contrast |
| `amber` | `#9a6a08` | `--color-amber-600` | `--warn` moved to `#805706` |
| `red` | `#b0213a` | `--danger` | same value |
| `stone` | `#6f7a89` | `--ink-3` | same value; `--ink-3-accessible` is the new text token |
| `teal` | `#1e5a7a` | `--finance` | `--info` is `#44597a`, a visibly lighter steel |
| `yellow` | `#a8832a` | `--brass` | decorative only, never a data series |

Phase 3 deletes the six aliases and repoints every chart at the semantic keys, accepting the
resulting colour change as a deliberate restyle.

**Unverified:** browser rendering of `var()` inside SVG presentation attributes (`fill`/`stroke`
on `<Cell>`, `ReferenceLine`) for the target browser. Chrome and Firefox support it; this was not
checked visually. If a chart renders black/unstyled, the fix is `color-mix` or `getComputedStyle`
at those call sites — **not** putting hex back in `chart-theme.ts`.

## 4. Choropleth rules for the `--seq-*` ramp (Phase 3)

The ramp is four steps (`--seq-2` … `--seq-5`). `--seq-1` was dropped: at 1.06:1 against white it
was invisible, and the lowest bin is usually the most decision-relevant.

Two rules are mandatory when the map is built:

1. **Numerical legend.** The legend shows the numeric range of each class, never colour alone.
2. **Numeric labels on regions.** Label contrast, measured on the fill: `--ink` on `seq-2`
   (12.1:1), `seq-3` (8.8:1), `seq-4` (5.18:1) and white on `seq-5` (6.73:1). White on `seq-4`
   fails (3.19:1).

`--seq-2` against white is 1.32:1, so every region still needs `stroke: var(--line-strong)` to be
separable from the card surface.

## 5. Arabic `letter-spacing` — closed

`src/app/erp.css` had `letter-spacing: .06em` and `-.015em` on Arabic text. Negative tracking
separates connected letterforms and positive tracking breaks the join. Both declarations were
removed in Phase B; the rule is `letter-spacing: 0` for Arabic, and it now holds repo-wide.

## 6. Dark mode — explicitly out of scope, kept cheap

`next-themes` stays installed and disabled. There is no `<ThemeProvider>`, no `.dark { }` block,
and `color-scheme: light` is forced on `body`, so no dark token values exist. The `dark:` classes
inside `src/components/ui/*` and the `--night*` variables (sidebar chrome) are unrelated.

`sonner` cannot leak a system-dark toast: `src/app/layout.tsx:30` already passes `theme="light"`
explicitly, overriding the `theme = "system"` default in `src/components/ui/sonner.tsx`.

The deferral only stays cheap while no literal colour sits outside the token layer. §1 and §2 are
the current exceptions; `chart-theme.ts` is no longer one.

## 7. `StatusBadge` lacks a severity kind

The severity badge (`red` / `amber` / `green`, `domain.ts:39`) stays on the legacy `Badge` in
`CaseView`. `StatusBadge` models stage, task and rejection only, and `urgent(c, today)` is computed
independently of `c.stage`, so merging the two chips would lose information.

Fix: add `kind="severity"` with the three ‎`domain` values in Phase 6, alongside the `desk.tsx`
migration. Until then the case header shows one `StatusBadge` (stage) and one legacy severity chip.

**Behaviour change introduced in Phase 5:** the stage chip used to turn red when `urgent()` was
true. It now carries the stage tone only. The severity chip still turns red in that case, so no
urgency signal is lost — but the redundant double-red on the header is gone.

**Measured size mismatch (browser, 1440px):** `StatusBadge` renders 32px tall (icon + `py-0.5`),
the legacy `.cc-badge` severity chip renders 26px. Side by side in the case header they do not
share a centre line. Resolve with the severity kind in Phase 6 rather than shrinking `StatusBadge`.

## 8. Two `Button` implementations

`src/components/cycle/ui.tsx:19` exports a local `Button` (`cc-btn`, `secondary`, `disabled`) and
`src/components/ui/button.tsx` is the shadcn primitive. The local one is used as the submit control
inside `ActionForm`, so its `type="submit"` default is load-bearing for the case flow. Replacing it
requires checking every `onSubmit` path, not just the styling. Deferred to Phase 6.

## 9. `Feedback` still uses `.cc-feedback`

Phase 5 replaced the demo-mode notice in `ui.tsx` with `Alert tone="demo"`, but the error/saved
`Feedback` component lives in `src/components/cycle/integration.tsx`, which was out of scope for
the session (the screen file is `ui.tsx`). It keeps `role="alert"` / `role="status"` and the
`cc-feedback` class; `Alert` already sets both roles itself. Fix in Phase 6 when `integration.tsx`
is in scope — passing roles manually to `Alert` would duplicate them.

## Correction to `C8_5_CODE_REDUCTION.md`

Item 4 there ("chart-theme unification — duplicate copies in `src/lib/dcb/` and
`src/components/cycle/`") is **stale**. There is one file, `src/lib/chart-theme.ts`, with four
importers: `src/lib/dcb/chart-data.ts`, `src/components/dcb/charts.tsx`,
`src/components/dcb/analytics.tsx`, `src/components/cycle/insights.tsx`.
