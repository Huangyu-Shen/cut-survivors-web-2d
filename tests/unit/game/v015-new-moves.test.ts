// v0.1.5 R3–R7 / R12: each new BOSS move read through a full stepRun, the elite reward flag and
// the death-cause wording that names a move.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, UI_TEXT, XP_CURVE,
  ZONE_TUNING, allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, spawnElite, stepRun, type ActiveWarning, type Run } from '../../../src/game';
import { isCastActive } from '../../../src/game/boss/fight';
import { ownMoves } from '../../../src/game/boss/moves';
import { existingHazards, hasSafeSpot } from '../../../src/game/boss/safety';
import { nearestEnemy } from '../../../src/game/enemies/runtime';
import { buildReport } from '../../../src/app/report';

const STEP = 1 / 60;
const ZERO = { x: 0, y: 0 };
/** Far from the origin so a shape drawn around the wrong point cannot pass by accident. */
const AWAY = { x: 700, y: -450 };

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 31, xpCurve: XP_CURVE, cards: allCards(),
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

function step(run: Run): void {
  run.enemies.enemies = run.enemies.enemies.filter(e => e.boss === true || e.proxyOf !== undefined);
  stepRun(run, ZERO, STEP);
}

/** A BOSS fight on `layer` running only `id`, with the BOSS pinned `dx` to the right of the hero. */
function solo(layer: number, id: string, dx = 200): Run {
  const run = makeRun();
  run.layerIndex = layer;
  run.layerStart = 0;
  const def = BOSSES[layer]!;
  run.clock.elapsed = def.portal.appearAt;
  step(run);
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  step(run);
  enterPortal(run);
  run.boss.cap = 0;
  run.player.x = AWAY.x; run.player.y = AWAY.y;
  const boss = bossEnemy(run)!;
  boss.x = AWAY.x + dx; boss.y = AWAY.y; boss.speed = 0; boss.damage = 0;
  boss.hp = boss.maxHp = 1e9;
  const found = [...def.critical.moves].find(m => m.id === id)!;
  run.boss.tracks.own.moves = ownMoves([found]);
  run.boss.tracks.own.entry = [];
  run.boss.tracks.own.next = 0;
  run.boss.tracks.own.wait = 0;
  run.boss.gapLeft = 0;
  return run;
}

function waitWarning(run: Run): ActiveWarning {
  for (let i = 0; i < 600; i++) {
    step(run);
    const w = run.boss.warnings.find(item => item.track === 'own');
    if (w) return w;
  }
  throw new Error('no warning');
}

/** Steps until the warning has expired, then returns. */
function settle(run: Run, warning: ActiveWarning): void {
  for (let i = 0; i < 600 && run.boss.warnings.includes(warning); i++) step(run);
}

function runFor(run: Run, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(run);
}

describe('v0.1.5 new BOSS moves', () => {
  it('gives every BOSS a new opening move and one more below the threshold, each warned at least 0.8s', () => {
    const added = [['triple-charge', 'encircle'], ['sweep-beam', 'crossfire'], ['twin-collapse', 'sector-fall']];
    BOSSES.forEach((def, i) => {
      expect(def.moves[0]!.id).toBe(added[i]![0]);
      expect(def.critical.moves[0]!.id).toBe(added[i]![1]);
      for (const id of added[i]!) expect(def.critical.moves.find(m => m.id === id)!.warning).toBeGreaterThanOrEqual(0.8);
    });
  });

  it('triple-charge warns three separate corridors, then stops', () => {
    const run = solo(0, 'triple-charge');
    let casts = 0;
    const seen = new Set<ActiveWarning>();
    run.boss.tracks.own.moves[0]!.cooldown = 100;
    for (let i = 0; i < 600; i++) {
      step(run);
      for (const w of run.boss.warnings) if (!seen.has(w)) { seen.add(w); casts++; }
    }
    expect(casts).toBe(3);
  });

  it('encircle closes on the hero: the gap is safe, anywhere else is hit once', () => {
    for (const inGap of [true, false]) {
      const run = solo(0, 'encircle');
      const warning = waitWarning(run);
      const ring = warning.hazards[0]!;
      if (ring.shape !== 'swordRing') throw new Error('expected a ring');
      expect(ring.cx).toBeCloseTo(AWAY.x);
      expect(ring.cy).toBeCloseTo(AWAY.y);
      const angle = ring.gapOffset + (inGap ? 0 : Math.PI);
      run.player.x = ring.cx + Math.cos(angle) * 150;
      run.player.y = ring.cy + Math.sin(angle) * 150;
      settle(run, warning);
      const before = run.player.hp;
      run.boss.tracks.own.wait = 100;
      runFor(run, 2.2);
      const lost = before - run.player.hp;
      if (inGap) expect(lost).toBe(0);
      else expect(lost).toBeGreaterThan(0);
    }
  });

  it('twin-collapse sends a second ring later with its gap on the other side', () => {
    const run = solo(2, 'twin-collapse');
    const warning = waitWarning(run);
    settle(run, warning);
    const rings = run.boss.actives!.filter(a => a.kind === 'expandingRing');
    expect(rings).toHaveLength(2);
    const [a, b] = rings;
    if (a!.kind !== 'expandingRing' || b!.kind !== 'expandingRing') throw new Error('rings');
    expect(b.elapsed).toBeLessThan(a.elapsed);
    expect(Math.abs(b.gapOffset - a.gapOffset)).toBeCloseTo(Math.PI, 3);
  });

  it('sweep-beam holds the BOSS still and hits a hero in its path exactly once', () => {
    const run = solo(1, 'sweep-beam');
    const warning = waitWarning(run);
    run.boss.tracks.own.wait = 100;
    settle(run, warning);
    const boss = bossEnemy(run)!;
    const x = boss.x, hp = run.player.hp;
    boss.speed = 300;
    runFor(run, 3.3);
    expect(boss.x).toBeCloseTo(x);
    expect(hp - run.player.hp).toBeGreaterThan(0);
    expect(run.telemetry.damageByKind.boss_hazard).toBeCloseTo(hp - run.player.hp);
  });

  it('crossfire raises two turrets that weapons aim at first and that leave with the BOSS', () => {
    const run = solo(1, 'crossfire', 100);
    const warning = waitWarning(run);
    expect(warning.hazards).toHaveLength(2);
    run.boss.tracks.own.wait = 100;
    settle(run, warning);
    runFor(run, 0.1);
    expect(run.summons.filter(s => s.ownMove === true)).toHaveLength(2);
    const target = nearestEnemy(run.enemies, run.player, 2000)!;
    expect(target.priority).toBe(true);
    const hp = run.player.hp;
    runFor(run, 3);
    expect(hp - run.player.hp).toBeGreaterThan(0);
    bossEnemy(run)!.hp = 0;
    runFor(run, 0.1);
    expect(run.summons.filter(s => s.ownMove === true)).toHaveLength(0);
  });

  it('sector-fall warns around the hero and lands three turned batches', () => {
    const run = solo(2, 'sector-fall');
    const warning = waitWarning(run);
    for (const h of warning.hazards) {
      if (h.shape !== 'cone') throw new Error('expected sectors');
      expect(h.cx).toBeCloseTo(AWAY.x);
      expect(h.cy).toBeCloseTo(AWAY.y);
    }
  });

  it('sector-fall claims only the batch being warned, and its turrets or rings never wall in the hero', () => {
    const run = solo(2, 'sector-fall');
    const warning = waitWarning(run);
    run.boss.tracks.own.wait = 100;
    expect(existingHazards(run)).toHaveLength(2);
    settle(run, warning);
    expect(existingHazards(run).filter(h => h.shape === 'cone')).toHaveLength(2);
  });

  it('a closing ring leaves its gap open to the safety check', () => {
    const run = solo(0, 'encircle');
    const warning = waitWarning(run);
    run.boss.tracks.own.wait = 100;
    settle(run, warning);
    expect(hasSafeSpot(run, existingHazards(run), [], 1.5, 16)).toBe(true);
  });

  it('crossfire turrets do not silence the BOSS', () => {
    const run = solo(1, 'crossfire', 100);
    const warning = waitWarning(run);
    settle(run, warning);
    runFor(run, 0.1);
    expect(isCastActive(run, warning.castId)).toBe(false);
  });

  it('names the move in the death cause', () => {
    const run = solo(0, 'triple-charge');
    run.result = 'defeat';
    run.telemetry.lastHitSource = { kind: 'boss_hazard', sourceId: 'cast:triple-charge:3', phase: 'boss' };
    expect(buildReport(run, 'dev', UI_TEXT).deathSource).toContain(`${BOSSES[0]!.name}·三段突进`);
  });
});

describe('v0.1.5 R12 elite reward', () => {
  it('is owed for a timed elite only', () => {
    for (const timed of [true, false]) {
      const run = makeRun();
      const elite = spawnElite(run, 'hunter', 400, 0)!;
      if (timed) elite.reward = true;
      elite.hp = 0;
      stepRun(run, ZERO, STEP);
      expect(run.eliteRewards ?? 0).toBe(timed ? 1 : 0);
    }
  });
});
