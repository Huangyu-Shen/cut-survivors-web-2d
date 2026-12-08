---
title: Enforce unbounded-world coordinates, dash exclusivity, safe-point rotation, and source-tagged caps across BOSS and elite cut-card execution
date: 2026-12-07
category: logic-errors
module: boss, elites, and cut-card executor
problem_type: logic_error
component: service_layer
symptoms:
  - "Dash bosses, hostile summons, and chest triggers teleport back to (0..1600, 0..900) when triggered at negative or distant world coordinates"
  - "A single rejected card permanently stalls the cut-card track or elite preview because the cursor never advances, or non-damaging warden domains block lethal safe-point sampling"
  - "Dual-track dashes (BOSS exclusive rebound-charge vs cut-card dash, or elite hunter charge vs cut-card dash) overlap on one caster body, causing 400+ px teleports, speed stacking, or knockback drift off the drawn warning corridor"
  - "BOSS exclusive projectiles share the 40-shot cut-card cap and silently drop bullets when cut shots are on screen, while double-helix elapsed time increments twice per step"
  - "HUD boss nameplate replays its 520 ms drop-in animation on every cast highlight change, and hero debuff chips render underneath the hero body"
root_cause: logic_error
resolution_type: code_fix
severity: high
tags: [boss, elites, cut-cards, dash, safe-point, unbounded-world, enemy-shots, hud, regression-tests]
---

# Enforce unbounded-world coordinates, dash exclusivity, safe-point rotation, and source-tagged caps across BOSS and elite cut-card execution

## Problem

Across Area B (BOSS encounters, 7 unified cut-card prototypes, and elite 0.3× previews), six recurring classes of integration bugs passed isolated unit tests that pinned the hero near `(800, 450)` with `boss.speed = 0`, yet broke immediately under realistic `stepRun` probes with unbounded movement, moving casters, multi-track concurrency, and knockback/pull cards.

## Symptoms

- **Origin-rectangle clamping in an unbounded world:** Clamping dashes, hostile summons, and `p_chest` pickups to `[0..1600, 0..900]` teleported BOSSes, summons, and chests thousands of pixels back toward the origin whenever players entered portals at coordinates such as `(-3000, 2500)`.
- **Head-of-line track starvation & non-damaging safe-point deadlocks:** Keeping `track.next` / `cutNext` stationary on safe-point rejection let a single uncastable card stall the entire cut-card track for 60 s. Including non-damaging warden domains (`r = 180`) in lethal safe-point sampling blocked 35/87 cards whenever a warden stood adjacent to the hero.
- **Unexclusive caster body control & corridor drift:** Allowing exclusive `rebound-charge` and cut-card dashes (or hunter charge and elite cut-dash) to run concurrently teleported the caster and cleared `dashing` early; letting casters chase or be pushed by player knockback/pull (`w_pillar`, `w_singularity`) during dash warning or dash execution shifted the real hit corridor off the drawn warning; drawing narrow warning corridors (`halfWidth < caster.radius`) caused hits far outside the drawn boundary.
- **Untagged shared caps & double-ticked timers:** Treating any `EnemyShot` with `castId !== undefined` as a cut-card shot caused BOSS exclusive volleys/helices/rearrange barrages to drop bullets against the 40-shot cut cap. Incrementing `double-helix` `elapsed` in both Produce and Consume doubled its firing rate (0.53 s instead of 1.2 s).
- **Incomplete lifecycle resets on portal entry / floor transition:** Clearing `boss.dashes = []` directly without `clearDashes` left retained elites permanently `dashing = true` (0 contact damage); mutating `run.enemies.enemies` while iterating it during `purgeCasterArtifacts` skipped subsequent elites; failing to reset `run.triggerPayouts` in `startFight` capped trigger gold per run instead of per boss fight.
- **HUD/stage readability regressions:** Putting `castIndex` and critical notice into a full HUD rebuild key re-triggered the 520 ms `dropIn` entrance animation 16 times in 30 s; placing the hero `feet` debuff layer beneath `body` (`r = 23`) hid `r = 22` debuff chips behind the hero silhouette.

## Solution

1. **Keep all combat geometry unbounded (relative to caster/hero):**
   Remove absolute `(0..1600, 0..900)` world clamps in `src/game/boss/dash.ts`, `src/game/summons/hostile.ts`, and `src/game/boss/windows.ts`. Anchor spawns, dashes, and chests relative to frozen `warning.originX/Y` and target direction.
2. **Enforce single-owner dash exclusivity, corridor width alignment, and knockback immunity:**
   - Gate all dash starts (BOSS exclusive, BOSS cut, elite cut, and hunter hunt) on `casterDashBusy` (`src/game/boss/dash.ts`, `src/game/boss/fight.ts`, `src/game/enemies/elites.ts`), deferring without advancing the track cursor when busy.
   - Lock caster movement during dash warning, widen drawn warning corridors to `max(halfWidth, caster.radius)` with rounded end-caps (`src/render/fx/hazards.ts`), and skip `push` in `src/game/combat/bullets.ts` whenever `e.casterId !== undefined && casterDashBusy(run, e.casterId)`.
   - Use `warning.originX/Y` as the immutable origin for live actions (`src/game/boss/actions.ts`).
3. **Separate lethal safe-point sampling from area budget and rotate rejected cursors:**
   - Exclude non-damaging effects (e.g., warden domain circle, pure debuff/trigger/summon warnings) from lethal `existingHazards` in `src/game/boss/safety.ts`, while keeping `warnedSpace` for area budgeting and including `warning.pending` and active BOSS actions in safe-point checks.
   - Advance `track.next` / `cutNext` on temporary rejection so no single card can starve subsequent cards.
4. **Tag shot ownership explicitly and tick each action timer once:**
   - Add an explicit `fromCut` boolean on enemy shot requests/instances (`src/game/enemies/ai.ts`) so the 40-shot cut cap counts only cut-card and hostile-summon shots.
   - Increment `elapsed` in a single phase (`Produce`) and only check expiry in `Consume` (`src/game/boss/actions.ts`).
   - Enforce per-caster alive attachment limits (`eliteMaxSummons`) in `src/game/combat/spawns.ts` and skip `isAttachment(e)` across `goldPerHit`, `push`, warden auras, bombs, loot, XP, kills, and horde rendering.
5. **Use lifecycle helpers on transitions and update HUD highlights in place:**
   - In `startFight` (`src/game/boss/fight.ts`), iterate `[...run.enemies.enemies]` to call `purgeCasterArtifacts` on elites, call `clearDashes(run)` instead of `boss.dashes = []`, and clear `run.triggerPayouts`.
   - Trigger `dropIn` in `src/ui/screens/hud.ts` only on boss appearance/switch; update active cut-slot highlight and critical banner (`y = 240`, below the 6-slot strip) in place. Place the hero `feet` layer above `body` (`shield -> body -> feet -> bar`) in `src/render/fx/figures.ts`.

## Prevention

- **Test with realistic non-origin, moving-caster fixtures:** New BOSS/elite/cut-card tests must run full `stepRun` at distant negative coordinates (e.g., `(-3000, 2500)`), with real caster movement speed (not `speed = 0`), active knockback/pull cards (`w_pillar`, `w_singularity`), and concurrent dual tracks.
- **Never clear entity-owning arrays raw or mutate iterated arrays:** Always reset dashes via `clearDashes` and iterate a shallow copy `[...run.enemies.enemies]` when calling `purgeCasterArtifacts`.
- **Single-source identity & caps:** Distinguish cut-card entities/shots with explicit flags (`fromCut`, `isAttachment`, `casterId`) instead of overloading `castId !== undefined`.

## Related Issues

- Planned and resolved across M1–M3 under [boss-encounters-and-cut-prototypes-plan](../../plans/2026-12-07-1538-feat-boss-encounters-and-cut-prototypes-plan.md)
- Complements [combat-stop-distance-and-center-query-geometry](./combat-stop-distance-and-center-query-geometry.md)
