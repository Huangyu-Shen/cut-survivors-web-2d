---
title: Enforce overflow clip on animated UI frames, flow-based bounding-box guards, live-output readout checks, and phase-aware death/codex invariants
date: 2026-12-09
category: logic-errors
module: ui-screens, cards-readout, report, and boss-codex
problem_type: logic_error
component: ui_and_app_layer
symptoms:
  - "Calling focus() on a fallback textarea during a slideUp entrance scrolls an overflow: hidden .ui-frame to scrollTop = 900, pushing the dialog and post-close settlement buttons completely off-screen"
  - "Fixed-Y confirmation dialogs and HUD tooltips overlap buttons or subsequent metric rows whenever unowned cut cards render 3+ lines or long card descriptions wrap to 2-3 lines"
  - "Card readouts show phantom duration/tick on burst area cards, mislabel summon move speed as projectile speed, or omit bonus.armorPen while an 87x5 coverage test that only checks a static manifest stays green"
  - "Field-phase elite cut-card kills reuse boss_* hit kinds and get misattributed to the unsummoned floor BOSS in settlement reports"
  - "Hand-authored BOSS codex copy drifts from actual move mechanics (e.g., describing all-at-once refract warnings as first-segment-only, or 3 circular zones as a grid)"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [ui, overflow-clip, focus-scroll, bounding-box, readout, report, elite-attribution, codex, regression-tests]
---

# Enforce overflow clip on animated UI frames, flow-based bounding-box guards, live-output readout checks, and phase-aware death/codex invariants

## Problem

Across Area C (M1 HUD readouts & cut confirmation, M2 damage breakdown / settlement / clipboard fallback, M3 persistent codex & low-interruption guides), five recurring defects slipped past initial unit tests and naive Playwright `toBeVisible()` checks, and were caught by independent `ce-code-review` and screenshot inspection.

## Symptoms

- **Programmatic focus scrolling an `overflow: hidden` stage (P0):** Focusing the clipboard fallback `<textarea>` while its overlay was still offset by the `slideUp` entrance animation caused Chromium to scroll `.ui-frame` (`overflow: hidden`) to `scrollTop = 900`. Both the fallback box and the four settlement buttons after closing moved above `y = 0`, permanently soft-locking mouse users. Existing E2E missed it because the screenshot helper `settle()` reset `scrollTop = 0` and layout assertions omitted `top >= 0`.
- **Fixed-coordinate text overlap on multi-line UI (P1):** Unowned cut-card confirmation dialogs placed the red "BOSS gains" line at fixed Y coordinates that collided with buttons at `y = 548`, and HUD tooltips placed metric lines at fixed `40 + i * 22` offsets that were overwritten whenever long descriptions (e.g., `e_debtblade`, `p_crit`) wrapped to 2-3 lines.
- **Readout drift masked by static-manifest coverage tests (P1):** Eleven instant-burst area cards printed phantom `duration` and `tick` metrics (because `isPersistentArea(row)` was not checked), `w_fan` omitted `duration / count`, `s_imp` labeled unit `speed` as projectile speed, and `w_piercethrow + p_focus` omitted `bonus.armorPen`. The 87x5 test only compared row keys against a handwritten coverage list instead of inspecting `cardReadout()` output.
- **Shared damage-kind misattribution between field elites and BOSSes (P1):** Because `stepElitesConsume` reuses `resolveCutAction`, elite cut-card kills record `boss_cut` / `boss_dash` / `boss_trigger` / `boss_retaliate` / `boss_summon`. `deathSourceText` checked `kind.startsWith('boss_')` without checking `hit.phase`, blaming the floor BOSS even when the portal was never entered.
- **Codex copy drifting from runtime move execution (P1):** `rift-core`'s `prism-cross` copy claimed players should watch the first segment's warning first, whereas `moves.ts` draws all refracted legs together in the initial warning before `stepSequence` resolves them sequentially. Similarly, `core`'s `grid-judgement` spawns 3 circular zones rather than a grid.

## Solution

1. **Use `overflow: clip` and `preventScroll` on animated UI frames:**
   - Change `.ui-frame` in `src/ui/ui.css` from `overflow: hidden` to `overflow: clip` so browsers never programmatically scroll the 1600x900 stage on focus.
   - Call `area.focus({ preventScroll: true })`, `area.select()`, and `area.scrollTop = 0` in `src/ui/screens/settlement.ts`.
   - Separate `finishAnimations()` (does NOT reset scroll) from `settle()` in `tests/integration/readability.spec.ts`, asserting `scrollTop === 0` and all four edges (`top >= 0`, `bottom <= 900`, `left >= 0`, `right <= 1600`) before and after closing the overlay.
2. **Use flow layout / dynamic height with bounding-box assertions:**
   - Compute cut-confirmation card height and button Y dynamically from line count (`src/ui/screens/cards.ts`).
   - Switch HUD tooltip body to flex column flow sized by `offsetHeight`, raise `bottom` above the sealed row when hovering sealed cards, and cache content signature to avoid per-frame DOM rewrites (`src/ui/screens/hud.ts`).
   - Assert pairwise non-overlap (`prev.bottom <= next.top`), `text.bottom < button.top`, and container containment in Playwright E2E using long-copy cards (`e_debtblade`).
3. **Share runtime predicates and verify live `cardReadout()` outputs:**
   - Gate persistent-area metrics with `isPersistentArea(row)`, emit `duration / count` for fan bursts, map summon `moveSpeed ?? speed` to `moveSpeed`, and combine `min(armorPenCap, bonus.armorPen + row.armorPen)` (`src/game/cards/readout.ts`).
   - Rewrite the 87x5 test (`tests/unit/game/readout.test.ts`) to invoke `cardReadout(run, state)` for every card and level and assert each expected metric key is actually present in `metrics`, backed by `stepRun` damage/interval reconciliation tests.
4. **Distinguish elite vs BOSS kills by phase and source prefix:**
   - In `src/app/report.ts`, route `boss_*` kinds with `hit.phase === 'field' || hit.sourceId?.startsWith('elite:')` to `labels.deaths.elite_move` without appending the floor BOSS name, backed by a real `stepRun` defeat test in `tests/unit/app/report.test.ts`.
5. **Bind codex copy to move action invariants in unit tests:**
   - Align `data/bosses.json` codex entries with `src/game/boss/moves.ts` and `actions.ts`, and lock move-action keyword consistency plus anti-regression regexes (`not.toMatch`) in `tests/unit/content/boss-data.test.ts`.

## Prevention

- **Never rely on `toBeVisible()` alone for UI layout:** Every dialog, tooltip, and paginated panel E2E test must assert actual DOM bounding boxes (four-edge viewport containment, pairwise line separation, text-above-button clearance, and `scrollTop === 0` without helper scroll resets).
- **Coverage guards must assert live function outputs:** Any exhaustive table guard (like 87x5 readout coverage) must call the production function and verify its return value so deleting any `push` immediately fails the test.
- **Shared combat kinds require phase/source context at presentation boundaries:** Whenever elites and BOSSes share an executor (`resolveCutAction`), UI/report formatters must inspect `phase` / `sourceId` rather than assuming `kind` prefix alone implies the floor BOSS.
- **Audit `production/qa/evidence/` before commits:** Full Playwright runs overwrite unrelated historical screenshots; restore untouched legacy evidence files before committing.

## Related Issues

- `docs/brainstorms/2026-12-08-extended-ui-and-run-readability-requirements.md`
- `docs/plans/2026-12-08-1703-feat-extended-ui-and-run-readability-plan.md`
- `docs/solutions/logic-errors/boss-cut-executor-and-unbounded-arena-invariants.md`
