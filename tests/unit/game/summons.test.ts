// 召唤物运行时与远程召唤卡的战斗逻辑（U6 批次1）。
// 通过真实入口 stepRun 驱动完整五阶段管线，验证召唤、行动、超时/死亡清理与再部署。
import { describe, expect, it } from 'vitest';
import {
  BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, refreshRunStats, stepEnemiesMoveOnly, stepRun, type Run } from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';
import { fillField, launch } from '../../../src/game/combat/bullets';
import { applySummonContactDamage, cleanupSummons, spawnSummon, stepSummons } from '../../../src/game/summons';

const CARDS = allCards();
const def = ENEMIES[0]!;

function arena(held: string[], enemies: [number, number][] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, pickupTuning: PICKUP_TUNING, summonTuning: SUMMON_TUNING,
  });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  for (const [x, y] of enemies) {
    run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 100, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  }
  return run;
}

function step(run: Run, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
}

function enemyAt(run: Run, x: number, y: number, damage = 0) {
  const e = { kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 100, damage, armor: 0, flash: 0, windup: 0, chargeTimer: 0 };
  run.enemies.enemies.push(e);
  return e;
}

describe('远程召唤卡', () => {
  it('w_drone 召唤后追击并射击敌人', () => {
    const run = arena(['w_drone'], [[150, 0]]);
    const e = run.enemies.enemies[0]!;
    step(run, 1);
    expect(run.summons.some(s => s.kind === 'w_drone')).toBe(true);
    expect(e.hp).toBeLessThan(1000);
  });

  it('w_drone 寿命到期消失，冷却后再次部署', () => {
    const run = arena(['w_drone']);
    step(run, 0.1);
    const first = run.summons.find(s => s.kind === 'w_drone')!;
    expect(first).toBeDefined();
    first.timeLeft = 0.01;
    step(run, 0.1);
    expect(run.summons.some(s => s.id === first.id)).toBe(false);
    step(run, 5);
    expect(run.summons.some(s => s.kind === 'w_drone')).toBe(true);
  });

  it('w_turret 原地不动并持续射击', () => {
    const run = arena(['w_turret'], [[200, 0]]);
    step(run, 0.1);
    const s = run.summons.find(x => x.kind === 'w_turret')!;
    const x0 = s.x, y0 = s.y;
    step(run, 1);
    expect(s.x).toBe(x0);
    expect(s.y).toBe(y0);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });

  it('s_mistletoe 抽打范围内所有敌人，范围外不受影响', () => {
    const run = arena(['s_mistletoe'], [[100, 0], [150, 0], [2000, 0]]);
    step(run, 1);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
    expect(run.enemies.enemies[1]!.hp).toBeLessThan(1000);
    expect(run.enemies.enemies[2]!.hp).toBe(1000);
  });

  it('s_boar 冰霜命中减速敌人', () => {
    const run = arena(['s_boar'], [[150, 0]]);
    step(run, 1.5);
    const e = run.enemies.enemies[0]!;
    expect(e.hp).toBeLessThan(1000);
    expect(e.slowBy ?? 0).toBeGreaterThan(0);
  });

  it('s_cerberus 一次吐出 headCount 发火焰', () => {
    const run = arena(['s_cerberus'], [[200, 0]]);
    step(run, 0.1);
    const s = run.summons.find(x => x.kind === 's_cerberus')!;
    s.cooldownLeft = 0;
    run.bullets.length = 0;
    run.pendingShots.length = 0;
    stepSummons(run, 1 / 60);
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, run.pendingShots);
    expect(run.bullets.length).toBe(3);
  });
});

describe('召唤物运行时', () => {
  it('总数与同类数量受 tuning 上限约束', () => {
    const run = arena(['w_drone']);
    for (let i = 0; i < 50; i++) spawnSummon(run, { cardId: 'w_drone', source: 0, x: 0, y: 0, facing: 0 });
    expect(run.summons.length).toBeLessThanOrEqual(SUMMON_TUNING.maxTotal);
    expect(run.summons.filter(s => s.kind === 'w_drone').length).toBeLessThanOrEqual(SUMMON_TUNING.maxPerKind);
  });

  it('敌人接触召唤物按最高伤害×dt 扣血', () => {
    const run = arena(['w_turret']);
    spawnSummon(run, { cardId: 'w_turret', source: 0, x: 0, y: 0, facing: 0 });
    const s = run.summons[0]!;
    enemyAt(run, s.x, s.y, 10);
    const hp0 = s.hp;
    applySummonContactDamage(run, 1);
    expect(s.hp).toBeCloseTo(hp0 - 10);
  });

  it('寿命或血量归零的召唤物被清理', () => {
    const run = arena(['w_drone']);
    spawnSummon(run, { cardId: 'w_drone', source: 0, x: 0, y: 0, facing: 0 });
    spawnSummon(run, { cardId: 'w_drone', source: 0, x: 10, y: 0, facing: 0 });
    run.summons[0]!.timeLeft = 0;
    run.summons[1]!.hp = 0;
    cleanupSummons(run);
    expect(run.summons.length).toBe(0);
  });

  it('默认追击敌人优先追更近的召唤物而非英雄', () => {
    const run = arena(['w_drone']);
    const e = enemyAt(run, 0, 0);
    run.player.x = 1000; run.player.y = 0;
    spawnSummon(run, { cardId: 'w_drone', source: 0, x: -50, y: 0, facing: 0 });
    stepEnemiesMoveOnly(run, 1);
    expect(e.x).toBeLessThan(0);
  });
});