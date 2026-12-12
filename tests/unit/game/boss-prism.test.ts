// U9 (M2): the rift prism's sequential refraction, rebound charge and moving prism barrage,
// including the critical upgrades. Every assertion reads real HP / positions after stepRun.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type ActiveWarning, type Run } from '../../../src/game';
import type { HazardShapeData } from '../../../src/game';
import { ownMoves } from '../../../src/game/boss/moves';
import { cutMoves } from '../../../src/game/boss/cutmoves';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';

const CARDS = allCards();
const STEP = 1 / 60;
const ZERO = { x: 0, y: 0 };

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 47, xpCurve: XP_CURVE, cards: CARDS,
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

function startFight(run: Run, layer = 1): void {
  run.layerIndex = layer;
  run.layerStart = 0;
  const def = BOSSES[layer]!;
  run.clock.elapsed = def.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
}

function pinBoss(run: Run, dx: number): EnemyInstance {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.wait = 0; run.boss.gapLeft = 0;
  return boss;
}

function solo(run: Run, id: string, critical = false): void {
  const def = BOSSES[1]!;
  const found = (critical ? def.critical.moves : def.moves).find(m => m.id === id)!;
  run.boss.tracks.own.moves = ownMoves([found]);
  run.boss.tracks.own.entry = [];
  run.boss.tracks.own.next = 0;
  run.boss.tracks.own.wait = 0;
  run.boss.gapLeft = 0;
}

function step(run: Run, move = ZERO): void {
  run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
  stepRun(run, move, STEP);
}

function waitWarning(run: Run, id: string, maxSeconds = 10): ActiveWarning {
  for (let i = 0; i < Math.round(maxSeconds / STEP); i++) {
    step(run);
    const w = run.boss.warnings.find(w => w.track === 'own' && w.move.id === id);
    if (w) return w;
  }
  throw new Error(`no ${id} warning`);
}

function waitCutWarning(run: Run, id: string, maxSeconds = 10): ActiveWarning {
  for (let i = 0; i < Math.round(maxSeconds / STEP); i++) {
    step(run);
    const w = run.boss.warnings.find(w => w.track === 'cut' && w.move.id === id);
    if (w) return w;
  }
  throw new Error(`no cut warning ${id}`);
}

const lineMid = (h: HazardShapeData): { x: number; y: number } => (h.shape === 'line' ? { x: (h.x1 + h.x2) / 2, y: (h.y1 + h.y2) / 2 } : { x: NaN, y: NaN });
const lineAngle = (h: HazardShapeData): number => (h.shape === 'line' ? Math.atan2(h.y2 - h.y1, h.x2 - h.x1) : NaN);
const lineStart = (h: HazardShapeData): { x: number; y: number } => (h.shape === 'line' ? { x: h.x1, y: h.y1 } : { x: NaN, y: NaN });
const lineEnd = (h: HazardShapeData): { x: number; y: number } => (h.shape === 'line' ? { x: h.x2, y: h.y2 } : { x: NaN, y: NaN });

describe('U9 prism', () => {
  it('judges prism-cross legs in order after the warning', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'prism-cross');
    const w = waitWarning(run, 'prism-cross');
    expect(w.hazards).toHaveLength(2);
    const mid = lineMid(w.hazards[1]!);
    run.player.x = mid.x; run.player.y = mid.y;
    const hp0 = run.player.hp;
    let goneAt = -1, dropAt = -1;
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      step(run);
      if (goneAt < 0 && !run.boss.warnings.some(x => x.castId === w.castId)) goneAt = run.clock.elapsed;
      if (run.player.hp < hp0) { dropAt = run.clock.elapsed; break; }
    }
    expect(goneAt).toBeGreaterThan(0);
    expect(hp0 - run.player.hp).toBeCloseTo(BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage);
    expect(dropAt - goneAt).toBeGreaterThanOrEqual(0.2);
    expect(dropAt - goneAt).toBeLessThanOrEqual(0.4);
  }, 60_000);

  it('critical prism-cross shows all three legs in the first warning and judges the third last', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    solo(run, 'prism-cross', true);
    const w = waitWarning(run, 'prism-cross');
    expect(w.hazards).toHaveLength(3);
    const mid = lineMid(w.hazards[2]!);
    run.player.x = mid.x; run.player.y = mid.y;
    const hp0 = run.player.hp;
    let goneAt = -1, dropAt = -1;
    for (let i = 0; i < Math.round(2.5 / STEP); i++) {
      step(run);
      if (goneAt < 0 && !run.boss.warnings.some(x => x.castId === w.castId)) goneAt = run.clock.elapsed;
      if (run.player.hp < hp0) { dropAt = run.clock.elapsed; break; }
    }
    expect(goneAt).toBeGreaterThan(0);
    expect(hp0 - run.player.hp).toBeCloseTo(BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage);
    expect(dropAt - goneAt).toBeGreaterThanOrEqual(0.45);
    expect(dropAt - goneAt).toBeLessThanOrEqual(0.65);
  }, 60_000);

  it('rebound-charge hits once outbound, pauses, then returns without charge damage', () => {
    for (const critical of [false, true]) {
      const run = makeRun();
      startFight(run);
      const boss = pinBoss(run, -400);
      if (critical) {
        boss.hp = run.boss.maxHp * 0.49;
        run.boss.tracks.own.wait = 999;
        step(run);
        expect(run.boss.critical).toBe(true);
        solo(run, 'rebound-charge', true);
      } else {
        solo(run, 'rebound-charge');
      }
      const w = waitWarning(run, 'rebound-charge');
      const line = w.hazards[0]!;
      if (line.shape !== 'line') throw new Error('charge line');
      const start = lineStart(line), end = lineEnd(line);
      const stop = critical ? 0.9 : 0.6;
      const returnSpeed = critical ? 160 : 220;
      const dirX = (end.x - start.x) / 520, dirY = (end.y - start.y) / 520;
      run.player.x = start.x + dirX * 260;
      run.player.y = start.y + dirY * 260;
      const hp0 = run.player.hp;
      // Wait for the warning to end, then follow the whole dash.
      for (let i = 0; i < Math.round(1 / STEP); i++) { step(run); if (run.boss.warnings.length === 0) break; }
      let reachedAt = -1, leftAt = -1, returnedAt = -1, pauseSteps = 0;
      let phase: 'waiting' | 'pause' | 'return' = 'waiting';
      for (let i = 0; i < Math.round(9 / STEP); i++) {
        const dEnd = Math.hypot(boss.x - end.x, boss.y - end.y);
        if (phase === 'waiting' && dEnd < 1) { phase = 'pause'; reachedAt = run.clock.elapsed; pauseSteps = 0; }
        else if (phase === 'pause') {
          if (dEnd < 1) pauseSteps += 1;
          else { phase = 'return'; leftAt = run.clock.elapsed; }
        } else if (phase === 'return' && returnedAt < 0 && Math.hypot(boss.x - start.x, boss.y - start.y) < 1) {
          returnedAt = run.clock.elapsed;
        }
        step(run);
        if (returnedAt > 0) break;
      }
      expect(reachedAt, `critical=${critical} endpoint`).toBeGreaterThan(0);
      expect(pauseSteps * STEP, `critical=${critical} pause`).toBeGreaterThanOrEqual(stop - 0.12);
      expect(pauseSteps * STEP, `critical=${critical} pause`).toBeLessThanOrEqual(stop + 0.12);
      expect(returnedAt, `critical=${critical} returned`).toBeGreaterThan(0);
      expect(returnedAt - leftAt, `critical=${critical} return time`).toBeGreaterThanOrEqual(520 / returnSpeed - 0.1);
      expect(returnedAt - leftAt, `critical=${critical} return time`).toBeLessThanOrEqual(520 / returnSpeed + 0.2);
      expect(hp0 - run.player.hp, `critical=${critical} one outbound hit only`).toBeCloseTo(BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage);
    }
  }, 120_000);

  it('rebound-charge works at negative world coordinates without clamping', () => {
    const run = makeRun();
    startFight(run);
    run.player.x = -3000; run.player.y = 2500;
    const boss = pinBoss(run, -400);
    solo(run, 'rebound-charge');
    const w = waitWarning(run, 'rebound-charge');
    const line = w.hazards[0]!;
    if (line.shape !== 'line') throw new Error('charge line');
    const start = lineStart(line);
    expect(start.x).toBeCloseTo(-3400, 3);
    expect(start.y).toBeCloseTo(2500, 3);
    run.player.x = start.x + 260; run.player.y = start.y;
    const hp0 = run.player.hp;
    for (let i = 0; i < Math.round(1 / STEP); i++) { step(run); if (run.boss.warnings.length === 0) break; }
    for (let i = 0; i < Math.round(6 / STEP); i++) step(run);
    expect(boss.x).toBeCloseTo(start.x, 0);
    expect(boss.y).toBeCloseTo(start.y, 0);
    expect(hp0 - run.player.hp).toBeCloseTo(BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage);
  }, 60_000);

  it('prism-barrage fires a fan whose gap is a static safe lane', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'prism-barrage');
    const w = waitWarning(run, 'prism-barrage');
    expect(w.hazards).toHaveLength(5);
    const a = lineAngle(w.hazards[1]!), b = lineAngle(w.hazards[2]!);
    const gapAngle = (a + b) / 2, origin = lineStart(w.hazards[1]!);
    run.player.x = origin.x + Math.cos(gapAngle) * 400;
    run.player.y = origin.y + Math.sin(gapAngle) * 400;
    const hp0 = run.player.hp;
    for (let i = 0; i < Math.round(1 / STEP); i++) { step(run); if (run.boss.warnings.length === 0) break; }
    step(run);
    const shots = run.enemyShots.filter(s => s.castId === w.castId).length;
    expect(shots, 'five live prism shots').toBe(5);
    for (let i = 0; i < Math.round(3.5 / STEP); i++) step(run);
    expect(hp0 - run.player.hp, 'gap is safe').toBe(0);

    const hitRun = makeRun();
    startFight(hitRun);
    pinBoss(hitRun, -400);
    solo(hitRun, 'prism-barrage');
    const hw = waitWarning(hitRun, 'prism-barrage');
    const origin2 = lineStart(hw.hazards[2]!), angle2 = lineAngle(hw.hazards[2]!);
    hitRun.player.x = origin2.x + Math.cos(angle2) * 400;
    hitRun.player.y = origin2.y + Math.sin(angle2) * 400;
    const hp1 = hitRun.player.hp;
    for (let i = 0; i < Math.round(3 / STEP); i++) { step(hitRun); if (hitRun.player.hp < hp1) break; }
    expect(hp1 - hitRun.player.hp).toBeCloseTo(BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage);
  }, 60_000);

  it('critical prism-barrage fires six shots', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    solo(run, 'prism-barrage', true);
    const w = waitWarning(run, 'prism-barrage');
    expect(w.hazards).toHaveLength(6);
    for (let i = 0; i < Math.round(1 / STEP); i++) { step(run); if (run.boss.warnings.length === 0) break; }
    for (let i = 0; i < 3; i++) step(run);
    expect(run.enemyShots.filter(s => s.castId === w.castId)).toHaveLength(6);
  }, 60_000);

  it('warns the whole rebound corridor and only damages inside its drawn edge', () => {
    for (const inside of [false, true]) {
      const run = makeRun();
      startFight(run);
      const boss = pinBoss(run, -400);
      solo(run, 'rebound-charge');
      const w = waitWarning(run, 'rebound-charge');
      const line = w.hazards[0]!;
      if (line.shape !== 'line') throw new Error('charge line');
      expect(line.halfWidth, 'drawn corridor includes the body edge').toBeCloseTo(boss.radius, 6);
      expect(line.halfWidth).toBeGreaterThanOrEqual(boss.radius);
      const start = lineStart(line), end = lineEnd(line);
      const len = Math.hypot(end.x - start.x, end.y - start.y);
      const ux = (end.x - start.x) / len, uy = (end.y - start.y) / len;
      const mx = start.x + ux * 260, my = start.y + uy * 260;
      const edge = line.halfWidth + (run.combat?.heroRadius ?? 0) + (inside ? -1 : 1);
      run.player.x = mx - uy * edge;
      run.player.y = my + ux * edge;
      const hp0 = run.player.hp;
      for (let i = 0; i < Math.round(7 / STEP); i++) step(run);
      expect(hp0 - run.player.hp, inside ? 'inside the edge hits' : 'outside the edge is safe')
        .toBeCloseTo(inside ? BOSSES[1]!.hazardDamage * DIFFICULTY.baseLayers[1]!.damage : 0);
    }
  }, 60_000);

  it('defers a cut dash while the rebound charge owns the caster, then casts it', () => {
    const run = makeRun();
    startFight(run);
    const boss = bossEnemy(run)!;
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
    boss.x = run.player.x - 420; boss.y = run.player.y; boss.damage = 0;
    solo(run, 'rebound-charge');
    const w = waitWarning(run, 'rebound-charge');
    const origin = { x: w.originX!, y: w.originY! };
    for (let i = 0; i < Math.round(1 / STEP); i++) { step(run); if (run.boss.dashes.length > 0) break; }
    const ownDash = run.boss.dashes[0]!;
    expect(ownDash.startX, 'charge starts where its warning started').toBeCloseTo(origin.x, 6);
    expect(ownDash.startY).toBeCloseTo(origin.y, 6);
    const returnTo = { x: ownDash.startX, y: ownDash.startY };

    const cut = run.boss.tracks.cut;
    cut.moves = cutMoves(['s_bull'], CARDS, CUT_MOVES);
    cut.entry = [];
    cut.next = 0;
    cut.wait = 0;
    cut.activeCastId = null;

    let maxStep = 0, cutCastWhileBusy = false;
    let prev = { x: boss.x, y: boss.y };
    for (let i = 0; i < Math.round(8 / STEP); i++) {
      step(run);
      maxStep = Math.max(maxStep, Math.hypot(boss.x - prev.x, boss.y - prev.y));
      prev = { x: boss.x, y: boss.y };
      expect(run.boss.dashes.length, 'never two concurrent dashes').toBeLessThanOrEqual(1);
      if (run.boss.dashes.length > 0) {
        cutCastWhileBusy ||= cut.activeCastId !== null || cut.next !== 0;
        cutCastWhileBusy ||= run.boss.warnings.some(x => x.track === 'cut');
      }
      if (run.boss.dashes.length === 0) {
        expect(boss.x, 'rebound charge returns home').toBeCloseTo(returnTo.x, 0);
        expect(boss.y).toBeCloseTo(returnTo.y, 0);
        break;
      }
    }
    expect(cutCastWhileBusy, 'cut dash waits, cursor untouched').toBe(false);
    expect(maxStep).toBeLessThanOrEqual(700 * STEP + 1e-6);

    const cw = waitCutWarning(run, 'cut:s_bull');
    const cutOrigin = { x: cw.originX!, y: cw.originY! };
    for (let i = 0; i < Math.round(2 / STEP); i++) { step(run); if (run.boss.dashes.length > 0) break; }
    const cutDash = run.boss.dashes[0]!;
    expect(cutDash.startX, 'deferred dash still starts at its own warning origin').toBeCloseTo(cutOrigin.x, 6);
    expect(cutDash.startY).toBeCloseTo(cutOrigin.y, 6);
  }, 120_000);

  it('lets a non-charge move start while the caster is dashing', () => {
    const run = makeRun();
    startFight(run);
    const boss = bossEnemy(run)!;
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
    boss.x = run.player.x - 420; boss.y = run.player.y; boss.damage = 0;
    const cut = run.boss.tracks.cut;
    cut.moves = cutMoves(['s_hopper'], CARDS, CUT_MOVES);
    cut.entry = [];
    cut.next = 0;
    cut.wait = 0;
    cut.activeCastId = null;
    for (let i = 0; i < Math.round(2 / STEP); i++) { step(run); if (run.boss.dashes.length > 0) break; }
    expect(run.boss.dashes.length).toBe(1);
    const own = run.boss.tracks.own;
    own.moves = ownMoves([BOSSES[1]!.moves.find(m => m.id === 'prism-cross')!]);
    own.entry = [];
    own.next = 0;
    own.wait = 0;
    own.activeCastId = null;
    const w = waitWarning(run, 'prism-cross');
    expect(w.hazards.length).toBeGreaterThan(0);
    expect(
      run.boss.dashes.length > 0 || (run.boss.dashRewarns?.length ?? 0) > 0,
      'the cut dash was still running when the non-charge warning began',
    ).toBe(true);
  }, 60_000);

  it('defers own rebound charge while a multi-segment cut dash owns the caster', () => {
    const run = makeRun();
    startFight(run);
    const boss = bossEnemy(run)!;
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
    boss.x = run.player.x - 420; boss.y = run.player.y; boss.damage = 0;
    const cut = run.boss.tracks.cut;
    cut.moves = cutMoves(['s_hopper'], CARDS, CUT_MOVES);
    cut.entry = [];
    cut.next = 0;
    cut.wait = 0;
    cut.activeCastId = null;
    const origins = new Map<string, { x: number; y: number }>();
    const seenDashes = new Set<string>();
    let maxStep = 0, prev = { x: boss.x, y: boss.y };
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      for (const w of run.boss.warnings) if (w.originX !== undefined) origins.set(w.castId, { x: w.originX, y: w.originY! });
      step(run);
      maxStep = Math.max(maxStep, Math.hypot(boss.x - prev.x, boss.y - prev.y));
      prev = { x: boss.x, y: boss.y };
      for (const d of run.boss.dashes ?? []) {
        if (seenDashes.has(d.castId)) continue;
        seenDashes.add(d.castId);
        const o = origins.get(d.castId);
        expect(o, 'dash warns before it starts').toBeDefined();
        expect(d.startX).toBeCloseTo(o!.x, 6);
        expect(d.startY).toBeCloseTo(o!.y, 6);
      }
      if (run.boss.dashes.length > 0) break;
    }
    expect(run.boss.dashes.length).toBe(1);

    const own = run.boss.tracks.own;
    own.moves = ownMoves([BOSSES[1]!.moves.find(m => m.id === 'rebound-charge')!]);
    own.entry = [];
    own.next = 0;
    own.wait = 0;
    own.activeCastId = null;
    let busyFrames = 0, ownStarted = false;
    for (let i = 0; i < Math.round(9 / STEP); i++) {
      const cutBusy = run.boss.dashes.some(d => d.castId.startsWith('cut:'))
        || (run.boss.dashRewarns ?? []).some(d => d.castId.startsWith('cut:'))
        || run.boss.warnings.some(w => w.track === 'cut' && w.lockCaster === true);
      if (cutBusy) {
        busyFrames += 1;
        expect(own.activeCastId, 'own track may not start a charge').toBeNull();
        expect(run.boss.warnings.some(w => w.track === 'own' && w.move.id === 'rebound-charge')).toBe(false);
        expect(own.next, 'own cursor stays put while deferred').toBe(0);
      }
      for (const w of run.boss.warnings) if (w.originX !== undefined) origins.set(w.castId, { x: w.originX, y: w.originY! });
      step(run);
      maxStep = Math.max(maxStep, Math.hypot(boss.x - prev.x, boss.y - prev.y));
      prev = { x: boss.x, y: boss.y };
      for (const d of run.boss.dashes ?? []) {
        if (seenDashes.has(d.castId)) continue;
        seenDashes.add(d.castId);
        const o = origins.get(d.castId);
        expect(o).toBeDefined();
        expect(d.startX).toBeCloseTo(o!.x, 6);
        expect(d.startY).toBeCloseTo(o!.y, 6);
      }
      if (!cutBusy && run.boss.warnings.some(w => w.track === 'own' && w.move.id === 'rebound-charge')) { ownStarted = true; break; }
    }
    expect(busyFrames, 'the whole two-segment dash defers the own charge').toBeGreaterThan(30);
    expect(ownStarted, 'own charge resumes after the cut dash ends').toBe(true);
    expect(maxStep).toBeLessThanOrEqual(700 * STEP + 1e-6);
  }, 120_000);
});
