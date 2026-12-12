// 词条：贴到卡上改变打法，不改卡自己的数据；弹射、分裂、命中爆炸在战斗里按规则生效。
import { describe, expect, it } from 'vitest';
import { AFFIXES, BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards, type Affix } from '../../../src/content';
import { createRun, materializeSpawns, stepRun, type Run } from '../../../src/game';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';
import { applyAffixes, attachAffix, attachRefusal, buildCardStates, detachAffix, resolveRow, currentBonuses, type Shot } from '../../../src/game/cards';

const CARDS = allCards();
const AFFIX = (id: string): Affix => AFFIXES.find(a => a.id === id)!;
const def = ENEMIES[0]!;

function arena(at: [number, number][], hp = 1000): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING });
  run.cardStates.length = 0;
  for (const [x, y] of at) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  return run;
}

const blade = (over: Partial<Shot>): Shot => ({ x: 0, y: 0, dx: 1, dy: 0, speed: 600, range: 800, damage: 10, pierce: 1, homing: false, source: 0, ...over });

/** Fires, then runs `steps` fixed steps, landing queued spawns at the start of each (the real order). */
function fly(run: Run, shots: Shot[], steps: number): void {
  fillField(run.field, run.enemies, 0, 0);
  launch(run, run.field, shots);
  for (let i = 0; i < steps; i++) {
    materializeSpawns(run);
    stepBullets(run, run.field, BULLETS, 1 / 60);
  }
}

const lost = (run: Run) => run.enemies.enemies.map(e => 1000 - e.hp);

describe('pasting affixes', () => {
  const projectile = () => buildCardStates(['w_homing'], CARDS)[0]!;

  it('refuses an affix whose template does not fit the card', () => {
    const melee = CARDS.find(c => c.template === 'melee')!;
    expect(attachRefusal(melee, [], AFFIX('a_pierce'))).toBe('template');
  });

  it('refuses a second affix of the same category and accepts one of another category', () => {
    const state = projectile();
    expect(attachAffix(state, AFFIX('a_pierce'))).toBeNull();
    expect(attachAffix(state, AFFIX('a_bounce'))).toBe('category');
    expect(attachAffix(state, AFFIX('a_slow'))).toBeNull();
    expect(state.affixes!.map(a => a.id)).toEqual(['a_pierce', 'a_slow']);
  });

  it('refuses a pair that excludes each other, whichever is pasted first', () => {
    const first = projectile();
    attachAffix(first, AFFIX('a_boomerang'));
    expect(attachAffix(first, AFFIX('a_split'))).toBe('excluded');
    const second = projectile();
    attachAffix(second, AFFIX('a_split'));
    expect(attachAffix(second, AFFIX('a_boomerang'))).toBe('excluded');
  });

  it('never touches the card data: the rows stay identical and removing restores the row', () => {
    const state = projectile();
    const before = JSON.stringify(state.card);
    const plain = resolveRow(state, currentBonuses(arena([]), [state]));
    attachAffix(state, AFFIX('a_pierce'));
    const pasted = resolveRow(state, currentBonuses(arena([]), [state]));
    expect(pasted.pierce).toBe(plain.pierce! + AFFIX('a_pierce').row.pierce!.add!);
    expect(JSON.stringify(state.card)).toBe(before);
    expect(detachAffix(state, 'a_pierce')).toBe(true);
    expect(resolveRow(state, currentBonuses(arena([]), [state]))).toEqual(plain);
  });

  it('computes a share-of-damage patch from the row damage', () => {
    const row = applyAffixes({ damage: 50 }, [AFFIX('a_trail')]);
    expect(row.burnDamage).toBe(50 * AFFIX('a_trail').row.burnDamage!.ofDamage!);
  });
});

describe('bounce', () => {
  const bounce = { count: 3, range: 400 };

  it('goes from enemy to enemy, hitting each one only once, then ends', () => {
    const run = arena([[100, 0], [100, 150], [-100, 150]]);
    fly(run, [blade({ bounce })], 120);
    expect(lost(run)).toEqual([10, 10, 10]);
    expect(run.bullets).toHaveLength(0);
  });

  it('with one enemy in reach it hits it once and ends instead of bouncing forever', () => {
    const run = arena([[100, 0]]);
    fly(run, [blade({ bounce })], 240);
    expect(lost(run)).toEqual([10]);
    expect(run.bullets).toHaveLength(0);
  });

  it('still leaves its end burst when it finds nothing to bounce to', () => {
    // The neighbour is outside the bounce reach but inside the burst radius.
    const run = arena([[100, 0], [100, 60]]);
    fly(run, [blade({ bounce: { count: 2, range: 20 }, burst: { radius: 100, damage: 7 } })], 120);
    expect(lost(run)).toEqual([10 + 7, 7]);
    expect(run.bullets).toHaveLength(0);
  });

  it('stops after the bounces it was given', () => {
    const run = arena([[100, 0], [100, 100], [100, 200], [100, 300], [100, 400]]);
    fly(run, [blade({ bounce: { count: 1, range: 400 } })], 240);
    expect(lost(run).filter(n => n > 0)).toHaveLength(2);
  });

  it('settles the bounce after the hit loop, so two enemies in the same reach are both hit', () => {
    const run = arena([[100, 0], [100, 14]]);
    fly(run, [blade({ bounce })], 120);
    expect(lost(run)).toEqual([10, 10]);
  });
});

describe('split', () => {
  const split = { count: 2, scale: 0.5, depth: 5, spread: 1.2, range: 300 };

  it('queues the children for the next step and does not add them in the same step', () => {
    const run = arena([[100, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [blade({ split })]);
    for (let i = 0; i < 20; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.bullets).toHaveLength(0);
    expect(run.pendingSpawns?.filter(r => r.kind === 'bullet')).toHaveLength(2);
    materializeSpawns(run);
    expect(run.bullets).toHaveLength(2);
    expect(run.bullets[0]!.damage).toBe(5);
  });

  it('splits only once per blade, even when it passes through several enemies', () => {
    const run = arena([[100, 0], [140, 0], [180, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [blade({ pierce: 3, split: { ...split, depth: 1 } })]);
    for (let i = 0; i < 30; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.pendingSpawns?.filter(r => r.kind === 'bullet')).toHaveLength(2);
  });

  it('chains no deeper than the data cap, whatever the card asks for', () => {
    const run = arena([[100, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [blade({ split: { ...split, depth: 99 } })]);
    for (let i = 0; i < 20; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    materializeSpawns(run);
    const depth = run.bullets[0]!.split?.depth;
    expect(depth).toBe(BULLETS.splitDepthCap - 1);
  });

  it('adds no more blades in one step than the per-step cap and never passes the alive cap', () => {
    const run = arena([]);
    const make = () => ({ kind: 'bullet' as const, owner: 'hero' as const, bullet: { x: 0, y: 0, dx: 1, dy: 0, speed: 1, left: 1, damage: 1, pierce: 1, homing: false, source: 0, hit: new Set() } });
    run.pendingSpawns = Array.from({ length: BULLETS.maxNewPerStep + 25 }, make);
    materializeSpawns(run);
    expect(run.bullets).toHaveLength(BULLETS.maxNewPerStep);
    run.bullets.length = 0;
    for (let i = 0; i < BULLETS.maxAlive; i++) run.bullets.push(make().bullet);
    run.pendingSpawns = [make()];
    materializeSpawns(run);
    expect(run.bullets).toHaveLength(BULLETS.maxAlive);
  });
});

describe('hit burst', () => {
  it('bursts once per hit and hurts the enemies around the one hit', () => {
    const run = arena([[100, 0], [100, 40], [400, 0]]);
    fly(run, [blade({ hitBurst: { radius: 70, damage: 6 } })], 60);
    // The first enemy takes the blade plus the burst; its neighbour takes only the burst; the far one nothing.
    expect(lost(run)).toEqual([16, 6, 0]);
  });

  it('bursts again for every enemy a piercing blade hits', () => {
    const run = arena([[100, 0], [220, 0]]);
    fly(run, [blade({ pierce: 2, hitBurst: { radius: 30, damage: 6 } })], 60);
    expect(lost(run)).toEqual([16, 16]);
  });
});

describe('through the real card loop', () => {
  /** Runs a held projectile card for two seconds against two neighbouring enemies; returns what the farther one lost. */
  function neighbourLoss(withBurst: boolean): number {
    const run = arena([[160, 0], [160, 45]]);
    run.cardStates = buildCardStates(['w_homing'], CARDS);
    if (withBurst) attachAffix(run.cardStates[0]!, AFFIX('a_hitburst'));
    run.pendingSpawns = [];
    for (let i = 0; i < 120; i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
    return 1000 - run.enemies.enemies[1]!.hp;
  }

  it('a pasted hit burst reaches the shot the card really fires', () => {
    expect(neighbourLoss(true)).toBeGreaterThan(neighbourLoss(false));
  });
});
