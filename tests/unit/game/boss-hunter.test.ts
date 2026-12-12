// U8 (M2): the hunter's two-move loop, the sweeping sword ring and the 50% twin/critical
// upgrades. Every assertion reads real HP after a full stepRun; no timers are hand-fed.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type ActiveWarning, type Run, type SequenceAction } from '../../../src/game';
import { fillField, launch } from '../../../src/game/combat/bullets';
import { actionWarnings } from '../../../src/render/warnings';
import type { HazardShapeData } from '../../../src/game';
import type { Shot } from '../../../src/game/cards';
import { ownMoves } from '../../../src/game/boss/moves';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';

const CARDS = allCards();
const STEP = 1 / 60;
const ZERO = { x: 0, y: 0 };

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 31, xpCurve: XP_CURVE, cards: CARDS,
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

function startFight(run: Run, layer = 0): void {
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

/** Replaces the own loop with one move so each mechanic is observed alone. */
function solo(run: Run, move: { id: string }, critical = false): void {
  const def = BOSSES[0]!;
  const found = (critical ? def.critical.moves : def.moves).find(m => m.id === move.id)!;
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

function drop(run: Run, before: number): number {
  return before - run.player.hp;
}

const lineAngle = (h: HazardShapeData): number => (h.shape === 'line' ? Math.atan2(h.y2 - h.y1, h.x2 - h.x1) : NaN);
const lineMid = (h: HazardShapeData): { x: number; y: number } => (h.shape === 'line' ? { x: (h.x1 + h.x2) / 2, y: (h.y1 + h.y2) / 2 } : { x: NaN, y: NaN });

function hitBoss(run: Run, damage: number): void {
  const boss = bossEnemy(run)!;
  fillField(run.field, run.enemies, run.player.x, run.player.y);
  const shot: Shot = {
    x: boss.x - 10, y: boss.y, dx: 1, dy: 0, speed: 0, range: 12, damage, pierce: 0,
    homing: false, source: 0, push: 0,
  };
  launch(run, run.field, [shot]);
}

/** Keeps the hero out of the nearest warned shape: 16 directions, pick the best clearance. */
function dodge(run: Run): { x: number; y: number } {
  const px = run.player.x, py = run.player.y;
  const reach = 160;
  let best = { x: 0, y: 0 }, bestScore = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tx = px + Math.cos(a) * reach, ty = py + Math.sin(a) * reach;
    let score = 0;
    for (const w of run.boss.warnings) {
      for (const h of w.hazards) {
        if (h.shape === 'line') {
          const d = pointLineDistance(tx, ty, h.x1, h.y1, h.x2, h.y2) - h.halfWidth - 14;
          score += Math.min(200, d);
        } else if (h.shape === 'circle') {
          score += Math.min(200, Math.hypot(tx - h.cx, ty - h.cy) - h.radius - 14);
        } else if (h.shape === 'swordRing') {
          const d = Math.hypot(tx - h.cx, ty - h.cy);
          score += Math.min(200, Math.max(h.innerRadius - 14 - d, d - h.outerRadius - 14));
        } else if (h.shape === 'cone') {
          const dd = Math.hypot(tx - h.cx, ty - h.cy);
          score += Math.min(200, dd - h.radius);
        }
      }
    }
    for (const band of run.boss.actives) {
      if (band.kind !== 'expandingRing') continue;
      const d = Math.hypot(tx - band.cx, ty - band.cy);
      const p = Math.min(1, band.elapsed / Math.max(band.expand, 1e-9));
      const mid = band.inner + (band.outer - band.inner) * p;
      score += Math.min(200, Math.max(mid - band.band / 2 - 14 - d, d - mid - band.band / 2 - 14));
    }
    if (score > bestScore) { bestScore = score; best = { x: Math.cos(a), y: Math.sin(a) }; }
  }
  return best;
}

function pointLineDistance(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  if (len2 <= 1e-9) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

describe('U8 hunter', () => {
  it('has no sword-rain and alternates cross-lines with sword-ring', () => {
    expect(JSON.stringify(BOSSES[0])).not.toContain('sword-rain');
    expect(BOSSES[0]!.moves.map(m => m.id)).toEqual(['triple-charge', 'cross-lines', 'sword-ring']);

    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    const ids: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < Math.round(30 / STEP); i++) {
      step(run);
      for (const w of run.boss.warnings) {
        if (w.track !== 'own' || seen.has(w.castId)) continue;
        seen.add(w.castId);
        ids.push(w.move.id);
      }
    }
    expect(ids.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < ids.length; i++) expect(ids[i], `cast ${i}`).not.toBe(ids[i - 1]);
    expect(new Set(ids)).toEqual(new Set(['triple-charge', 'cross-lines', 'sword-ring']));
  });

  it('cross-lines hits on the line and misses in a quadrant', () => {
    const onLine = makeRun();
    startFight(onLine);
    pinBoss(onLine, -400);
    solo(onLine, { id: 'cross-lines' });
    const warning = waitWarning(onLine, 'cross-lines');
    expect(warning.hazards).toHaveLength(2);
    const hp0 = onLine.player.hp;
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      onLine.enemies.enemies = onLine.enemies.enemies.filter(e => e.boss);
      stepRun(onLine, ZERO, STEP);
      if (onLine.player.hp < hp0) break;
    }
    expect(drop(onLine, hp0)).toBe(BOSSES[0]!.hazardDamage);

    const quadrant = makeRun();
    startFight(quadrant);
    pinBoss(quadrant, -400);
    solo(quadrant, { id: 'cross-lines' });
    const w = waitWarning(quadrant, 'cross-lines');
    const mid = lineMid(w.hazards[0]!);
    const a = lineAngle(w.hazards[0]!) + Math.PI / 4;
    quadrant.player.x = mid.x + Math.cos(a) * 200;
    quadrant.player.y = mid.y + Math.sin(a) * 200;
    const hp1 = quadrant.player.hp;
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      quadrant.enemies.enemies = quadrant.enemies.enemies.filter(e => e.boss);
      stepRun(quadrant, ZERO, STEP);
      if (quadrant.boss.warnings.length === 0) break;
    }
    expect(drop(quadrant, hp1)).toBe(0);

    for (const inside of [true, false]) {
      const edge = makeRun();
      startFight(edge);
      pinBoss(edge, -400);
      solo(edge, { id: 'cross-lines' });
      const ew = waitWarning(edge, 'cross-lines');
      const line = ew.hazards[0]!;
      if (line.shape !== 'line') throw new Error('cross line');
      const mid = lineMid(line);
      const reach = line.halfWidth + (edge.combat?.heroRadius ?? 0);
      const offset = reach + (inside ? -1 : 1);
      edge.player.x = mid.x + offset;
      edge.player.y = mid.y + offset;
      const hpEdge = edge.player.hp;
      for (let i = 0; i < Math.round(1.5 / STEP); i++) {
        step(edge);
        if (edge.player.hp < hpEdge) break;
      }
      expect(drop(edge, hpEdge), inside ? 'inside the body edge' : 'beyond the body edge')
        .toBe(inside ? BOSSES[0]!.hazardDamage : 0);
    }
  });

  it('sword-ring misses a static hero in a gap and lands exactly once in the band', () => {
    const gapRun = makeRun();
    startFight(gapRun);
    pinBoss(gapRun, -400);
    solo(gapRun, { id: 'sword-ring' });
    const gapWarning = waitWarning(gapRun, 'sword-ring');
    const ring = gapWarning.hazards[0]!;
    if (ring.shape !== 'swordRing') throw new Error('ring');
    const gapAngle = ring.gapOffset;
    gapRun.player.x = ring.cx + Math.cos(gapAngle) * 200;
    gapRun.player.y = ring.cy + Math.sin(gapAngle) * 200;
    const gapHp = gapRun.player.hp;
    for (let i = 0; i < Math.round(2.5 / STEP); i++) {
      gapRun.enemies.enemies = gapRun.enemies.enemies.filter(e => e.boss);
      stepRun(gapRun, ZERO, STEP);
      if (gapRun.boss.actives.length === 0 && i > Math.round(2.2 / STEP)) break;
    }
    expect(drop(gapRun, gapHp)).toBe(0);

    const bandRun = makeRun();
    startFight(bandRun);
    pinBoss(bandRun, -400);
    solo(bandRun, { id: 'sword-ring' });
    const bandWarning = waitWarning(bandRun, 'sword-ring');
    const bandRing = bandWarning.hazards[0]!;
    if (bandRing.shape !== 'swordRing') throw new Error('ring');
    const lethalAngle = bandRing.gapOffset + bandRing.gapWidth / 2 + ((Math.PI * 2) / bandRing.gaps - bandRing.gapWidth) / 2;
    bandRun.player.x = bandRing.cx + Math.cos(lethalAngle) * 200;
    bandRun.player.y = bandRing.cy + Math.sin(lethalAngle) * 200;
    const bandHp = bandRun.player.hp;
    for (let i = 0; i < Math.round(2.5 / STEP); i++) {
      bandRun.enemies.enemies = bandRun.enemies.enemies.filter(e => e.boss);
      stepRun(bandRun, ZERO, STEP);
      if (bandRun.player.hp < bandHp) break;
    }
    expect(drop(bandRun, bandHp)).toBe(BOSSES[0]!.hazardDamage);
    for (let i = 0; i < Math.round(1 / STEP); i++) { bandRun.enemies.enemies = bandRun.enemies.enemies.filter(e => e.boss); stepRun(bandRun, ZERO, STEP); }
    expect(drop(bandRun, bandHp)).toBe(BOSSES[0]!.hazardDamage);
  });

  it('critical twin re-warns the 45° second cross after the first lands', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999; // no regular cast may pollute the critical setup
    step(run);
    expect(run.boss.critical).toBe(true);
    solo(run, { id: 'cross-lines-twin' }, true);
    const w = waitWarning(run, 'cross-lines-twin');
    expect(w.hazards, 'first warning shows only the first cross').toHaveLength(2);
    expect(w.hazards).toEqual(w.groups![0]);
    const group1 = w.groups![0]!, group2 = w.groups![1]!;
    const angleGap = Math.abs((((lineAngle(group1[0]!) - lineAngle(group2[0]!)) % Math.PI) + Math.PI) % Math.PI);
    expect(Math.min(angleGap, Math.PI - angleGap), 'second cross is rotated 45°').toBeCloseTo(Math.PI / 4, 4);
    const mid = lineMid(group2[0]!);
    const a = lineAngle(group2[0]!);
    run.player.x = mid.x + Math.cos(a) * 200;
    run.player.y = mid.y + Math.sin(a) * 200;
    const hp0 = run.player.hp;
    let settledAt = -1, dropAt = -1, progressEarly = -1, progressLater = -1;
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      if (settledAt < 0 && !run.boss.warnings.some(x => x.castId === w.castId)) settledAt = run.clock.elapsed;
      const seq = run.boss.actives.find(x => x.castId === w.castId && x.kind === 'sequence') as SequenceAction | undefined;
      if (seq) {
        const shown = actionWarnings([seq]);
        if (shown.length > 0) {
          if (progressEarly < 0) progressEarly = shown[0]!.progress;
          if (settledAt > 0 && run.clock.elapsed - settledAt > 0.2 && progressLater < 0) progressLater = shown[0]!.progress;
        }
      }
      if (run.player.hp < hp0) { dropAt = run.clock.elapsed; break; }
    }
    expect(settledAt, 'first cross settles').toBeGreaterThan(0);
    expect(progressEarly, 'second cross starts at 0 progress').toBeGreaterThanOrEqual(0);
    expect(progressEarly).toBeLessThan(0.1);
    const rewarn = BOSSES[0]!.critical.moves.find(m => m.id === 'cross-lines-twin')!.params!.rewarn!;
    expect(progressLater, `second cross counts its ${rewarn}s re-warning up`).toBeGreaterThan(progressEarly);
    expect(progressLater).toBeLessThan(1);
    expect(run.player.hp).toBeLessThan(hp0);
    expect(drop(run, hp0)).toBe(BOSSES[0]!.hazardDamage);
    expect(dropAt - settledAt, 'second cross waits its re-warning').toBeGreaterThanOrEqual(rewarn - 0.1);
    expect(dropAt - settledAt).toBeLessThanOrEqual(rewarn + 0.1);
  }, 60_000);

  it('critical sword-ring shifts its gaps by gapStep every cast', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    solo(run, { id: 'sword-ring' }, true);
    const offsets: number[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < Math.round(30 / STEP) && offsets.length < 3; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      for (const w of run.boss.warnings) {
        if (w.track !== 'own' || w.move.id !== 'sword-ring' || seen.has(w.castId)) continue;
        seen.add(w.castId);
        const ring = w.hazards[0]!;
        if (ring.shape === 'swordRing') offsets.push(ring.gapOffset);
      }
    }
    expect(offsets).toHaveLength(3);
    expect(offsets[0]).toBeCloseTo(0, 6);
    expect(offsets[1]! - offsets[0]!).toBeCloseTo(0.5236, 6);
    expect(offsets[2]! - offsets[1]!).toBeCloseTo(0.5236, 6);
  }, 60_000);

  it('a zero-cut scripted walk kills the hunter and enters floor two', () => {
    const run = makeRun();
    startFight(run);
    // Drop the 1e6 harness: the character's real HP pool must survive the walk untouched.
    run.player.hp = run.player.maxHp;
    for (let i = 0; i < Math.round(30 / STEP); i++) {
      const boss = bossEnemy(run);
      if (!boss) break;
      const dir = dodge(run);
      if (i % 30 === 0) hitBoss(run, 400);
      step(run, dir);
    }
    expect(run.layerIndex).toBe(1);
    expect(run.phase).not.toBe('boss');
    expect(run.player.hp).toBe(run.player.maxHp);
  }, 120_000);
});
