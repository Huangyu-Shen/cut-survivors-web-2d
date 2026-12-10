---
title: Enforce hover hit-box decoupling, Canvas nonzero icon baking, SVG cursor xmlns, cut-math settlement parity, and sector-vs-disc footprint invariants
date: 2026-12-10
category: logic-errors
module: ui-polish, icon-pipeline, palette-decoupling, and skill-fidelity
problem_type: logic_error
component: ui_render_and_combat
symptoms:
  - "Hovering card/button bottom edges oscillates because .lifts:hover translates the hit-target <button> itself; sequential slideDown->slideUp flashes the underlying #game canvas; stopping app.ticker would break P/Esc hotkeys"
  - "BOSS cut-card copy printed raw compiled numbers (5× off on L1 summons, 56 vs 156-184 dash corridor before BOSS spawns) and reversed e_gamble/p_chest trigger semantics"
  - "SVG path flattening misused prior control points on S/T after non-curves, Pixi GraphicsPath.checkForHoles filled 22/87 compound icons solid, functional school color matched card paper, and iconSvg omitted xmlns so Chromium rejected the scissors cursor data URL"
  - "e_banknote drew a rightward 60° fan for a full-circle area hit, w_fan zones ignored arc/aim to draw a full disc, and 4+ attack cards had text claiming 'forward'/'all around' contrary to actual targeting/arc"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [hover-hitbox, interpolation, curtain, cut-math, svg-path, pixi-holes, palette-contrast, game-icons, attack-looks, boomerang, fireball, regression-tests]
---

# Enforce hover hit-box decoupling, Canvas nonzero icon baking, SVG cursor xmlns, cut-math settlement parity, and sector-vs-disc footprint invariants

## Problem

Real human playtesting of Area E's candidate build (`CutSurvivor-v0.1.0-20261210-0024.html`) exposed 14 player-facing polish, readability, economic, and skill-fidelity issues that automated bots could not see. Fixing them across Area F (M1–M3) uncovered several subtle invariants caught by independent `ce-code-review`.

## Symptoms

- **UI hover oscillation & screen flashes (M1):** `.lifts:hover` translated and rotated the `<button>` hit box itself, oscillating whenever the pointer rested on the bottom 14px edge. Switching title/codex/pause/shop/level-up screens ran `slideDown` then `slideUp` sequentially, exposing the raw `#game` battle canvas in the gap. Removing duplicate `draw()` in `step()` without keeping `app.ticker` alive would have broken pause hotkeys; skipping `stage.show` inside modal scenes preserves hotkeys while stopping wasted WebGL redraws.
- **Cut-card settlement drift (M1 R1 & R2):** `offers.ts` printed raw compiled values instead of settled layer-scaled numbers (summon HP off by `×5/×8/×11`, dash corridor `56` vs `156–184`), and after extracting `cut-math.ts`, `cutScale(run)` initially read only a live BOSS instance (`casterRadius = 0` during normal pre-BOSS level-ups) instead of falling back to the current floor's `run.boss.defs` radius.
- **Early-mid gold starvation (M1):** Squeezing global drops to hold late-run G5 (`<= 240`) left players with ~7 gold across the first two merchant visits; gating early buying power inside G5 (`visit1 >= 26`, `visit2 >= 66` in `>= 80%` of runs) with a time-decayed drop multiplier (`goldChanceByTime`) resolved both without breaking `package.mjs`'s `G1–G8` verdict parser.
- **Compound SVG path holes & cursor decode failures (M2 R1 & R2):** `src/core/path.ts` carried stale control points into `S`/`T` after non-curves (warping 9 icons). Pixi's `GraphicsPath.checkForHoles` is sequential rather than SVG `nonzero`, filling holes solid in 22/87 icons (`cobweb` +183%, `human-target` +138%, `orbit` +135%). `schools.functional` used `card` (`#FBF7EC`) on `#FBF7EC` paper and level-up card backing tiles rotated gold/orange/green into school colors. `iconSvg` omitted `xmlns="http://www.w3.org/2000/svg"`, causing Chromium to fail decoding the scissors cursor data URL and fall back to `crosshair`.
- **Skill footprint & copy mismatches (M3 R1 & R2):** `e_banknote` had `impact: "fan"` with no `arc` (`dx/dy = 0`), flashing a 60° rightward wedge while damaging a full circle; `zones.ts` ignored `arc/aimX/aimY` and drew `w_fan` as a full disc; `w_gas`, `w_icearray`, `w_volley`, and `w_sweep` had legacy copy contradicting their actual center/nearest/arc hit geometry.

## Solution

1. **Decouple UI hit boxes, smooth 60Hz rendering, and share settlement math (M1):**
   - Keep outer `<button>` hit boxes stationary and apply `.lifts` transform only to inner visual paper children (`src/ui/ui.css`, `src/ui/paper.ts`), add `src/ui/curtain.ts` synchronized with `slideDown` exit, add 60Hz visual interpolation (`src/render/interp.ts`), and skip `stage.show` in modal scenes without stopping `app.ticker`.
   - Centralize `settledDamage`, `settledSummonHp`, `settledDashWidth`, and `cutScale(run)` (with `run.boss.defs` floor fallback when no BOSS is live) in `src/game/boss/cut-math.ts`, shared by `cutexec.ts`, `fight.ts`, and `offers.ts`.
   - Drive merchant off-screen walk-in (`arriving` phase with `"商人赶来中"` pointer text and viewport hide) and time-decayed gold faucet (`loot.goldChanceByTime`) strictly from `data/constants.json`.
2. **Decouple enemy palette and bake compound icons with native `nonzero` (M2):**
   - Extract only the ~100 used icons from `@iconify-json/game-icons@1.2.4` via `tools/icons.mjs` into `assets/icons/game-icons.subset.json` with CC BY 3.0 attribution (`Lorc, Delapouite & contributors`).
   - Move enemies/elites to dark charcoal/indigo silhouettes and enemy shots/warnings/links (`warnings.ts`) to magenta/plum, freeing warm/bright colors for player skills; switch `schools.functional` to `slate` (`#3F5D6B`) and card backing tiles to neutral `PAPER`, guarded by contrast assertions in `enemy-palette.test.ts`.
   - Fix `S`/`T` reflection reset in `src/core/path.ts`, add `xmlns="http://www.w3.org/2000/svg"` to `iconSvg` (verified by Chromium `new Image()` 32×32 decode in `polish.spec.ts`), and bake `cutHollow` via Canvas 2D `pieceHollow` (`fill('nonzero')`) in the browser with grouped Pixi `.cut()` fallback in headless Node (`tests/unit/render/cut-hollow.test.ts`).
   - Give pickups distinct desaturated silhouettes (`time-bomb`, `standing-potion`, `magnet`, gold diamond) guarded by pairwise IoU `< 0.75` in `pickup-silhouettes.test.ts`.
3. **Data-driven 57-card geometric visuals, real boomerang/fireball/verdict/strike fidelity, and shared fan geometry (M3):**
   - Declare all 57 attack cards in `data/attack_looks.json` validated at load by `src/content/attack-looks.ts` (rejecting missing/unknown IDs and enemy palette colors), add 512-slot ring-buffer trails (`src/render/fx/trails.ts`), and render enemy mark stacks (`src/render/fx/marks.ts`, no double interpolation).
   - Implement data-driven `returning`/`returnDamageScale` boomerang return and post-loop fireball burst/burn (`enqueueSpawn`, avoiding shared spatial-grid buffer overwrite BF21) in `src/game/combat/bullets.ts`, verified by real `stepRun` HP/attribution tests in `skill-fidelity.test.ts`.
   - Share `src/render/fx/fan.ts` (`footprintSpread`, `zoneShape`) between `stage.ts` (falling back to full circle when `arc` is absent) and `zones.ts` (drawing real sectors for `w_fan`), and align copy for all 10 audited attack cards in `production/qa/evidence/skill-fidelity-audit.md`.

## Verification & Prevention

- **Final Area F gate snapshot on `main` (`e5c9734`):**
  - `npm run typecheck`: pass
  - `npm run test:unit`: **111 files / 1507 tests pass** (including `cut-text`, `path`, `cut-hollow`, `enemy-palette`, `pickup-silhouettes`, `attack-looks`, `fan`, `trails`, `skill-fidelity`, `docs-structure`)
  - `npm run balance` (data fingerprint `86170ff9775df1e84618b31e244c5e3807d16b229c7c9f0c3e4745851278a57e`): **G1–G8 all pass** (early merchant income 90%/92%, max gold 177 <= 240, dual stances 72%/76%, all 6 schools >= 67%)
  - `npm run test:e2e`: **60/60 pass** (including `polish.spec.ts` cursor 32×32 decode, hover stability, curtain sync, BOSS stickers, desaturated pickups, and `offline.spec.ts` zero remote requests)
  - Mac `npm run stress` (default & `--skills` load): **60.0 fps / 0.00% slow frames / 0 hitches / 17.8 ms max / 0 overflow / 0 leaks**
  - `npm run package` on clean `main`: outputs single-file HTML (~1.06 MB) + matching `.balance.md` + `.说明.md` into `release/`.
