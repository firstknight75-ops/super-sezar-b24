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

## Correction to `C8_5_CODE_REDUCTION.md`

Item 4 there ("chart-theme unification — duplicate copies in `src/lib/dcb/` and
`src/components/cycle/`") is **stale**. There is one file, `src/lib/chart-theme.ts`, with four
importers: `src/lib/dcb/chart-data.ts`, `src/components/dcb/charts.tsx`,
`src/components/dcb/analytics.tsx`, `src/components/cycle/insights.tsx`.
