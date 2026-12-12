// U10 (M2): the final core's persisting judgement grid, counter-rotating double helix,
// escapeable collapse and the one-shot critical entry (preview → link → fixed barrage).
import { teachBoss } from '../../fixtures/legacy-cards';
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, EVT_PULL, stepRun, type ActiveWarning, type Run } from '../../../src/game';
import type { HazardShapeData } from '../../../src/game';
import { applyDebuff } from '../../../src/game/combat/debuffs';
import { ownMoves } from '../../../src/game/boss/moves';
import { cutMoves } from '../../../src/game/boss/cutmoves';
import { existingHazards } from '../../../src/game/boss/safety';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import type { RearrangeAction } from '../../../src/game';

const CARDS = allCards();
const STEP = 1 / 60;
const ZERO = { x: 0, y: 0 };
const TAU = Math.PI * 2;

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 83, xpCurve: XP_CURVE, cards: CARDS,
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

function startFight(run: Run, layer = 2): void {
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
  const def = BOSSES[2]!;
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

const norm = (a: number): number => ((a % TAU) + TAU) % TAU;
const lineAngle = (h: HazardShapeData): number => (h.shape === 'line' ? Math.atan2(h.y2 - h.y1, h.x2 - h.x1) : NaN);
const lineStart = (h: HazardShapeData): { x: number; y: number } => (h.shape === 'line' ? { x: h.x1, y: h.y1 } : { x: NaN, y: NaN });

describe('U10 core', () => {
  it('grid-judgement ticks inside the circles, stops after its duration and keeps the track busy', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'grid-judgement');
    const w = waitWarning(run, 'grid-judgement');
    expect(w.hazards).toHaveLength(3);
    const circle = w.hazards[0]!;
    if (circle.shape !== 'circle') throw new Error('circle');
    run.player.x = circle.cx; run.player.y = circle.cy;
    let last = run.player.hp;
    let drops = 0;
    let liveZones = 0;
    for (let i = 0; i < Math.round(3.4 / STEP); i++) {
      step(run);
      liveZones = Math.max(liveZones, run.zones.filter(z => z.fromEnemy).length);
      if (i === Math.round(1.5 / STEP)) expect(run.boss.tracks.own.activeCastId, 'zones keep the track busy').toBe(w.castId);
      if (run.player.hp < last) { drops += 1; last = run.player.hp; }
    }
    expect(liveZones).toBe(3);
    expect(drops, 'ticks during 3.2s').toBeGreaterThanOrEqual(3);
    for (let i = 0; i < Math.round(2 / STEP) && run.zones.some(z => z.fromEnemy); i++) step(run);
    expect(run.zones.filter(z => z.fromEnemy), 'zones expire').toHaveLength(0);
    step(run); // the next Produce phase frees the own track once nothing of the cast lives on
    expect(run.boss.tracks.own.activeCastId, 'zones end the own cast').toBeNull();
    const beforeQuiet = run.player.hp;
    for (let i = 0; i < Math.round(1 / STEP); i++) step(run);
    expect(run.player.hp, 'expired zones stop hitting').toBe(beforeQuiet);
  }, 60_000);

  it('double-helix counter-rotates two arm groups and leaves a reachable no-hit lane', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'double-helix');
    const w = waitWarning(run, 'double-helix');
    expect(w.hazards).toHaveLength(4);
    const a = lineAngle(w.hazards[0]!), b = lineAngle(w.hazards[1]!);
    expect(norm(b - a)).toBeCloseTo(Math.PI / 2, 6);
    const origin = lineStart(w.hazards[0]!);
    const safeAngle = a + (3 * Math.PI) / 4;
    run.player.x = origin.x + Math.cos(safeAngle) * 300;
    run.player.y = origin.y + Math.sin(safeAngle) * 300;
    const hp0 = run.player.hp;
    let maxShots = 0;
    for (let i = 0; i < Math.round(2.3 / STEP); i++) {
      step(run);
      maxShots = Math.max(maxShots, run.enemyShots.length);
    }
    expect(hp0 - run.player.hp, 'safe lane takes no damage').toBe(0);
    expect(maxShots).toBe(32);
    const expected: number[] = [];
    for (let k = 0; k < 8; k++) {
      expected.push(norm(a + k * 0.3), norm(a + k * 0.3 + Math.PI), norm(b - k * 0.3), norm(b - k * 0.3 + Math.PI));
    }
    expected.sort((x, y) => x - y);
    const actual = run.enemyShots.map(s => norm(Math.atan2(s.dy, s.dx))).sort((x, y) => x - y);
    expect(actual).toHaveLength(32);
    for (let i = 0; i < expected.length; i++) expect(actual[i]!).toBeCloseTo(expected[i]!, 3);
  }, 60_000);

  it('collapse pulls a standing hero inward but escapes when running out, even fully debuffed', () => {
    const staticRun = makeRun();
    startFight(staticRun);
    pinBoss(staticRun, -400);
    solo(staticRun, 'collapse');
    const sw = waitWarning(staticRun, 'collapse');
    const sc = sw.hazards[0]!;
    if (sc.shape !== 'circle') throw new Error('circle');
    expect(sw.pull?.strength).toBe(70);
    const pulls = Array.from(staticRun.events.kind.slice(0, staticRun.events.length)).filter(k => k === EVT_PULL).length;
    expect(pulls, 'the collapse announces exactly one pull when it starts').toBe(1);
    staticRun.player.x = sc.cx + 150; staticRun.player.y = sc.cy;
    const sHp = staticRun.player.hp;
    let prevD = 150, enteredBurst = false;
    for (let i = 0; i < Math.round(1.2 / STEP); i++) {
      step(staticRun);
      const d = Math.hypot(staticRun.player.x - sc.cx, staticRun.player.y - sc.cy);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(prevD + 1e-6);
      prevD = d;
      if (staticRun.boss.warnings.length === 0) { enteredBurst = d <= 80 + 14; break; }
    }
    expect(enteredBurst, 'pulled inside the burst').toBe(true);
    expect(sHp - staticRun.player.hp).toBeCloseTo(BOSSES[2]!.hazardDamage * DIFFICULTY.baseLayers[2]!.damage, 6);

    const runOut = makeRun();
    startFight(runOut);
    pinBoss(runOut, -400);
    solo(runOut, 'collapse');
    const rw = waitWarning(runOut, 'collapse');
    const rc = rw.hazards[0]!;
    if (rc.shape !== 'circle') throw new Error('circle');
    runOut.player.x = rc.cx + 130; runOut.player.y = rc.cy;
    const rHp = runOut.player.hp;
    let lastD = 130;
    for (let i = 0; i < Math.round(1.2 / STEP); i++) {
      step(runOut, { x: 1, y: 0 });
      const d = Math.hypot(runOut.player.x - rc.cx, runOut.player.y - rc.cy);
      expect(d).toBeGreaterThanOrEqual(lastD - 1e-6);
      lastD = d;
      if (runOut.boss.warnings.length === 0) break;
    }
    expect(lastD, 'outside the burst radius').toBeGreaterThan(80 + 14);
    expect(rHp - runOut.player.hp, 'running out is safe').toBe(0);

    const debuffed = makeRun();
    startFight(debuffed);
    pinBoss(debuffed, -400);
    solo(debuffed, 'collapse');
    const dw = waitWarning(debuffed, 'collapse');
    const dc = dw.hazards[0]!;
    if (dc.shape !== 'circle') throw new Error('circle');
    applyDebuff(debuffed, 'slow', 0.35, 5);
    applyDebuff(debuffed, 'pull', 45, 5, dc.cx, dc.cy, dc.radius);
    debuffed.player.x = dc.cx + 130; debuffed.player.y = dc.cy;
    const dHp = debuffed.player.hp;
    let dPrev = 130, dLast = 130;
    for (let i = 0; i < Math.round(1.2 / STEP); i++) {
      step(debuffed, { x: 1, y: 0 });
      const d = Math.hypot(debuffed.player.x - dc.cx, debuffed.player.y - dc.cy);
      expect(d).toBeGreaterThanOrEqual(dPrev - 1e-6);
      dPrev = d; dLast = d;
      if (debuffed.boss.warnings.length === 0) break;
    }
    expect(dLast, 'debuffed hero still increases distance').toBeGreaterThan(130);
    expect(dLast).toBeGreaterThan(80 + 14);
    expect(dHp - debuffed.player.hp, 'debuffed escape is safe').toBe(0);
  }, 60_000);

  it('entry runs preview → link → fixed barrage with no tracking, and lands once', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    run.boss.tracks.own.moves = [];
    run.boss.tracks.own.next = 0;
    run.boss.tracks.own.wait = 0;
    const w = waitWarning(run, 'entry');
    expect(w.hazards).toHaveLength(3);
    for (let i = 0; i < Math.round(1.2 / STEP); i++) { step(run); if (run.boss.warnings.length === 0) break; }
    const action = run.boss.actives.find(a => a.kind === 'rearrange') as RearrangeAction | undefined;
    expect(action?.stage, 'preview is followed by the link stage').toBe('link');
    expect(action!.centers).toHaveLength(3);
    for (let i = 0; i < action!.centers.length; i++) {
      const from = action!.centers[i]!, to = action!.rotated[i]!;
      const arc = Math.atan2(to.y - action!.origin.y, to.x - action!.origin.x) - Math.atan2(from.y - action!.origin.y, from.x - action!.origin.x);
      expect(norm(arc)).toBeCloseTo(1.047, 3);
    }
    for (let i = 0; i < Math.round(1.3 / STEP); i++) step(run);
    const volley = run.boss.actives.find(a => a.kind === 'rearrange') as RearrangeAction | undefined;
    expect(volley?.stage, 'link is followed by the barrage warning').toBe('volley');
    expect(volley!.volleyAngles).toHaveLength(14);
    const gapSpan = TAU - (volley!.volleyAngles[13]! - volley!.volleyAngles[0]!);
    expect(gapSpan).toBeCloseTo(0.7, 3);
    const gapMid = norm(volley!.volleyAngles[13]! + 0.35);
    const ox = volley!.origin.x, oy = volley!.origin.y;
    run.player.x = ox + Math.cos(gapMid) * 300;
    run.player.y = oy + Math.sin(gapMid) * 300;
    const anglesBefore = volley!.volleyAngles.slice();
    // Moving the hero during the barrage warning must not re-aim it.
    const hp0 = run.player.hp;
    for (let i = 0; i < Math.round(1.05 / STEP); i++) {
      step(run, { x: 0, y: 1 });
      run.player.x = ox + Math.cos(gapMid) * 300;
      run.player.y = oy + Math.sin(gapMid) * 300;
    }
    const shots = run.enemyShots.filter(s => s.castId === volley!.castId);
    expect(shots).toHaveLength(14);
    const fired = shots.map(s => norm(Math.atan2(s.dy, s.dx))).sort((x, y) => x - y);
    const expected = anglesBefore.map(norm).sort((x, y) => x - y);
    for (let i = 0; i < expected.length; i++) expect(fired[i]!).toBeCloseTo(expected[i]!, 6);
    for (let i = 0; i < Math.round(3 / STEP); i++) step(run);
    expect(hp0 - run.player.hp, 'fixed gap stays safe').toBe(0);
  }, 60_000);

  it('plays the entry exactly once, then resumes the critical three-move loop', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    run.boss.tracks.own.wait = 0;
    const entries = new Set<string>();
    const loops = new Set<string>();
    for (let i = 0; i < Math.round(32 / STEP); i++) {
      step(run);
      for (const w of run.boss.warnings) {
        if (w.track !== 'own') continue;
        if (w.move.id === 'entry') entries.add(w.castId);
        else loops.add(w.move.id);
      }
    }
    expect(entries.size, 'entry casts').toBe(1);
    expect(loops.size, 'loop resumes').toBeGreaterThan(0);
    expect(run.boss.tracks.own.entry).toHaveLength(0);
  }, 120_000);

  it('killing the core settles victory with no hostile leftovers', () => {
    const run = makeRun();
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.hp = run.boss.maxHp * 0.49;
    run.boss.tracks.own.wait = 999;
    step(run);
    run.boss.tracks.own.moves = [];
    run.boss.tracks.own.next = 0;
    run.boss.tracks.own.wait = 0;
    waitWarning(run, 'entry');
    for (let i = 0; i < Math.round(4.5 / STEP); i++) step(run);
    expect(run.enemyShots.length, 'barrage is live before the kill').toBeGreaterThan(0);
    boss.hp = 0;
    step(run);
    expect(run.phase).toBe('settlement');
    expect(run.result).toBe('victory');
    expect(run.boss.actives).toHaveLength(0);
    expect(run.boss.warnings).toHaveLength(0);
    expect(run.boss.dashes ?? []).toHaveLength(0);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.zones.filter(z => z.fromEnemy)).toHaveLength(0);
    expect(run.summons).toHaveLength(0);
  }, 60_000);

  it('double-helix emits eight volleys across its full 1.2s duration', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'double-helix');
    const w = waitWarning(run, 'double-helix');
    const emitAt: number[] = [];
    for (let i = 0; i < Math.round(2.5 / STEP) && emitAt.length < 8; i++) {
      step(run);
      if (run.pendingEnemyShots.some(req => req.castId === w.castId)) emitAt.push(run.clock.elapsed);
    }
    expect(emitAt, 'eight helix volleys').toHaveLength(8);
    expect(emitAt[7]! - emitAt[0]!, 'volleys span the whole 1.2s, not half of it').toBeGreaterThan(0.95);
    expect(emitAt[7]! - emitAt[0]!).toBeLessThan(1.15);
    step(run); // the last volley leaves the request queue on the next Spawn phase
    expect(run.enemyShots.filter(s => s.castId === w.castId)).toHaveLength(32);
  }, 60_000);

  it('double-helix and entry fire from the frozen warning origin while the boss chases', () => {
    const helix = makeRun();
    startFight(helix);
    const hb = bossEnemy(helix)!;
    helix.enemies.enemies = helix.enemies.enemies.filter(e => e.boss);
    hb.x = helix.player.x - 400; hb.y = helix.player.y; hb.damage = 0;
    expect(hb.speed, 'the boss keeps its real chase speed').toBeGreaterThan(0);
    solo(helix, 'double-helix');
    const hw = waitWarning(helix, 'double-helix');
    const ho = { x: hw.originX!, y: hw.originY! };
    let helixReq: { x: number; y: number } | null = null;
    for (let i = 0; i < Math.round(1.2 / STEP); i++) {
      step(helix);
      const req = helix.pendingEnemyShots.find(r => r.castId === hw.castId);
      if (req) { helixReq = { x: req.x, y: req.y }; break; }
    }
    expect(helixReq, 'helix shots spawn').not.toBeNull();
    expect(helixReq!.x).toBeCloseTo(ho.x, 6);
    expect(helixReq!.y).toBeCloseTo(ho.y, 6);
    expect(Math.hypot(hb.x - ho.x, hb.y - ho.y), 'boss moved after freezing its origin').toBeGreaterThan(10);

    const entry = makeRun();
    startFight(entry);
    const eb = bossEnemy(entry)!;
    entry.enemies.enemies = entry.enemies.enemies.filter(e => e.boss);
    eb.x = entry.player.x - 400; eb.y = entry.player.y; eb.damage = 0;
    eb.hp = entry.boss.maxHp * 0.45;
    entry.boss.tracks.own.wait = 999;
    step(entry);
    expect(entry.boss.critical).toBe(true);
    entry.boss.tracks.own.wait = 0;
    entry.boss.gapLeft = 0;
    const ew = waitWarning(entry, 'entry');
    const eo = { x: ew.originX!, y: ew.originY! };
    let volleyReq: { x: number; y: number } | null = null;
    let spinOrigin: { x: number; y: number } | null = null;
    for (let i = 0; i < Math.round(5 / STEP) && !volleyReq; i++) {
      step(entry);
      const act = entry.boss.actives.find(a => a.kind === 'rearrange') as RearrangeAction | undefined;
      if (act) spinOrigin = { x: act.origin.x, y: act.origin.y };
      const req = entry.pendingEnemyShots.find(r => r.castId === ew.castId);
      if (req) volleyReq = { x: req.x, y: req.y };
    }
    expect(spinOrigin, 'entry spins around the frozen origin').not.toBeNull();
    expect(spinOrigin!.x).toBeCloseTo(eo.x, 6);
    expect(spinOrigin!.y).toBeCloseTo(eo.y, 6);
    expect(volleyReq, 'entry barrage spawns').not.toBeNull();
    expect(volleyReq!.x).toBeCloseTo(eo.x, 6);
    expect(volleyReq!.y).toBeCloseTo(eo.y, 6);
    expect(Math.hypot(eb.x - eo.x, eb.y - eo.y), 'boss moved during the entry').toBeGreaterThan(10);
  }, 60_000);

  it('boss-only volleys ignore the sealed-cut 40 shot budget', () => {
    const run = makeRun();
    const sixCuts = ['w_volley', 'w_nway', 'w_bounce', 'w_burst', 'w_darkorb', 'w_poisonfire'];
    run.cards.sealed.push(...sixCuts);
    teachBoss(run, sixCuts);
    startFight(run);
    pinBoss(run, -400);
    run.boss.tracks.cut.moves = [];
    run.boss.tracks.cut.entry = [];
    run.boss.tracks.cut.activeCastId = null;
    const seedCutShots = (): void => {
      run.enemyShots.length = 0;
      for (let i = 0; i < 32; i++) {
        run.enemyShots.push({
          x: 1e6 + i, y: 1e6, dx: 1, dy: 0, speed: 0, left: 1e9,
          radius: 4, damage: 0, castId: `cut:seed:${i}`, casterId: 999, fromCut: true,
        });
      }
    };

    seedCutShots();
    solo(run, 'double-helix');
    const hw = waitWarning(run, 'double-helix');
    let helixShots = 0;
    for (let i = 0; i < Math.round(2 / STEP) && helixShots < 32; i++) {
      step(run);
      helixShots = run.enemyShots.filter(s => s.castId === hw.castId).length;
    }
    expect(helixShots, 'all 32 helix shots live beside 32 cut shots').toBe(32);
    expect(run.enemyShots.filter(s => s.fromCut === true), 'cut shots untouched').toHaveLength(32);

    seedCutShots();
    run.boss.actives.length = 0;
    run.boss.warnings.length = 0;
    const boss = bossEnemy(run)!;
    boss.hp = run.boss.maxHp * 0.45;
    run.boss.tracks.own.wait = 999;
    step(run);
    expect(run.boss.critical).toBe(true);
    run.boss.tracks.own.moves = [];
    run.boss.tracks.own.wait = 0;
    run.boss.tracks.own.activeCastId = null;
    run.boss.gapLeft = 0;
    const ew = waitWarning(run, 'entry');
    let entryShots = 0;
    for (let i = 0; i < Math.round(5 / STEP) && entryShots < 14; i++) {
      step(run);
      entryShots = run.enemyShots.filter(s => s.castId === ew.castId).length;
    }
    expect(entryShots, 'all 14 final-barrage shots live beside 32 cut shots').toBe(14);
    expect(run.enemyShots.filter(s => s.fromCut === true), 'six-cut board keeps its shots').toHaveLength(32);

    // Let the real six-cut track fire, then run a helix beside it.
    run.enemyShots.length = 0;
    run.boss.actives.length = 0;
    run.boss.warnings.length = 0;
    const cutTrack = run.boss.tracks.cut;
    cutTrack.moves = cutMoves(sixCuts, CARDS, CUT_MOVES);
    cutTrack.entry = [];
    cutTrack.next = 0;
    cutTrack.wait = 0;
    cutTrack.activeCastId = null;
    run.boss.tracks.own.moves = [];
    run.boss.tracks.own.entry = [];
    run.boss.tracks.own.wait = 999;
    run.boss.tracks.own.activeCastId = null;
    run.boss.gapLeft = 0;
    let cutShots = 0;
    for (let i = 0; i < Math.round(8 / STEP) && cutShots === 0; i++) {
      step(run);
      cutShots = run.enemyShots.filter(s => s.fromCut === true).length;
    }
    expect(cutShots, 'six-cut track really fires').toBeGreaterThan(0);
    solo(run, 'double-helix');
    const hw2 = waitWarning(run, 'double-helix');
    let realHelixShots = 0, coexist = false;
    for (let i = 0; i < Math.round(2 / STEP) && realHelixShots < 32; i++) {
      step(run);
      realHelixShots = run.enemyShots.filter(s => s.castId === hw2.castId).length;
      if (realHelixShots > 0 && run.enemyShots.some(s => s.fromCut === true)) coexist = true;
    }
    expect(realHelixShots, 'helix still gets its 32 shots').toBe(32);
    expect(coexist, 'boss-only and cut shots live side by side').toBe(true);
  }, 60_000);

  it('purges a live action when the boss dies before the next floor', () => {
    const run = makeRun();
    startFight(run, 1);
    pinBoss(run, -400);
    run.boss.tracks.own.moves = ownMoves([BOSSES[1]!.moves.find(m => m.id === 'prism-cross')!]);
    run.boss.tracks.own.entry = [];
    run.boss.tracks.own.next = 0;
    run.boss.tracks.own.wait = 0;
    run.boss.gapLeft = 0;
    waitWarning(run, 'prism-cross');
    for (let i = 0; i < Math.round(1 / STEP); i++) {
      step(run);
      if (run.boss.actives.some(a => a.kind === 'sequence')) break;
    }
    const caster = run.boss.casterId;
    expect(run.boss.actives.length, 'leg sequence is still live').toBeGreaterThan(0);
    const boss = bossEnemy(run)!;
    boss.hp = 0;
    step(run);
    step(run);
    expect(run.layerIndex).toBe(2);
    expect(run.boss.actives.filter(a => a.casterId === caster), 'no action survives the floor').toHaveLength(0);
    expect(run.boss.warnings.filter(w => w.casterId === caster)).toHaveLength(0);
    expect(run.enemyShots.filter(s => s.casterId === caster)).toHaveLength(0);
  }, 60_000);

  it('counts a sequence warning’s pending later group in existingHazards', () => {
    const run = makeRun();
    const pending: HazardShapeData[] = [{ shape: 'circle', cx: 5555, cy: 0, radius: 60 }];
    run.boss.warnings.push({
      move: { id: 'judgement-grid', warning: 1 }, hazards: [], t: 0.1,
      track: 'own', castId: 'own:pending-test', casterId: 1, lethal: true, pending,
    } as unknown as ActiveWarning);
    expect(existingHazards(run)).toContainEqual(pending[0]);
  });

  it('purges a live helix when the final core dies', () => {
    const run = makeRun();
    startFight(run);
    pinBoss(run, -400);
    solo(run, 'double-helix');
    const w = waitWarning(run, 'double-helix');
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      step(run);
      if (run.enemyShots.some(s => s.castId === w.castId)) break;
    }
    const boss = bossEnemy(run)!;
    boss.hp = 0;
    step(run);
    expect(run.phase).toBe('settlement');
    expect(run.result).toBe('victory');
    expect(run.boss.actives).toHaveLength(0);
    expect(run.boss.warnings).toHaveLength(0);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.pendingEnemyShots).toHaveLength(0);
  }, 60_000);
});
