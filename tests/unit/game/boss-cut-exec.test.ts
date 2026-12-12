// U3: the unified cut executor settles projectile / burst / zone through the real stepRun,
// owns caster purging, and the fairness guard refuses casts without a safe spot or budget.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { fillField, launch } from '../../../src/game/combat/bullets';
import { enqueueEnemyShot } from '../../../src/game/enemies/ai';
import { enqueueSpawn } from '../../../src/game/combat/spawns';
import type { Shot } from '../../../src/game/cards';
import { buildCutActions } from '../../../src/game/boss/cutmoves';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = legacyCards();
const DEF = BOSSES[0]!;

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 21, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e7;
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
  // No adds from the spawner: the fight under test is only the BOSS's cast.
  run.boss.cap = 0;
  run.player.x = 800; run.player.y = 450;
}

/** Pins the BOSS at an offset, silences its own move track, and makes the cut track ready now. */
function pinBoss(run: Run, dx: number): void {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
}

function advance(run: Run, seconds: number, move = ZERO): void {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined);
    stepRun(run, move, STEP);
  }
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

describe('U3 projectile cuts', () => {
  it('hurts a hero standing on the locked line, and a sidestep during the warning dodges it', () => {
    const hit = makeRun(['w_lightbeam']);
    startFight(hit); pinBoss(hit, -400);
    const before = hit.player.hp;
    advance(hit, 2);
    expect(before - hit.player.hp).toBe(26);

    const dodge = makeRun(['w_lightbeam']);
    startFight(dodge); pinBoss(dodge, -400);
    const hp = dodge.player.hp;
    // The line was locked when the warning began; walking perpendicular leaves it.
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      dodge.enemies.enemies = dodge.enemies.enemies.filter(e => e.boss);
      stepRun(dodge, { x: 0, y: 1 }, STEP);
    }
    expect(hit.player.hp).toBe(hit.player.maxHp - 26);
    expect(dodge.player.hp).toBe(hp);
  });

  it('fires at most shotsPerCast and never exceeds shotsOnScreen', () => {
    const run = makeRun(['w_nway']);
    startFight(run); pinBoss(run, -400);
    advance(run, 1.2);
    const fired = run.enemyShots.filter(s => s.fromCut === true).length;
    expect(fired).toBeGreaterThan(0);
    expect(fired).toBeLessThanOrEqual(CUT_MOVES.caps.shotsPerCast);

    // Queue far more cut shots than the screen allows; the Spawn phase lands only the cap.
    const other = makeRun([]);
    for (let i = 0; i < 50; i++) {
      enqueueEnemyShot(other, {
        x: 5000, y: 5000, dx: 1, dy: 0, speed: 0, range: 10, radius: 4, damage: 1,
        castId: 'cap', casterId: 9, fromCut: true,
      });
    }
    stepRun(other, ZERO, STEP);
    expect(other.enemyShots.length).toBe(CUT_MOVES.caps.shotsOnScreen);
  });
});

describe('U3 aoe cuts', () => {
  it('turns a long aoe into a ticking zone that hurts repeatedly and then expires', () => {
    const run = makeRun(['w_gas']);
    startFight(run); pinBoss(run, -400);
    advance(run, 2.5);
    expect(run.zones.some(z => z.fromEnemy && z.castId !== undefined)).toBe(true);
    const hp = run.player.hp;
    advance(run, 3);
    // Landing tick + 0.8s / 1.6s / 2.4s ticks: more than one real HP loss, then the zone is gone.
    expect(hp - run.player.hp).toBeGreaterThanOrEqual(12);
    expect(run.zones.some(z => z.fromEnemy)).toBe(false);
  });

  it('stops ticking once the hero leaves the gas circle', () => {
    const run = makeRun(['w_gas']);
    startFight(run); pinBoss(run, -400);
    advance(run, 2.5);
    expect(run.zones.length).toBeGreaterThan(0);
    run.player.x += 500; // out of the 160px circle
    const hp = run.player.hp;
    advance(run, 1.6);
    expect(run.player.hp).toBe(hp);
  });

  it('settles a short aoe as one burst, never a lingering zone', () => {
    const run = makeRun(['w_quake']);
    startFight(run); pinBoss(run, -400);
    const hp = run.player.hp;
    advance(run, 2.4);
    expect(hp - run.player.hp).toBe(24);
    expect(run.zones.some(z => z.fromEnemy)).toBe(false);
    advance(run, 2);
    expect(hp - run.player.hp).toBe(24);
  });

  it('clamps a zone cast to the max zone seconds', () => {
    const card = CARDS.find(c => c.id === 'w_gas')!;
    const long = { ...card, boss: { ...card.boss, params: { ...card.boss.params, duration: 9 } } };
    const cast = buildCutActions(['w_gas'], [long], CUT_MOVES)[0]!;
    expect(cast.action.kind).toBe('zone');
    if (cast.action.kind === 'zone') expect(cast.action.duration).toBe(CUT_MOVES.caps.maxZoneSeconds);
  });
});

describe('U3 budget and safe-spot guard', () => {
  it('delays the cut track when hostile area fills the budget while the own track keeps casting', () => {
    const run = makeRun(['w_gas']);
    startFight(run);
    // Keep the own track alive: only the cut track must be starved of budget.
    const boss = bossEnemy(run)!;
    boss.x = run.player.x - 400; boss.y = run.player.y;
    boss.speed = 0; boss.damage = 0;
    run.boss.tracks.cut.wait = 0;
    // Four damaging 220px circles already exceed the 500k px² budget on their own.
    for (let i = 0; i < 4; i++) {
      run.zones.push({
        id: 900 + i, cardId: 'wall', source: 0, x: 2000 + i * 500, y: 2000,
        radius: 220, damage: 1, tickInterval: 1, tickLeft: 1, timeLeft: 9999, fromEnemy: true,
      });
    }
    let sawRetry = false, ownWarnings = 0;
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 8; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      for (const w of run.boss.warnings) {
        if (w.track !== 'own' || seen.has(w.castId)) continue;
        seen.add(w.castId); ownWarnings += 1;
      }
      if (run.boss.tracks.cut.wait > 0 && run.boss.tracks.cut.wait <= CUT_MOVES.caps.retryDelay + STEP) sawRetry = true;
      expect(run.boss.warnings.some(w => w.track === 'cut')).toBe(false);
    }
    expect(ownWarnings).toBeGreaterThan(0);
    expect(sawRetry).toBe(true);
    expect(run.boss.warnings.some(w => w.track === 'cut')).toBe(false);
  });

  it('refuses a lethal cast with no reachable safe spot, then allows it once a gap opens', () => {
    const run = makeRun(['w_quake']);
    startFight(run); pinBoss(run, -400);
    const reach = run.player.speed * 1.2; // w_quake warning
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      run.zones.push({
        id: 700 + i, cardId: 'wall', source: 0,
        x: run.player.x + Math.cos(a) * reach, y: run.player.y + Math.sin(a) * reach,
        radius: 70, damage: 1, tickInterval: 1, tickLeft: 1, timeLeft: 9999, fromEnemy: true,
      });
    }
    advance(run, 2);
    expect(run.boss.warnings.some(w => w.track === 'cut')).toBe(false);

    // Open the +x gap: the cast is now fair, and walking into that gap leaves the burst.
    run.zones.splice(0, 1);
    for (let i = 0; i < Math.round(1 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP); // outlast the retry delay until the warning opens
      if (run.boss.warnings.some(w => w.track === 'cut')) break;
    }
    expect(run.boss.warnings.some(w => w.track === 'cut')).toBe(true);
    const hp = run.player.hp;
    for (let i = 0; i < Math.round(1.3 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, { x: 1, y: 0 }, STEP);
    }
    expect(run.player.hp).toBe(hp);
  });
});

describe('U3 caster purge and floor cleanup', () => {
  it('clears shots, zones and queued requests the moment the BOSS dies', () => {
    const run = makeRun(['w_gas']);
    startFight(run); pinBoss(run, -400);
    advance(run, 2.5);
    expect(run.zones.some(z => z.fromEnemy)).toBe(true);
    const boss = bossEnemy(run)!;
    // Legitimate in-flight and queued artifacts of the same caster.
    enqueueEnemyShot(run, {
      x: 100, y: 100, dx: 1, dy: 0, speed: 100, range: 200, radius: 5, damage: 5,
      castId: 'cast:x', casterId: run.boss.casterId,
    });
    enqueueSpawn(run, {
      kind: 'zone', owner: 'boss', cardId: 'w_gas', source: 0, x: 100, y: 100, radius: 50,
      damage: 5, tickInterval: 1, duration: 5, castId: 'cast:x', casterId: run.boss.casterId,
    });
    hitBoss(run, boss.hp + 10000);
    stepRun(run, ZERO, STEP);
    expect(run.boss.warnings).toHaveLength(0);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.pendingEnemyShots).toHaveLength(0);
    expect(run.zones).toHaveLength(0);
  });

  it('leaves nothing behind on floor advance or victory', () => {
    for (const last of [false, true]) {
      const run = makeRun([]);
      if (last) run.layerIndex = 2;
      const def = BOSSES[run.layerIndex]!;
      run.clock.elapsed = def.portal.appearAt;
      const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
      tick();
      run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
      tick();
      enterPortal(run);
      run.boss.cap = 0;
      const boss = bossEnemy(run)!;
      boss.speed = 0; boss.damage = 0;
      run.enemyShots.push({ x: 10, y: 10, dx: 1, dy: 0, speed: 100, left: 100, radius: 5, damage: 5, castId: 'c', casterId: run.boss.casterId });
      run.zones.push({
        id: 1, cardId: 'w_gas', source: 0, x: 20, y: 20, radius: 60, damage: 5,
        tickInterval: 1, tickLeft: 1, timeLeft: 5, fromEnemy: true, castId: 'c', casterId: run.boss.casterId,
      });
      run.player.hp = run.player.maxHp;
      hitBoss(run, boss.hp + 10000);
      stepRun(run, ZERO, STEP);
      expect(run.enemyShots).toHaveLength(0);
      expect(run.zones).toHaveLength(0);
      if (last) {
        expect(run.result).toBe('victory');
        const hp = run.player.hp;
        advance(run, 3);
        expect(run.player.hp).toBe(hp);
      } else {
        expect(run.layerIndex).toBe(1);
      }
    }
  });
});
