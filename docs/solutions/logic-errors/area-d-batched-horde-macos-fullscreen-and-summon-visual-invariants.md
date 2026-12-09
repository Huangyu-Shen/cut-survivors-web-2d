---
title: Enforce main-stage particle batching, macOS fullscreen acquisition & error narrowing, and data-driven silhouette IoU guards for 11 summons
date: 2026-12-09
category: logic-errors
module: render-batch, stress-harness, and summon-visuals
problem_type: logic_error
component: render_and_devtools
symptoms:
  - "Main battle stage spawns 2000+ individual Sprite pairs and pickup Containers while ParticleContainer batching only ran in a standalone demo stress page"
  - "On macOS, single-shot CDP Browser.setWindowBounds(fullscreen) before bringToFront() stays maximized, and a broad Timeout regex misclassifies 180s measurement timeouts as fullscreen failures"
  - "Playwright SwiftShader software rendering silently passes functional checks and could be mistaken for real GPU frame-rate evidence without a software-renderer rejection guard"
  - "11 summon cards hash-collide onto 8 generic polygons while ignoring runtime state fields (hopZ, phase, splitDone, cooldownLeft, headCount) and hostile BOSS-cut distinction"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [pixi, particle-container, batching, macos-fullscreen, stress-test, swiftshader, summons, silhouette-iou, regression-tests]
---

# Enforce main-stage particle batching, macOS fullscreen acquisition & error narrowing, and data-driven silhouette IoU guards for 11 summons

## Problem

Across Area D (M1 2000-enemy main-stage batching + Mac stress harness, M2 11 summon paper-cut visuals + hostile variants), four architectural and testing traps surfaced during planning, implementation, and independent `ce-code-review`.

## Symptoms

- **Disconnected stress pipeline vs real main stage:** `src/render/horde/stage.ts` already batched 2000 enemies via `ParticleContainer`, but `src/render/stage.ts` still managed per-entity `Sprite` pairs for normal enemies, `Thing` containers for pickups, and `Sprite` pools for enemy shots. Benchmarks on the demo page did not prove real `Run + createStage` performance.
- **macOS fullscreen acquisition failure & broad retry regex (P1 caught in M1 review):** On macOS (2560x1600 Apple M1), issuing `Browser.setWindowBounds({ windowState: 'fullscreen' })` before `page.bringToFront()` (and without activating Chrome / cycling `normal -> fullscreen`) left the window in `maximized` state, causing `judge.ts` to rightly reject the non-fullscreen canvas. In addition, matching `Timeout` in `isFullscreenProblem` risked catching the 180-second measurement timeout and triggering a spurious kiosk retry, while error messages omitted actual `Browser.getWindowBounds` diagnostics.
- **Software rendering false positives:** Playwright launches Chromium with SwiftShader by default. Without explicit software-renderer rejection in `judge.ts`, software frame rates could pollute hardware stress evidence.
- **Unchecked visual collisions & per-frame geometry cost for summons:** Hashing 11 summon cards onto 8 generic polygons caused immediate silhouette collisions; naive hand-drawn vector shapes rebuilt per frame would risk hurting 2000-enemy frame times, and using `RED` for a friendly imp's low-time alarm flash would visually confuse players with hostile BOSS-cut red-paper summons.

## Solution

1. **Drive `npm run stress` directly through real `Run + createStage` with a shared batched atlas:**
   - Pre-bake all 9 normal enemy kinds (16 facings + crisp white hit-flash frames + data-driven `body_scale` / `fade_share`), pickups (including 8-frame spinning gold), and enemy shots onto one `2048x2048` atlas (`src/render/batch/atlas.ts`, `layout.ts`), verified in Node via pure `planAtlas` budget tests.
   - Replace per-entity pools in `src/render/stage.ts` with three growable `ParticleContainer` layers (`crowd`, `loot`, `foeShots`) using cursor-based parking while preserving `ACTOR_ORDER`, `LAYER_ORDER`, and `Stage.configure({ screenShake, damageNumbers })`.
   - Share `buildRunConfig` (`src/app/run-config.ts`) and read-only `timeAtTargetCap` (`src/game/layers/spawner.ts`) so `src/devtools/stress/page.ts` exercises the exact production loop (`pipeline: 'main-stage'`), while rejecting SwiftShader/llvmpipe/software renderers in `src/devtools/stress/judge.ts`.
2. **Make macOS fullscreen acquisition ordered, diagnostic, and strictly scoped:**
   - In `tools/stress.mjs` (`acquireFullscreen`), activate Chrome (`osascript` on darwin) + `bringToFront()` first, cycle CDP `normal -> fullscreen` with bounded polling on `Browser.getWindowBounds`, fall back to real user-gesture click + `document.documentElement.requestFullscreen()`, and only then fall back to `--kiosk`.
   - Throw a dedicated `FullscreenError` and narrow retries via `shouldRetryWithKiosk(error, kiosk)` so measurement timeouts fail fast without re-running. Always record `fullscreen` (`'cdp' | 'dom' | 'kiosk'`), `chrome`, and `commit` in the stress JSON, and include actual window state & bounds in failure errors.
   - Lock all branches (`cdp`, `cdp -> dom`, `kiosk`, failure diagnostics, timeout non-retry, report fields) with injected unit tests in `tests/unit/tools/stress.test.ts`.
3. **Bake multilayer paper-cut summons once and enforce silhouette & palette invariants in Node unit tests:**
   - Define all 11 summon figures and 6 hostile BOSS-cut variants declaratively (`data/summon_looks.json`, `src/content/summon-looks.ts`, `src/render/summons/{parts,figures,index}.ts`), baking each `${kind}:${camp}` once via `fx.bake` and driving all state animations (`hopZ` shadow separation, bull windup/charge lean, firefly `splitDone` shrink, imp `CARD`/`ORANGE` alarm flash, cerberus dynamic `headCount`, `cooldownLeft` jump kick) through a pure `figurePose` function (`src/render/summons/figure.ts`).
   - Enforce visual distinctness programmatically via a pure 32x32 rasterized `silhouetteMask` + pairwise IoU guard (`tests/unit/render/summon-silhouettes.test.ts`): all 55 summon pairs (`<= 0.711`) and all 88 pairs against legacy 8 shapes (`<= 0.722`) stay below `0.75`, and hostile variants use `RED`/`WINE`/`INK` with zero `SAGE` overlap against ally parts.

## Verification & Prevention

- **Mac M1 real-machine benchmark (`2880x1620`, Apple M1 Metal, `pipeline: 'main-stage'`, `fullscreen: 'cdp'`):**
  - M1 (2000 normals + 3 elites + 150 foe shots + 400 pickups): **60.0 fps (`59.998`), 0.00% slow frames, 0 hitches, longest 18.7 ms**, `draw 0.70 ms`, `render 1.00 ms`, `overflow: 0`, `leaks: 0`.
  - M2 (+ 7 active summons including 5 hostile red-paper variants): **60.0 fps (`59.999`), 0.00% slow frames, 0 hitches, longest 17.7 ms**, `draw 0.66 ms`, `render 1.04 ms`, `overflow: 0`, `leaks: 0`.
- **Hard automated guards:** `planAtlas` budget tests, `batch-containers` leak/layer tests, `stress.test.ts` fullscreen/error-narrowing tests, `summon-looks` 11/6 coverage & palette tests, `summon-silhouettes` IoU tests, `summon-states` pure `figurePose` tests, plus Playwright `batching.spec.ts` and `summons-look.spec.ts`.
