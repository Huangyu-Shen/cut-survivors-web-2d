import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BULLETS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, ESSENCE_TUNING,
  LAYERS, LOOT, PICKUP_TUNING, XP_CURVE, allCards, characterById,
} from '../../../src/content';
import {
  EVT_EXPLOSION, EVT_LEVEL_UP, EVT_PICKUP, applyOffer, collectGroundXpForBoss, createRun,
  curveValue, effectiveLevel, enterPortal, grantEssence, grantKillRewards, pickupRadius, sealUnownedCard,
  spawnPickup, stepPickups, stepRun,
} from '../../../src/game';
import { refreshRunStats } from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';
import type { Run } from '../../../src/game';

const CARDS = allCards();
const chaser = ENEMIES.find(e => e.id === 'chaser')!;

function makePickupRun(held: string[] = []): Run {
  const run = createRun({
    character: characterById('sword-precision'),
    layers: LAYERS,
    seed: 11,
    xpCurve: XP_CURVE,
    cards: CARDS,
    enemies: ENEMIES,
    bullets: BULLETS,
    loot: LOOT,
    combat: COMBAT_TUNING,
    bossDefs: BOSSES,
    bossScaling: BOSS_SCALING,
    cutMoves: CUT_MOVES,
    cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING,
    essenceTuning: ESSENCE_TUNING,
  });
  if (held.length > 0) {
    run.cards.owned.push(...held);
    run.cardStates = buildCardStates(run.cards.owned, CARDS);
    refreshRunStats(run);
  }
  return run;
}

describe('U2 ground pickups pool & essence', () => {
  it('spawns XP orbs on kills instead of granting immediate XP, and collects them when within pickup radius', () => {
    const run = makePickupRun();
    run.enemies.killsThisStep.push({ kind: chaser.id, x: 500, y: 0 });
    grantKillRewards(run);

    expect(run.xp).toBe(0);
    expect(run.pickups.some(p => p.kind === 'xp')).toBe(true);

    // Hero stays far away: XP orb remains on the ground.
    stepPickups(run, 1 / 60);
    expect(run.xp).toBe(0);

    // Move hero within basePickupRadius; orb pulls in and grants XP + EVT_PICKUP.
    run.player.x = 500 - PICKUP_TUNING.basePickupRadius + 10;
    for (let i = 0; i < 30 && run.pickups.some(p => p.kind === 'xp'); i++) {
      stepPickups(run, 1 / 60);
    }
    expect(run.xp).toBeGreaterThan(0);
    const kinds = Array.from(run.events.kind.slice(0, run.events.length));
    expect(kinds).toContain(EVT_PICKUP);
  });

  it('merges XP orbs losslessly when pool capacity is reached', () => {
    const run = makePickupRun();
    const totalToSpawn = PICKUP_TUNING.poolCapacity + 25;
    let expectedTotal = 0;
    for (let i = 0; i < totalToSpawn; i++) {
      const value = 3.5;
      expectedTotal += value;
      spawnPickup(run, 'xp', 400 + (i % 20) * 15, 200 + Math.floor(i / 20) * 15, value);
    }
    expect(run.pickups.length).toBeLessThanOrEqual(PICKUP_TUNING.poolCapacity);
    const groundSum = run.pickups.filter(p => p.kind === 'xp').reduce((sum, p) => sum + p.value, 0);
    expect(groundSum).toBeCloseTo(expectedTotal, 6);
  });

  it('never overwrites a sole XP orb when poolCapacity is full of non-XP pickups', () => {
    const run = makePickupRun();
    spawnPickup(run, 'xp', 100, 100, 77);
    for (let i = 1; i < PICKUP_TUNING.poolCapacity; i++) {
      spawnPickup(run, 'heal', 200 + i, 200, PICKUP_TUNING.healFraction);
    }
    spawnPickup(run, 'bomb', 300, 300, PICKUP_TUNING.bombEliteHpFraction);
    expect(run.pickups.length).toBe(PICKUP_TUNING.poolCapacity);
    const groundSum = run.pickups.filter(p => p.kind === 'xp').reduce((sum, p) => sum + p.value, 0);
    expect(groundSum).toBe(77);
  });

  it('expands pickup radius with p_magnet and pulls field XP/gold orbs when magnet pickup is collected', () => {
    const base = makePickupRun();
    const magnetized = makePickupRun(['p_magnet']);
    expect(pickupRadius(magnetized)).toBeGreaterThan(pickupRadius(base));

    spawnPickup(base, 'xp', 900, 900, 20);
    spawnPickup(base, 'gold', -800, 600, 10);
    spawnPickup(base, 'magnet', 0, 0, 1);

    stepPickups(base, 1 / 60);
    expect(base.pickups.filter(p => p.kind === 'xp' || p.kind === 'gold').every(p => p.magnetized === true)).toBe(true);

    for (let i = 0; i < 300 && base.pickups.length > 0; i++) {
      stepPickups(base, 1 / 60);
    }
    expect(base.xp).toBe(20);
    expect(base.gold).toBe(10);
  });

  it('bomb kills normal enemies, deals bombEliteHpFraction maxHp to elites without one-shotting, ignores BOSS, and emits EVT_EXPLOSION', () => {
    const run = makePickupRun();
    run.enemies.enemies.push(
      { kind: 'chaser', x: 300, y: 0, hp: 50, maxHp: 50, radius: 10, speed: 50, damage: 5, armor: 0, flash: 0, windup: 0, chargeTimer: 0 },
      { kind: 'hunter', elite: 'hunter', x: 350, y: 0, hp: 400, maxHp: 400, radius: 16, speed: 60, damage: 12, armor: 2, flash: 0, windup: 0, chargeTimer: 0 },
      { kind: BOSSES[0]!.id, boss: true, x: 400, y: 0, hp: 2000, maxHp: 2000, radius: 30, speed: 40, damage: 20, armor: 2, flash: 0, windup: 0, chargeTimer: 0 },
    );
    spawnPickup(run, 'bomb', 0, 0, PICKUP_TUNING.bombEliteHpFraction);
    stepPickups(run, 1 / 60);

    const normal = run.enemies.enemies.find(e => e.kind === 'chaser')!;
    const elite = run.enemies.enemies.find(e => e.elite === 'hunter')!;
    const boss = run.enemies.enemies.find(e => e.boss === true)!;
    expect(normal.hp).toBe(0);
    expect(elite.hp).toBe(Math.round(400 * (1 - PICKUP_TUNING.bombEliteHpFraction)));
    expect(elite.hp).toBeGreaterThan(0);
    expect(boss.hp).toBe(2000);
    const kinds = Array.from(run.events.kind.slice(0, run.events.length));
    expect(kinds).toContain(EVT_EXPLOSION);
  });

  it('sweeps ground XP orbs into effectiveLevel and raises BOSS maxHp when portal opens and fight starts', () => {
    const withoutOrbs = makePickupRun();
    const withOrbs = makePickupRun();
    spawnPickup(withOrbs, 'xp', 900, 900, 1500);

    const eff = effectiveLevel(withOrbs);
    expect(eff).toBeGreaterThan(withOrbs.level);

    withoutOrbs.clock.elapsed = BOSSES[0]!.portal.appearAt;
    withOrbs.clock.elapsed = BOSSES[0]!.portal.appearAt;
    stepRun(withoutOrbs, { x: 0, y: 0 }, 1 / 60);
    stepRun(withOrbs, { x: 0, y: 0 }, 1 / 60);

    enterPortal(withoutOrbs);
    enterPortal(withOrbs);

    expect(withOrbs.pickups.filter(p => p.kind === 'xp')).toHaveLength(0);
    expect(withOrbs.level).toBeGreaterThan(1);
    expect(withOrbs.boss.maxHp).toBeGreaterThan(withoutOrbs.boss.maxHp);

    // Direct helper check returns collected orb telemetry cleanly
    spawnPickup(withoutOrbs, 'xp', 200, 200, 300);
    const swept = collectGroundXpForBoss(withoutOrbs);
    expect(swept.orbsCollected).toBe(1);
    expect(swept.xpFace).toBe(300);
    const evts = Array.from(withoutOrbs.events.kind.slice(0, withoutOrbs.events.length));
    expect(evts).toContain(EVT_LEVEL_UP);
  });

  it('applies school essence from applyOffer and sealUnownedCard directly into stats and bonuses, mapping functional to mainSchool', () => {
    const run = makePickupRun();
    const armorBefore = run.player.armor;
    const critBefore = run.bonuses.critChance;
    const cdrBefore = run.bonuses.cooldown;
    const radiusBefore = run.bonuses.radius;
    const durationBefore = run.bonuses.durationBonus;
    const damageBefore = run.bonuses.damage;

    applyOffer(run, { kind: 'essence', school: 'guard', amount: 2 }, CARDS);
    expect(run.essence.guard).toBe(2);
    expect(run.player.armor).toBe(armorBefore + 2 * ESSENCE_TUNING.guardArmor);

    applyOffer(run, { kind: 'essence', school: 'barrage', amount: 1 }, CARDS);
    applyOffer(run, { kind: 'essence', school: 'melee', amount: 1 }, CARDS);
    applyOffer(run, { kind: 'essence', school: 'element', amount: 1 }, CARDS);
    applyOffer(run, { kind: 'essence', school: 'summon', amount: 1 }, CARDS);
    expect(run.bonuses.cooldown).toBeCloseTo(cdrBefore + ESSENCE_TUNING.barrageCooldown);
    expect(run.bonuses.radius).toBeCloseTo(radiusBefore + ESSENCE_TUNING.meleeRadius);
    expect(run.bonuses.durationBonus).toBeCloseTo(durationBefore + ESSENCE_TUNING.elementDuration);
    expect(run.bonuses.damage).toBeCloseTo(damageBefore + ESSENCE_TUNING.summonDamage);

    // Functional card sealed grants mainSchool ('precision') essence on sword-precision stance.
    const functionalCard = CARDS.find(c => c.school === 'functional')!;
    const cutRes = sealUnownedCard(run, functionalCard);
    expect(cutRes.school).toBe('precision');
    expect(run.essence.precision).toBe(CUT_TUNING.unownedEssence);
    expect(run.bonuses.critChance).toBeCloseTo(critBefore + CUT_TUNING.unownedEssence * ESSENCE_TUNING.precisionCritChance);

    // Stepping simulation preserves essence bonuses on run.bonuses
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.bonuses.critChance).toBeCloseTo(critBefore + CUT_TUNING.unownedEssence * ESSENCE_TUNING.precisionCritChance);

    // Explicit grantEssence helper handles unknown school by falling back to mainSchool
    const resolved = grantEssence(run, 'unknown', 1);
    expect(resolved).toBe(run.character.school);
  });
});

describe('U7 kill-gold time faucet (KTD8)', () => {
  it('interpolates tuning curves linearly and clamps at both ends', () => {
    const curve: (readonly [number, number])[] = [[0, 14], [240, 14], [300, 1]];
    expect(curveValue(curve, -10)).toBe(14);
    expect(curveValue(curve, 120)).toBe(14);
    expect(curveValue(curve, 270)).toBe(7.5);
    expect(curveValue(curve, 999)).toBe(1);
    expect(curveValue([], 10)).toBe(0);
    // 断言按 KTD1 新曲线改写：240 秒前不动，240–300 秒末点降为 0，300 秒后掉金由额度接管。
    expect(curveValue(LOOT.goldChanceByTime, 240)).toBe(14);
    expect(curveValue(LOOT.goldChanceByTime, 0)).toBeGreaterThan(curveValue(LOOT.goldChanceByTime, 300));
    expect(curveValue(LOOT.goldChanceByTime, 300)).toBe(0);
    expect(curveValue(LOOT.goldChanceByTime, 999)).toBe(0);
  });

  it('pays the time-faucet expectation early at an unchanged rng draw count', () => {
    // One normal kill costs exactly four rng draws (gold, heal, magnet, bomb):
    // the faucet may multiply the chance, never the draws (plan KTD8).
    const probe = makePickupRun();
    let draws = 0;
    (probe as { rng: () => number }).rng = () => { draws += 1; return 1; };
    probe.enemies.killsThisStep.push({ kind: chaser.id, x: 0, y: 0 });
    grantKillRewards(probe);
    expect(draws).toBe(4);

    // Fixed 300-kill counts before the faucet fades, with the gold draw
    // sweeping evenly so realized drops sit on the expectation N × chance × mult.
    const dropsAfter = (elapsed: number): number => {
      const run = makePickupRun();
      run.clock.elapsed = elapsed;
      let call = 0, goldDraws = 0;
      (run as { rng: () => number }).rng = () => (call++ % 4 === 0 ? (goldDraws++ + 0.5) / 300 : 1);
      for (let k = 0; k < 300; k++) run.enemies.killsThisStep.push({ kind: chaser.id, x: k, y: 0 });
      grantKillRewards(run);
      return run.pickups.filter(p => p.kind === 'gold').reduce((sum, p) => sum + p.value, 0);
    };
    const early = dropsAfter(0);
    const expectedAt = (t: number) => 300 * LOOT.goldChance * curveValue(LOOT.goldChanceByTime, t);
    expect(Math.abs(early - expectedAt(0))).toBeLessThanOrEqual(1);
  });
});

describe('U1 late gold budget (KTD1/R8)', () => {
  /** Simulates `minutes` of steady killing from t=lateGoldStart and returns the gold dropped per minute. */
  function goldPerMinute(killsPerMinute: number, minutes: number): number {
    const run = makePickupRun();
    let total = 0;
    for (let s = 1; s <= minutes * 60; s++) {
      run.clock.elapsed = LOOT.lateGoldStart + s;
      const kills = Math.floor((killsPerMinute * s) / 60) - Math.floor((killsPerMinute * (s - 1)) / 60);
      for (let k = 0; k < kills; k++) run.enemies.killsThisStep.push({ kind: chaser.id, x: k, y: 0 });
      grantKillRewards(run);
      for (const p of run.pickups) if (p.kind === 'gold') total += p.value;
      run.pickups.length = 0;
      run.enemies.killsThisStep.length = 0;
    }
    return total / minutes;
  }

  it('第 5 分钟后每分钟掉金都在 12–18（击杀快、慢两种情况）', () => {
    for (const killsPerMinute of [24, 300]) {
      const perMinute = goldPerMinute(killsPerMinute, 3);
      expect(perMinute, `${killsPerMinute} kills/min`).toBeGreaterThanOrEqual(12);
      expect(perMinute, `${killsPerMinute} kills/min`).toBeLessThanOrEqual(18);
    }
  });

  it('额度按每分钟约 15 金累积且不超过上限 3，不因杀得慢而超发', () => {
    const run = makePickupRun();
    // 一口气跳 10 分钟不杀怪：额度只攒到上限。
    run.clock.elapsed = LOOT.lateGoldStart + 600;
    grantKillRewards(run);
    expect(run.lateGoldBudget ?? 0).toBeLessThanOrEqual(LOOT.lateGoldBudgetCap);
    // 额度全满也只有 3 金可掉。
    for (let k = 0; k < 10; k++) run.enemies.killsThisStep.push({ kind: chaser.id, x: k, y: 0 });
    grantKillRewards(run);
    const dropped = run.pickups.filter(p => p.kind === 'gold').reduce((sum, p) => sum + p.value, 0);
    expect(dropped).toBe(3);
    expect(run.lateGoldBudget ?? 0).toBeCloseTo(0, 6);
  });

  it('护卫的保底金 300 秒前照旧，300 秒后从额度出（KTD1）', () => {
    const run = makePickupRun();
    const goldOnGround = (): number => run.pickups.filter(p => p.kind === 'gold').reduce((sum, p) => sum + p.value, 0);

    // 300 秒前：必掉保底金。
    run.clock.elapsed = 200;
    run.enemies.killsThisStep.push({ kind: 'warden', x: 0, y: 0 });
    grantKillRewards(run);
    expect(goldOnGround()).toBe(LOOT.goldGuaranteed);
    run.pickups.length = 0;
    run.enemies.killsThisStep.length = 0;

    // 300 秒后：从额度出，额度够一次掉一次，空了就不掉。
    run.clock.elapsed = LOOT.lateGoldStart + 10; // 额度攒 2.5
    for (let k = 0; k < 3; k++) run.enemies.killsThisStep.push({ kind: 'warden', x: k, y: 0 });
    grantKillRewards(run);
    expect(goldOnGround()).toBe(2);
  });

  it('Covers AE3. 贪婪 1 级连续捡 20 个 1 金，入账 23', () => {
    const run = makePickupRun(['p_greed']);
    for (let i = 0; i < 20; i++) spawnPickup(run, 'gold', 0, 0, 1);
    for (let i = 0; i < 10 && run.pickups.length > 0; i++) stepPickups(run, 1 / 60);
    expect(run.gold).toBe(23);
  });

  it('R13. 贪婪每一级都让实际入账增加，1 金掉落不再被四舍五入吞掉', () => {
    const incomeAt = (level: number): number => {
      const run = makePickupRun(level < 0 ? [] : ['p_greed']);
      if (level >= 0) {
        const state = run.cardStates.find(s => s.card.id === 'p_greed')!;
        state.level = level;
        refreshRunStats(run);
      }
      for (let i = 0; i < 20; i++) spawnPickup(run, 'gold', 0, 0, 1);
      for (let i = 0; i < 10 && run.pickups.length > 0; i++) stepPickups(run, 1 / 60);
      return run.gold + (run.goldFrac ?? 0);
    };
    const incomes = [-1, 0, 1, 2, 3, 4].map(incomeAt);
    expect(incomes[0]).toBeCloseTo(20, 6); // 无贪婪：20 × 1 = 20
    for (let i = 1; i < incomes.length; i++) {
      expect(incomes[i]!, `Lv${i} vs Lv${i - 1}`).toBeGreaterThan(incomes[i - 1]!);
    }
  });
});
