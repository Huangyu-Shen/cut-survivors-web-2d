// U6: the five trigger cards open real conditional windows, pay capped gold, and add the
// cut bounty when the BOSS dies — every assertion reads HP/gold after stepRun.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, placeEnemy, stepRun, type Run } from '../../../src/game';
import { fillField, launch } from '../../../src/game/combat/bullets';
import type { Shot } from '../../../src/game/cards';
import type { TriggerWindow } from '../../../src/game/boss/windows';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = legacyCards();
const DEF = BOSSES[0]!;

function makeRun(sealed: string[] = [], noScaling = false): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 51, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: noScaling ? undefined : BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    summonTuning: SUMMON_TUNING, pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING,
    debuffTuning: DEBUFF_TUNING, triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

function startFight(run: Run): void {
  run.clock.elapsed = DEF.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  run.player.x = 800; run.player.y = 450;
}

function pinBoss(run: Run, dx: number): void {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
}

function stepOnce(run: Run, move = ZERO): void {
  // Keep this step's dead bodies so cleanupDead records the real kill.
  run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined || e.hp <= 0);
  stepRun(run, move, STEP);
}

function advance(run: Run, seconds: number, move = ZERO): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepOnce(run, move);
}

function waitWindow(run: Run, maxSeconds = 5): TriggerWindow {
  for (let i = 0; i < Math.round(maxSeconds / STEP); i++) {
    stepOnce(run);
    const window = run.boss.windows?.[0];
    if (window) return window;
  }
  throw new Error('trigger window never opened');
}

function hitBoss(run: Run, damage: number): void {
  const boss = bossEnemy(run)!;
  fillField(run.field, run.enemies, run.player.x, run.player.y);
  const shot: Shot = {
    x: boss.x - 10, y: boss.y, dx: 1, dy: 0, speed: 0, range: 14, damage, pierce: 0,
    homing: false, source: 0,
  };
  launch(run, run.field, [shot]);
}

describe('U6 w_retaliate', () => {
  function setup(): Run {
    const run = makeRun(['w_retaliate']);
    startFight(run); pinBoss(run, 100);
    return run;
  }

  it('pays a counter hit when the BOSS loses HP inside the window, once', () => {
    const run = setup();
    waitWindow(run);
    const hp = run.player.hp;
    hitBoss(run, 50);
    stepOnce(run);
    expect(hp - run.player.hp).toBe(25);
    hitBoss(run, 50);
    stepOnce(run);
    expect(hp - run.player.hp).toBe(25);
  });

  it('ignores HP lost before the window opens', () => {
    const run = setup();
    for (let i = 0; i < Math.round(5 / STEP) && (run.boss.windows?.length ?? 0) === 0; i++) {
      stepOnce(run);
      if (run.boss.warnings.length > 0) break;
    }
    hitBoss(run, 50); // during the warning, not the window
    waitWindow(run);
    const hp = run.player.hp;
    advance(run, 0.2);
    expect(run.player.hp).toBe(hp);
  });

  it('does not counter when the hero is outside the circle', () => {
    const run = setup();
    waitWindow(run);
    run.player.x += 500;
    const hp = run.player.hp;
    hitBoss(run, 50);
    stepOnce(run);
    expect(run.player.hp).toBe(hp);
  });
});

describe('U6 e_idle / e_roam', () => {
  it('e_idle hurts a standing hero once and never a moving one', () => {
    const still = makeRun(['e_idle']);
    startFight(still); pinBoss(still, 100);
    waitWindow(still);
    const hp = still.player.hp;
    advance(still, 1);
    expect(hp - still.player.hp).toBe(10);
    advance(still, 1.5);
    expect(hp - still.player.hp).toBe(10);

    const moving = makeRun(['e_idle']);
    startFight(moving); pinBoss(moving, 100);
    waitWindow(moving);
    const movingHp = moving.player.hp;
    advance(moving, 1.2, { x: 1, y: 0 });
    expect(moving.player.hp).toBe(movingHp);
  });

  it('e_roam hurts a moving hero once and never a standing one', () => {
    const moving = makeRun(['e_roam']);
    startFight(moving); pinBoss(moving, 100);
    waitWindow(moving);
    const hp = moving.player.hp;
    let dir = 1;
    for (let i = 0; i < Math.round(1.4 / STEP); i++) {
      if (i % 15 === 0) dir = -dir;
      stepOnce(moving, { x: dir, y: 0 });
    }
    expect(hp - moving.player.hp).toBe(10);

    const still = makeRun(['e_roam']);
    startFight(still); pinBoss(still, 100);
    waitWindow(still);
    const stillHp = still.player.hp;
    advance(still, 2.2);
    expect(still.player.hp).toBe(stillHp);
  });
});

describe('U6 e_gamble', () => {
  it('pays 100-300 gold for two real kills and punishes an unmet wager', () => {
    const run = makeRun(['e_gamble']);
    startFight(run); pinBoss(run, 100);
    waitWindow(run);
    const gold = run.gold;
    // Two real kills through launch + cleanupDead.
    placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, run.player.x + 20, run.player.y).hp = 1;
    placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, run.player.x + 30, run.player.y).hp = 1;
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, [
      { x: run.player.x + 10, y: run.player.y, dx: 1, dy: 0, speed: 0, range: 40, damage: 5, pierce: 0, homing: false, source: 0 },
    ]);
    stepOnce(run);
    stepOnce(run);
    const gained = run.gold - gold;
    expect(gained).toBeGreaterThanOrEqual(100);
    expect(gained).toBeLessThanOrEqual(300);

    const punished = makeRun(['e_gamble']);
    startFight(punished); pinBoss(punished, 100);
    waitWindow(punished);
    const hp = punished.player.hp;
    advance(punished, 2.2);
    expect(hp - punished.player.hp).toBe(10);
  }, 60_000);
});

describe('U6 p_chest', () => {
  it('pays 200 gold at the marker, at most three times per battle', () => {
    const run = makeRun(['p_chest']);
    startFight(run);
    // The chest lands 150px from the caster toward the hero; at 300px away it is not on top
    // of the hero, so the first payout needs real movement.
    pinBoss(run, 300);
    const seen = new Set<string>();
    let guard = 0;
    while (seen.size < 4 && guard++ < 60 * 60) {
      const move = seen.size === 0 && (run.boss.windows?.length ?? 0) === 0 ? { x: 1, y: 0 } : ZERO;
      stepOnce(run, move);
      const window = run.boss.windows?.[0];
      if (window) seen.add(window.castId);
    }
    expect(seen.size).toBe(4);
    expect(run.gold).toBe(600);
    expect(run.triggerPayouts['p_chest']).toBe(3);
  }, 120_000);
});

describe('U6 cut bounty', () => {
  it('adds the decayed trigger bounty to the BOSS death gold', () => {
    const run = makeRun(['e_idle', 'e_roam'], true);
    startFight(run);
    const boss = bossEnemy(run)!;
    boss.speed = 0; boss.damage = 0;
    // Both trigger cards: 20 + floor(20 * 0.6) = 32.
    expect(run.boss.cutBountyTotal).toBe(320);
    const gold = run.gold;
    hitBoss(run, boss.hp + 10000);
    stepOnce(run);
    expect(run.gold - gold).toBe(320);
    expect(run.boss.cutBountyTotal).toBe(0);
  });
});
