---
title: Avoid zero-damage combat loops from center-to-center spatial queries and flush stop distances
date: 2026-12-07
category: logic-errors
module: combat and summons
problem_type: logic_error
component: service_layer
symptoms:
  - "Melee summons (s_duck, s_hero) stop at attack range and swing repeatedly on cooldown while dealing zero damage"
  - "Charger summons (s_bull) miss wide enemies (elites, BOSS) while multiplying area damage on clustered enemies"
  - "Mobile shooter summons (w_drone) stop at exact row.range and fire zero bullets indefinitely"
  - "Diagonal melee approach stalls just outside contact range due to IEEE-754 rounding, and zero-distance overlap produces NaN dash vectors"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [combat-geometry, spatial-grid, summons, floating-point, melee, charger, shooter, regression-tests]
---

# Avoid zero-damage combat loops from center-to-center spatial queries and flush stop distances

## Problem

Mixing center-to-center spatial grid queries (`src/core/grid.ts:35-49`), strict less-than targeting checks (`src/game/enemies/runtime.ts:300-301`), radius-sum contact checks, and exact flush stopping distances caused four distinct zero-damage, multiplied-damage, and `NaN`-position defects across summon and enemy combat. Because early unit tests only checked `pendingShots.length` without executing `launch`, tested small `r = 10` enemies on axis-aligned `y = 0` coordinates, or started entities inside stopping range, every broken geometry passed unit tests silently until full-file code review caught the invariants.

## Symptoms

- **Melee summons (`s_duck`, `s_hero`) dealt 0 damage at their own stopping distance:** `stepSummonMove` stopped melee units at `summon.radius + target.radius + tuning.meleeReach` (`12 + 10 + 14 = 36 px` for a `r = 10` chaser, `104–118 px` for BOSS radii `78/84/92`), while pre-fix review notes showed the melee area emission previously used `defaultRadius + meleeReach = 26 px` through `field.grid.query`, which compares center-to-center distance without adding `enemy.radius`.
- **Charger summons (`s_bull`) dealt 0 damage to wide enemies and N× damage to clusters:** Overlap detection used `summon.radius + enemy.radius`, marking wide elites/BOSSes as touched in `hitIds` while a fixed `26 px` circular AoE missed them; emitting one circular AoE per newly touched enemy also multiplied damage on clustered neighbors.
- **Mobile shooter (`w_drone`, level 1 `row.range = 420`) stopped and never fired:** When chasing a stationary or slower retreating enemy at `420 <= d < 480` (`seek_radius = 480`), `walkToward` stopped at `row.range` (`420 px`), while `nearestEnemy` rejected `d2 >= maxD2` (`src/game/enemies/runtime.ts:300-301`), yielding 0 shots.
- **Diagonal floating-point stall and `0 / 0 = NaN` dash vectors:** In diagonal movement, rounding around `step = d - stop` left `d` slightly above `contact` (`< 0.5 ULP`, observed stalling on non-axial approaches during pre-merge review) so `<= contact` never fired; units allowed to stop at `0` distance overlapped an enemy center (`d === 0`) so enemy dash vector normalization (`dx / d`) produced `NaN`.

## What Didn't Work

- **Asserting `run.pendingShots.length > 0` in isolation:** Emitting a `Shot` did not verify whether `launch` and `field.grid.query` actually reached the target's HP.
- **Axis-aligned `y = 0` and single small-enemy fixtures:** Testing one `r = 10` enemy inside `26 px` on `y = 0` never exercised wide `r = 80` hitboxes, clustered neighbor spillover, `430 px -> 420 px` boundary entry, or non-axial IEEE-754 rounding.

## Solution

Three coordinated invariants resolve all four failure modes in full `stepRun` simulation:

1. **Stop moving attackers strictly inside their firing/swing threshold (`stopAt - 1`):**
   In `src/game/summons/engine.ts:53-64`, `walkToward` retracts positive stopping distances by 1 px so units always land inside `< range` and `<= contact` despite diagonal rounding:

   ```ts
   function walkToward(summon: SummonInstance, target: EnemyInstance | null, stopAt: number, dt: number): void {
     if (!target) return;
     const stop = stopAt > 0 ? Math.max(0, stopAt - 1) : 0;
     const dx = target.x - summon.x, dy = target.y - summon.y;
     const d = Math.hypot(dx, dy);
     if (d <= stop || d <= 0) return;
     const step = Math.min((summon.speed ?? 0) * dt, d - stop);
     summon.x += (dx / d) * step;
     summon.y += (dy / d) * step;
   }
   ```

2. **Use explicit `Shot.targets` for contact-based melee and charge hits:**
   Added `targets?: readonly EnemyInstance[]` to `Shot` (`src/game/cards/behaviour.ts:51`). In `launch` (`src/game/combat/bullets.ts:63-70`), when `shot.targets` is defined, `launch` skips center-to-center `field.grid.query` and settles each living target through the standard `damageEnemy` + `damageRecord` pipeline. Both `melee` and `charger` (`src/game/summons/engine.ts:194-220`) pass exact touched targets `[target]` / `[enemy]`.

3. **Guard every `dx / d` vector normalization against `d === 0`:**
   In `src/game/enemies/ai.ts:87-91`, enemy dash lock falls back cleanly when an enemy and its target share coordinates:

   ```ts
   if (d <= def.chargeTrigger! && onScreen) {
     e.phase = 'windup'; e.windup = def.chargeWindup!;
     e.dirX = d > 0 ? dx / d : 1;
     e.dirY = d > 0 ? dy / d : 0;
   }
   ```

## Why This Works

- `src/core/grid.ts:41-42` checks `dx * dx + dy * dy > r2`, treating enemies as center points rather than circles. Body-contact hits depend on `summon.radius + enemy.radius` (`+ tuning.meleeReach` for melee), spanning `18–22 px` (charge) / `32–36 px` (melee) against small enemies (`shard` r=6, `dart` r=8, `chaser` r=10) up to `90–104 px` (charge) / `104–118 px` (melee) against BOSSes (`hunter` r=78, `prism` r=84, `core` r=92), so fixed-radius point queries cannot match body contact without either leaking neighbor hits or missing wide bosses. Bypassing the grid with `Shot.targets` preserves `damageEnemy` armor/crit/`damageRecord`/event routing (`src/game/combat/routing.ts:27-55`) while hitting the exact touched entity once.
- Subtracting `1 px` from positive `stopAt` exceeds IEEE-754 half-ULP rounding (`~1e-14`) by 14 orders of magnitude, preventing diagonal `walkToward` from freezing just outside `< range` (`d2 < maxD2`) or `<= contact`.
- Guarding `d > 0` prevents `0 / 0 = NaN` from propagating into `e.x += e.dirX * speed * dt` across dash frames.

## Prevention

- **Geometry rule for Area B (BOSSes / cut-cards) and future combat behaviors:** Never pair a flush stopping distance (`walkToward(..., stopAt)`) with `< stopAt` or IEEE-754 exact `<= stopAt` triggers without an inner margin, and never route variable-radius body-contact hits through a fixed center-to-center `field.grid.query` circle.
- **Normalization rule:** Every `dx / d`, `dy / d` unit vector computation in movement or projectile locking must guard `d > 0` (or `d || 1`).
- **End-to-end hit-verification rule:** Unit tests for combat cards and summons must run through `stepRun` (or `launch`) and assert real `enemy.hp` reduction rather than stopping at `pendingShots.length`, covering four adversarial shapes established in `tests/unit/game/summons-integration.test.ts:129-303`:
  - Wide targets (`radius: 80`) alongside normal targets (`radius: 10`)
  - Clustered enemies (`3` tightly spaced neighbors + a `4`th target) checking 1 hit each
  - Targets starting slightly beyond `row.range` (`430 px` vs `420 px`)
  - 12 non-axial diagonal approach angles

## Related Issues

- Planned and resolved under [complete-combat-card-pool-plan](../../plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md)
