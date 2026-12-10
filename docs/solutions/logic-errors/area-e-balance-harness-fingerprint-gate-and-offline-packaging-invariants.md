---
title: Enforce shared run/shop primitives, per-school and net-delta card audits, and verdict-checked fingerprint gates for offline friend packaging
date: 2026-12-10
category: logic-errors
module: balance-harness, data-tuning, and friend-packaging
problem_type: logic_error
component: balance_and_release_tools
symptoms:
  - "Headless balance bot hand-wrote createRun without merchantPlan (zero merchant visits ever occurred), mislabeled boss-phase defeats as field deaths, and had a dead-code usefulLeft branch that produced 0 shop refreshes"
  - "Tuning for a weak bot nerfed L1/L2 BOSS damage to 3–4 (far below elites) and enemyCapMax to 10, while later restoring BOSS threat dropped the summon school from 5/6 wins to 0/6 without failing stance-only win-rate gates"
  - "87-card audit originally checked only attack cards and discarded control-run deltas for 30 support cards, while numeric edits drifted from hardcoded text in data/characters.json and data/cards_functional.json"
  - "tools/package.mjs originally verified only the data/ fingerprint in summary.md without checking the 'G1–G8 全部通过' verdict line, allowing a failing balance run to pass packaging"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [balance, headless-bot, per-school-gate, card-audit, fingerprint, packaging, offline-e2e, regression-tests]
---

# Enforce shared run/shop primitives, per-school and net-delta card audits, and verdict-checked fingerprint gates for offline friend packaging

## Problem

Across Area E (M1 dual-stance 87-card calibration + G1–G8 hard gates, M2 `file://` offline E2E + friend guide + fingerprint-gated packaging + Mac stress zero-regression), independent `ce-code-review` exposed five recurring failure modes where automated balance checks and release gates could silently report green while hiding real gameplay or packaging defects.

## Symptoms

- **Bot-vs-App config drift and dead-code shop refresh (M1 R1):** `tests/balance/bot.ts` constructed its own `RunConfig` and omitted `merchantPlan`, so merchants never spawned in historical balance sweeps. After wiring merchants, `usefulLeft` broke out of the refresh loop whenever any affordable card remained on the shelf even after the per-visit purchase cap was exhausted, leaving total refreshes at `0` and leaving higher refresh tiers (`30/40/55/70`) untested.
- **Hidden tuning regressions masked by coarse aggregates (M1 R1 & R2):** Early tuning lowered `hunter`/`prism` hazard damage from `22/24` to `3/4` and `enemyCapMax` from `200` to `10` to boost bot win rate. After restoring BOSS threat (`16/18/30` contact, `18/20/56` hazard, `16/18/20` minion caps), overall stance win rates stayed healthy (`78%`/`76%`), hiding that the `summon` school collapsed from `5/6` to `0/6` because G2 only gated per stance.
- **Support-card blind spot & text/data drift (M1 R1):** `probe.ts` and `gates.ts` discarded control-run deltas for support cards (letting 14 non-exempt support cards pass with identical Lv1–Lv5 readings). Numeric edits in `data/characters.json` (`maxHp`/`speed`) and `data/cards_functional.json` (`e_gamble`, `e_idle`, `e_roam`) drifted from prose descriptions, and `src/game/cards/posture.ts` still contained hardcoded trait literals (`-500`, `3`, `+1`).
- **Fingerprint-only package gate false positive (M2 R1):** Because `tests/balance/report.test.ts` wrote `summary.md` before asserting gates, a failing `npm run balance` run wrote a matching fresh `data/` fingerprint alongside `结论：... 未通过，不能交付`. `tools/package.mjs` originally checked only the fingerprint match, so `npm run package` would still ship a build with a failing balance summary.
- **Transient Mac stress noise vs regression (M2):** Running `npm run stress` immediately after full E2E/balance load produced `58.6 fps` / `81` hitches (`sim p99 6.9 ms`), whereas a clean idle re-run on the exact same commit and entity count returned `60.0 fps` / `0` hitches / `17.8 ms` max (`sim p99 4.0 ms`), matching Area D's baseline.

## Solution

1. **Share production primitives with the balance bot and lock bot regressions with unit tests:**
   - Switch `tests/balance/bot.ts` to `buildRunConfig` (`src/app/run-config.ts`), extract behavior-neutral `shelfBook` in `src/game/loot/merchant.ts` shared with `src/app/game-app.ts`, and attribute defeat phase from the pre-step phase (`diedFloor`/`diedPhase`).
   - Fix `usefulLeft` to require `buys < maxBuys` and add both unit coverage (`tests/unit/balance/shop-policy.test.ts`) and a pre-write refresh assertion in `tests/balance/report.test.ts`.
   - Move posture trait literals into `data/characters.json` (`traitTuning`), throw explicitly on missing/malformed `traitTuning` in `src/content/characters.ts`, and lock exact parity in `tests/unit/game/cards/posture-tuning.test.ts` + `no-hardcoded-constants.test.ts`.
2. **Tighten balance gates to catch per-school collapses, support-card dead weight, and text drift:**
   - Add a per-school win-rate floor (`schoolWinRateMin: 0.5`) to G2 (`tests/balance/gates.ts`) and verify failure on `<50%` in `tests/unit/balance/gates.test.ts`; buff `data/cards_summon.json` L4/L5 scaling to lift `summon` from `0/6` to `4/6 (67%)` without exceeding G7's `2.5×` dominance cap.
   - Record net control-run `delta` for non-exempt support cards in `tests/balance/probe.ts` and assert non-zero gain + non-regression (`L5 >= L1`) across all non-exempt attack and support cards in G7.
   - Add `tests/unit/content/characters-consistency.test.ts` and `tests/unit/content/cards-text-consistency.test.ts` so prose numbers in `characters.json` and tuned cards cannot drift from numeric fields.
   - Move rage scaling earlier (`targetIncrement: 200`, `targetInterval: 12`, keeping `targetCap: 2000` and `maxEnemyShots: 150` intact) so `tAtCap` moves to `516s / 504s / 444s` (earlier than `620s / 560s / 500s`), locked in `tests/unit/game/spawner.test.ts`.
3. **Bind balance parts, summary verdicts, and offline packaging with hard pre-checks:**
   - Stamp every parallel balance shard (`production/qa/evidence/balance/parts/*.json`) with the current `data/` fingerprint (`tools/balance-fingerprint.mjs`) and reject stale shards in `report.test.ts`.
   - In `tools/package.mjs` (`checkBalance` + `COMPANIONS` pre-check), require before running any step or copying any file: (a) `summary.md` and `FRIEND-GUIDE.md` both exist, (b) `summary.md` fingerprint matches current `data/`, and (c) `summary.md` contains `结论：G1–G8 全部通过`. Lock all failure branches (missing, mismatched, failed verdict, missing companion) in `tests/unit/tools/package.test.ts`.
   - Enforce zero remote requests across all 5 `file://` cases in `tests/integration/offline.spec.ts` via a WeakMap-backed `afterEach` assertion.
   - Preserve both Mac stress runs (`20261210-000355-darwin-gpu-e-m2` and clean re-run `20261210-000632-darwin-gpu-e-m2-r2`) in `production/qa/evidence/horde-stress/` for audit transparency.

## Verification & Prevention

- **Final M1 + M2 gate snapshot on `main` (`bf51dfc`):**
  - `npm run typecheck`: pass
  - `npm run test:unit`: **99 files / 1422 tests pass** (including `docs-structure`, `no-hardcoded-constants`, `characters-consistency`, `cards-text-consistency`, `gates`, `shop-policy`, `package`)
  - `npm run balance` (data fingerprint `c38f1b13b2daa377caa442d1ab71c1e1d3fb7fdd5e730a7cbc47dd2f6c577b08`): **G1–G8 all pass** (stances `89% / 86%`, all 6 schools `>= 67%`, bosses median `59s / 53s / 61s` and P90 `102s / 96s / 113s`, run median `1388s`, max gold `238 <= 240`, 87/87 cards audited)
  - `npm run test:e2e`: **46/46 pass** (including 5 `file://` offline dual-stance/persistence/clipboard-fallback cases)
  - Mac `npm run stress` (`e-m2-r2`): **60.0 fps (`59.999`), 0.00% slow frames, 0 hitches, longest 17.8 ms, `overflow: 0`, `leaks: 0`**
  - `npm run package` on clean `main`: outputs single-file HTML + matching-prefix `.balance.md` + `.说明.md` into `release/`.
