---
title: Wire the Passive Cards Into Combat - Plan
type: feat
date: 2026-12-06
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
origin: docs/handoffs/handoff-ai-passives.md
execution: code
---

# Wire the Passive Cards Into Combat - Plan

## Goal Capsule

**Objective:** Every number on the 18 wireable `template: "passive"` cards changes the fight and is proven by a test, with no change to screens, animation or effects. The two cards whose systems do not exist yet stay untouched and are reported.

**Means:** one aggregation (`cardBonuses`) feeding both `compileStats` and the per-step consumers (KTD1–KTD8).

**Authority:** `docs/handoffs/handoff-ai-passives.md` > this plan > code.

**Stop conditions:** `p_luck` needs a choice screen that shows more than three cards; `p_duration` needs a consumer of `row.duration` (persistent zones or summon lifetime). Stop and report instead of touching UI or inventing zone behaviour.

**Execution profile:** four PRs, one card group each, merged in order only after `gh pr checks --watch` exits 0. The split is user-directed ("一次一组卡，一个 PR").

**Who finishes and ships:** the executor in this session (ce-work workflow), leaving `main` clean and up to date after each merge.

## Product Contract

### Summary

The handed-off passive cards currently carry row values that nothing reads. This work reads them: player stats are recomputed when the deck changes, and the remaining values hook into damage, healing, death, offers, rewards and enemy movement. Two cards stay blocked because the systems they need are missing.

### Problem Frame

`cardBonuses` sums only six fields (damage, cooldown, count, radius, projectile speed, crit). Every other passive row is dead data: the player can pick and level it and nothing happens. The handoff lists 20 such cards and asks for one test per card proving the before/after difference. Sixteen can be wired into existing systems; two need counters or damage hooks ahead of the summon system; two need systems that do not exist.

### Requirements

**Stats (PR 1)**
- R1. `p_vitality` raises max HP by `maxHpBonus` of the stance base and adds the same share to current HP.
- R2. `p_regen` heals `regenPerSec` of max HP every second of active play.
- R3. `p_armor` adds `armorBonus` to the hero's armour.
- R4. `p_shield` gives `maxShield` shield when the card enters the loadout; spent shield never refills by itself.
- R5. `p_evasion` gives `dodgeBonus` chance to take no damage from a hit, rolled with `run.rng` before `hurtHero`.
- R6. `p_speed` raises the hero's speed by `speedBonus` of the stance base.

**Survival (PR 2)**
- R7. `p_revive` revives the hero on death up to `reviveCount` times at `reviveHpPercent` of max HP.
- R8. `p_lifesteal` heals `lifestealPercent` of the damage the hero's hits actually deal.
- R9. `p_invuln` makes the hero invulnerable for `invulnDuration` every `invulnPeriod` seconds.
- R10. `p_focus` makes the hero's hits ignore `armorPenBonus` of enemy armour, capped by the injected armour-pen cap.

**Synergy (PR 3)**
- R11. `p_resonance` adds `resonanceBonus` damage per duplicate card of the same school, up to `maxStacks`.
- R12. `p_magnet` raises every card's `range` by `rangeBonus`.
- R13. `p_slowaura` slows enemies inside `slowRadius` by `slowAmount` while they stay inside.

**Economy and progress (PR 4)**
- R14. `p_growth` raises kill XP by `xpBonus`.
- R15. `p_greed` raises gold from kills by `goldBonus`.
- R16. `p_comprehension` gives the picked card one extra level with `autoLevelUpChance`.

**Summon placeholders (PR 5)**
- R17. `p_curse` adds `summonDamageBonus` to damage from `summon` cards through the shared damage helper.
- R18. `p_leftover` counts kills and adds `summonCount` summon credits every `enemiesPerSummon` kills.

### Scope Boundaries

#### Blocked — needs a system that does not exist

- `p_luck` (`offerBonus`). `src/ui/screens/cards.ts` lays out exactly three offers at fixed positions and keys only 1–3. Showing more candidates requires a screen change, which this work forbids. Reported, not built.
- `p_duration` (`durationBonus`). No code reads `row.duration`: `area` is instant, `summon` is a no-op placeholder. Wiring it needs persistent-zone or summon-lifetime implementation, which is new behaviour and effects, not passive wiring. Reported, not built.

#### Out of scope

- Any file under `src/ui`, `src/render`, `src/audio`, and any colour, animation or effect.
- The summon entity system, persistent zones, and the legacy `horde` path.
- `data/card_roster.json` and `data/card_pending.json` are not edited.

#### Deferred to follow-up

- `p_luck` once the choice screen supports more candidates.
- `p_duration` once a duration consumer exists.
- Real summon units consuming `summonCredits` and `summonDamage`.

### Dependencies

- The stats plumbing (U1) must merge before PRs 2–5 because every later group reads `run.bonuses` / recomputed player stats.
- `p_focus` depends on the armour-pen cap being present in the injected bullet tuning.

## Planning Contract

### Key Technical Decisions

KTD1. **One aggregation feeds everything.** `cardBonuses` sums every wired row field into `Bonuses`; `statModifiers(bonuses, base)` converts proportional stats into `StatModifier`s for `compileStats`. A card is "wired" exactly when its field is summed here.

KTD2. **Stats are recomputed on deck change, with gains carried over.** `createRun` (when a card table is injected) stores `baseStats = statsFromCharacter(character)` and refreshes; `applyOffer` refreshes after a card add or level change. Max-HP and max-shield increases add the same amount to current HP/shield; decreases never drain them, so spent shield does not refill (R4).

KTD3. **Dodge gates `hurtHero` through one entry point.** `tryHurtHero(run, damage)` checks invulnerability, rolls `run.rng` against `player.dodge`, then calls the existing `hurtHero`. All enemy damage paths (contact, enemy shots, bomb blast) call it, so the rule has one implementation.

KTD4. **Armour pen lives in the damage function.** `hurtEnemy` takes the penetration share and the cap and returns the damage dealt. `bullets.ts` passes `run.bonuses.armorPen` and the cap from `BulletTuning`; the dealt value also feeds lifesteal (R8), so no second damage formula appears.

KTD5. **Per-shot damage is one helper.** `shotDamage(base, template, school, bonuses, stacks, crit, critBase)` applies damage bonus, summon bonus (R17), resonance (R11) and crit in that order. `stepRunCards` computes school duplicate stacks once per step and calls it.

KTD6. **Passive timers run in `stepRun` via `hero.ts`.** `regenHero`, `tickPassiveInvuln` and `tryRevive` are exported from `src/game/combat/hero.ts` and called at the top of the step and at the death check. No new file and no hard-coded timing: every number comes from the card row.

KTD7. **Slow aura reuses the existing slow fields.** `stepEnemies` already honours `slowBy` / `slowLeft`; the aura sets them for enemies inside `slowRadius` just before they move, so no second movement path exists.

KTD8. **`p_comprehension` means one extra level on the chosen card.** The card text ("选卡后…直接升到 +1 级") is read as the picked card gaining a free level; it does not grant a second hero level-up. Recorded as an assumption below.

KTD9. **The skipped-level ceiling only goes down.** `SKIPPED_LEVELS_MAX` in `tests/unit/game/cards/effect.test.ts` is set to the measured remainder at the end of each PR. `p_luck` and `p_duration` remain skipped and are named in the PR description.

KTD10. **No new gameplay constants.** Regen is continuous per step, invuln timing comes from the card row, and lifesteal/dodge need no new threshold, so `data/constants.json` gains nothing. The only injected value reused is `armor_pen_cap`, exposed through `BulletTuning`.

### Assumptions

- `p_comprehension` gives the chosen card one extra level (KTD8) rather than starting another hero level-up.
- `p_magnet` scales card `range` (card text: "所有弹体范围"), not a pickup radius; the run has no pickups.
- `p_leftover` credits are counters only until summon units exist (per the handoff).

### High-Level Technical Design

```mermaid
flowchart LR
  S[Run.cardStates] --> B[cardBonuses]
  B -->|stat shares| M[statModifiers]
  M --> C[compileStats]
  C -->|deck change| P[run.player]
  B -->|stored on run| R[run.bonuses]
  R --> H[hero.ts: regen / invuln / revive / dodge]
  R --> DM[bullets.ts: pen / lifesteal]
  R --> AI[enemies/ai.ts: slow aura]
  R --> RW[grantKillRewards: xp / gold / leftover]
  R --> SH[stepRunCards: damage / range / resonance / summon]
  SH --> PS[pendingShots]
  PS --> DM
```

## Implementation Units

| U-ID | Title | Main files | Depends on |
|---|---|---|---|
| U1 | Stats plumbing + five stat passives | `player/stats.ts`, `player/player.ts`, `world/run.ts`, `cards/bonuses.ts`, `cards/apply.ts` | — |
| U2 | `p_regen` | `combat/hero.ts`, `world/run.ts` | U1 |
| U3 | `p_revive`, `p_invuln` | `combat/hero.ts`, `world/run.ts` | U1 |
| U4 | `p_lifesteal`, `p_focus` | `combat/routing.ts`, `combat/bullets.ts`, `content/constants.ts` | U3 |
| U5 | `p_resonance`, `p_curse` | `cards/bonuses.ts`, `cards/runtime.ts` | U1 |
| U6 | `p_magnet`, `p_slowaura` | `cards/runtime.ts`, `enemies/ai.ts` | U1 |
| U7 | `p_growth`, `p_greed`, `p_leftover` | `combat/hero.ts`, `world/run.ts` | U1 |
| U8 | `p_comprehension` | `cards/apply.ts` | U1 |

### PR 1 — Stats (starts immediately)

**Waits on:** nothing.

#### U1. Stats plumbing and the five stat passives

**Goal:** Recompute hero stats whenever the deck changes, and wire `p_vitality`, `p_armor`, `p_shield`, `p_evasion`, `p_speed` (R1, R3, R4, R5, R6).

**Requirements:** R1, R3, R4, R5, R6.

**Dependencies:** none.

**Files:** `src/game/cards/bonuses.ts`, `src/game/player/stats.ts`, `src/game/player/player.ts`, `src/game/player/index.ts`, `src/game/world/run.ts`, `src/game/cards/apply.ts`, `src/game/combat/hero.ts`, `src/game/enemies/ai.ts`, `src/game/combat/bullets.ts`, `src/game/index.ts`, `tests/unit/game/card-effects.test.ts`, `tests/unit/game/stats.test.ts`, `tests/unit/game/cards/effect.test.ts`.

**Approach:**
1. Add the stat fields (`maxHpBonus`, `armorBonus`, `maxShield`, `dodgeBonus`, `speedBonus`) to `Bonuses` and sum them in `cardBonuses`.
2. Add `statModifiers(bonuses, base)` and export it; proportional fields multiply the stance base.
3. Add `maxShield` and `dodge` to `Player`; `createPlayer` starts both at 0.
4. Add `baseStats`, `bonuses` and a `refreshRunStats(run)` export on `Run`; call it from `createRun` when cards are injected and from `applyOffer` after a card change. Carry max-HP/max-shield gains into current values.
5. Add `tryHurtHero(run, damage)` in `hero.ts`; route contact damage, enemy shots and bomb blast through it.
6. `arena()` in the test file calls `refreshRunStats` after replacing `cardStates`.

**Patterns to follow:** `cardBonuses` / `stepRunCards` in `src/game/cards/runtime.ts`; `compileStats` tests in `tests/unit/game/stats.test.ts`.

**Test scenarios:**
- `p_vitality`: base HP 200 → max HP 230 and current HP +30 after refresh; a second level raises it further without resetting HP.
- `p_armor`: armour goes from 0 to 3.
- `p_shield`: shield starts at 30; taking a 10-damage hit leaves 20; a later refresh does not refill it.
- `p_evasion`: with `run.rng` fixed to 0, `tryHurtHero` loses no HP; with 0.99 and dodge 0.05, the same hit lands.
- `p_speed`: speed 200 → 220.
- `statModifiers` unit cases: proportional max HP/speed, flat armour/shield, dodge cap.

**Verification:** the five card tests fail before the change and pass after; `npm run test:unit` stays green; `SKIPPED_LEVELS_MAX` drops by 30.

#### U2. `p_regen`

**Goal:** Heal `regenPerSec` of max HP each second (R2).

**Requirements:** R2.

**Dependencies:** U1.

**Files:** `src/game/combat/hero.ts`, `src/game/world/run.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:** add `regenHero(run, dt)` in `hero.ts`, call it once per active step after the clock tick; clamp at max HP. Read only `run.bonuses.regenPerSec` and `player.maxHp`.

**Test scenarios:** one second of steps heals `maxHp * 0.015`; HP never passes max HP; a run without the card does not heal.

**Verification:** the before/after delta matches the card row; no new constant.

### PR 2 — Survival

**Waits on:** PR 1 (merge order only; builds on `run.bonuses` and `refreshRunStats`).

#### U3. `p_revive` and `p_invuln`

**Goal:** Revive on death (R7) and grant periodic invulnerability (R9).

**Requirements:** R7, R9.

**Dependencies:** U1.

**Files:** `src/game/combat/hero.ts`, `src/game/world/run.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:**
1. Add `revivesUsed` and `invulnClock` to `Run`.
2. `tryRevive(run)` consumes one of `reviveCount` and sets HP to `round(maxHp * reviveHpPercent)`; the death check settles only when it returns false.
3. `tickPassiveInvuln(run, dt)` advances the clock and sets `player.safeFor` for `invulnDuration` each period, repeating if several periods pass in one step.

**Test scenarios:**
- HP 0 with `p_revive` level 1 → HP equals max HP, phase stays `field`; a second death settles the run.
- `p_revive` level 5 → two revives, the second at the row's percentage.
- `tickPassiveInvuln` given one period → `safeFor >= invulnDuration`; the next period fires again.

**Verification:** death no longer settles while revives remain; invuln timing comes from the row.

#### U4. `p_lifesteal` and `p_focus`

**Goal:** Heal from dealt damage (R8) and ignore part of enemy armour (R10).

**Requirements:** R8, R10.

**Dependencies:** U3.

**Files:** `src/game/combat/routing.ts`, `src/game/combat/bullets.ts`, `src/game/combat/hero.ts`, `src/content/constants.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:**
1. `hurtEnemy(e, damage, penShare?, penCap?)` returns the dealt amount; armour becomes `armor * (1 - min(pen, cap))`.
2. `BulletTuning` gains `armorPenCap`, composed from `constants.combat.armor_pen_cap` in `src/content/constants.ts`.
3. In `launch` and `stepBullets`, pass `run.bonuses.armorPen` and the cap; add `healFromDamage(run, dealt)` after a hit.
4. `applyShots` keeps working by passing no penetration.

**Test scenarios:**
- A hit dealing 10 with 3% lifesteal heals 0.3 HP, clamped at max.
- Enemy armour 10, damage 20: no focus deals 10; level-5 focus (0.35) deals 13.5.
- Penetration is capped by `armorPenCap` even when the card's share exceeds it.

**Verification:** dealt damage is computed once and used for both HP loss and healing; existing bullet tests stay green.

### PR 3 — Synergy

**Waits on:** PR 1 (merge order only).

#### U5. `p_resonance` and `p_curse`

**Goal:** School duplicates add damage (R11); summon cards get their damage bonus (R17).

**Requirements:** R11, R17.

**Dependencies:** U1.

**Files:** `src/game/cards/bonuses.ts`, `src/game/cards/runtime.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:** add `resonanceBonus`, `maxStacks` (max, not sum), and `summonDamage`. Add `shotDamage(...)` applying damage → summon → resonance → crit. `stepRunCards` counts cards per school once per step and passes the capped duplicate count.

**Test scenarios:**
- Two precision cards + level-1 resonance → the second card's shot is `1 + 0.10` times its base damage.
- Four duplicates at level 1 → only 3 stacks apply.
- A `summon` shot with level-1 curse → `1.15` times base; a non-summon shot is unchanged.

**Verification:** one damage formula; the helper's output is what the shot carries.

#### U6. `p_magnet` and `p_slowaura`

**Goal:** Card range scales (R12); nearby enemies slow (R13).

**Requirements:** R12, R13.

**Dependencies:** U1.

**Files:** `src/game/cards/runtime.ts`, `src/game/world/run.ts`, `src/game/enemies/ai.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:**
1. In `stepRunCards`, scale `row.range` by `1 + rangeBonus` when present, mirroring the radius rule.
2. Add `slowRadius` / `slowAmount` to `Bonuses`; in `stepEnemies`, before each enemy moves, set `slowBy` / `slowLeft` when it is inside the hero's aura.

**Test scenarios:**
- A projectile whose target sits just past its base range fires only with `p_magnet`.
- An enemy at 100 units with level-1 aura moves at 85% speed; after leaving the radius it returns to full speed.

**Verification:** no second movement path; the aura uses the existing slow fields.

### PR 4 — Economy and progress

**Waits on:** PR 1 (merge order only).

#### U7. `p_growth`, `p_greed`, `p_leftover`

**Goal:** Scale kill XP and gold (R14, R15); count kills toward summons (R18).

**Requirements:** R14, R15, R18.

**Dependencies:** U1.

**Files:** `src/game/combat/hero.ts`, `src/game/world/run.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:** add `xpBonus`, `goldBonus`, `enemiesPerSummon`, `summonCount` to `Bonuses`. In `grantKillRewards`, multiply XP and each gold gain; count every kill and convert completed groups into `run.summonCredits` (new Run counters), leaving the credits unused until summons exist.

**Test scenarios:**
- The same kill grants 1.10× XP with level-1 growth.
- A `goldAlways` kill grants `round(5 * 1.15)` gold with level-1 greed.
- 25 kills with level-1 leftover → one summon credit and a zero remainder; 24 kills → none.

**Verification:** values are read from the card rows; credits are a counter only and are documented as such.

#### U8. `p_comprehension`

**Goal:** A card pick can grant one extra level (R16, KTD8).

**Requirements:** R16.

**Dependencies:** U1.

**Files:** `src/game/cards/apply.ts`, `tests/unit/game/card-effects.test.ts`.

**Approach:** after applying a card offer, roll `run.rng` against `autoLevelUpChance` and raise that card one level, capped at max; heal/gold offers are unaffected. Refresh stats once afterwards.

**Test scenarios:**
- With `run.rng` fixed to 0 and level-1 comprehension, one pick leaves the card at level index 1.
- With 0.99, the card stays at index 0.
- A heal offer never grants a card level.

**Verification:** the extra level is visible in `cardStates` and the HUD's existing level text, with no screen change.

## Verification Contract

- `npm run build:single` builds the friend build.
- `npm test` runs the unit suite and the browser suite; it must pass locally before each commit.
- `npm run typecheck` is part of the build; CI also runs it.
- Per PR: create branch `feat/passives-<group>`, commit `feat(cards): …`, push, open PR, then `gh pr checks <n> --watch`; merge only on exit code 0 with `gh pr merge <n> --squash --delete-branch`, then pull `main`.
- Never force-push, never bypass checks, never skip or weaken an existing test.
- `tests/unit/tools/no-skipped-tests.test.ts` must keep passing; `SKIPPED_LEVELS_MAX` only decreases.

## Definition of Done

- 18 cards from the handoff are wired and each has a before/after test tied to its data row.
- `p_luck` and `p_duration` are untouched and reported as blocked with the exact missing system.
- No file under `src/ui`, `src/render` or `src/audio` is modified.
- No gameplay number is hard-coded in the game layer; new values come from card rows or injected tuning.
- Each PR is green in CI and merged; `main` is clean and current after the last merge.
- `p_curse` and `p_leftover` are documented as value/counter wiring awaiting summon units.
