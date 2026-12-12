// Round-1 review fixes (B1-B7): unbounded-world spawns, cut-track rotation, one-shot critical
// entry, locked dash corridors, attachment gold, s_boar damage, and per-battle payout caps.
// Every assertion reads real HP/gold/pickups after a full stepRun.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { startDash } from '../../../src/game/boss/dash';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = legacyCards();

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 71, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

/** Confirms the portal of `layer` and starts its BOSS encounter. */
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
  run.player.x = 800; run.player.y = 450;
}

/** Pins the BOSS next to the hero and leaves only the cut track alive. */
function pinBoss(run: Run, dx: number, keepMoves = false): EnemyInstance {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.damage = 0;
  if (!keepMoves) run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
  return boss;
}

function advance(run: Run, seconds: number, move = ZERO, keep: (e: EnemyInstance) => boolean = e => e.boss): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    run.enemies.enemies = run.enemies.enemies.filter(keep);
    stepRun(run, move, STEP);
  }
}

function attachment(run: Run, x: number, y: number, radius = 20): EnemyInstance {
  const body: EnemyInstance = {
    kind: 's_cerberus', x, y, hp: 1e9, radius, speed: 0, damage: 1,
    armor: 0, flash: 0, windup: 0, chargeTimer: 0, proxyOf: 9001,
  };
  run.enemies.enemies.push(body);
  return body;
}

// --- B1: unbounded world -------------------------------------------------------------

describe('B1 unbounded world', () => {
  it('dashes from a negative spawn without snapping back to the old field rectangle', () => {
    const run = makeRun(['s_bull']);
    startFight(run);
    run.player.x = -3000; run.player.y = 2500;
    const boss = pinBoss(run, -400); // normal chase speed stays on (B4 also locks it)
    let sawDash = false, maxStep = 0;
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      const before = { x: boss.x, y: boss.y };
      stepRun(run, ZERO, STEP);
      if (boss.dashing) {
        sawDash = true;
        const dash = run.boss.dashes?.[0];
        const delta = Math.hypot(boss.x - before.x, boss.y - before.y);
        maxStep = Math.max(maxStep, delta);
        if (dash) expect(delta).toBeLessThanOrEqual(dash.speed * STEP + 1e-6);
        expect(boss.x).toBeLessThan(-2000);
        expect(Math.abs(boss.y - 2500)).toBeLessThan(500); // the y axis never snaps either
      }
    }
    expect(sawDash).toBe(true);
    expect(maxStep).toBeGreaterThan(0);
    expect(boss.x).toBeLessThan(-2000);
  });

  it('spawns cerberus attachments near a negative hero and lets them really hit', () => {
    const run = makeRun(['s_cerberus']);
    startFight(run);
    run.player.x = -3000; run.player.y = 2500;
    pinBoss(run, -400);
    const hp = run.player.hp;
    let sawAttachment = false, sawNegative = false;
    for (let i = 0; i < Math.round(6 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined);
      stepRun(run, ZERO, STEP);
      for (const e of run.enemies.enemies) {
        if (e.proxyOf === undefined) continue;
        sawAttachment = true;
        if (e.x < -1000) sawNegative = true;
      }
      if (run.player.hp < hp) break;
    }
    expect(sawAttachment).toBe(true);
    expect(sawNegative).toBe(true);
    expect(run.player.hp).toBeLessThan(hp);
  });

  it('drops the chest beside a negative hero and pays real gold on arrival', () => {
    const run = makeRun(['p_chest']);
    startFight(run);
    run.player.x = -3000; run.player.y = 2500;
    pinBoss(run, -400);
    const gold = run.gold;
    let chest = null as null | { x: number; y: number };
    for (let i = 0; i < Math.round(5 / STEP) && !chest; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      const w = run.boss.windows?.find(win => win.cardId === 'p_chest');
      if (w) chest = { x: w.chestX, y: w.chestY };
    }
    expect(chest).not.toBeNull();
    expect(chest!.x).toBeLessThan(-2000);
    // Walk to the chest with real movement input; the window only lasts 2s.
    const startX = run.player.x;
    for (let i = 0; i < Math.round(2 / STEP); i++) {
      const dx = chest!.x - run.player.x;
      const move = Math.abs(dx) < 2 ? ZERO : { x: Math.sign(dx), y: 0 };
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, move, STEP);
      if (run.gold > gold) break;
    }
    expect(run.player.x).toBeLessThan(startX);
    expect(run.gold).toBe(gold + 200);
    expect(run.triggerPayouts['p_chest']).toBe(1);
  });
});

// --- B2: every cut can start, and one rejected card never blocks the track ----------

describe('B2 cut-track liveness', () => {
  it('starts all 87 cut cards on an empty field at the lowest hero move speed', () => {
    const cutCards = CARDS.filter(c => c.boss);
    expect(cutCards).toHaveLength(87);
    expect(CHARACTERS[0]!.speed).toBe(Math.min(...CHARACTERS.map(c => c.speed)));
    const never: string[] = [];
    for (const card of cutCards) {
      const run = makeRun([card.id]);
      startFight(run);
      pinBoss(run, -400);
      let started = false;
      for (let i = 0; i < Math.round(8 / STEP) && !started; i++) {
        run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
        stepRun(run, ZERO, STEP);
        started = run.boss.warnings.some(w => w.track === 'cut' && w.move.id === `cut:${card.id}`);
      }
      if (!started) never.push(card.id);
    }
    expect(never).toEqual([]);
  }, 240_000);

  it('rotates past an unaffordable head card so later cuts still start', () => {
    const run = makeRun(['s_mistletoe', 'w_lightbeam', 'w_gas', 's_bull', 'p_might', 'w_volley']);
    startFight(run);
    pinBoss(run, -400);
    // A damaging circle of ~400k px² leaves room for a slim line but not a 260px zone.
    run.zones.push({
      id: 990, cardId: 'wall', source: 0, x: 5000, y: 5000, radius: 356.8,
      damage: 1, tickInterval: 1, tickLeft: 1, timeLeft: 9999, fromEnemy: true,
    });
    let laterStarted = false, headStarted = false;
    for (let i = 0; i < Math.round(5 / STEP) && !laterStarted; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      if (run.boss.warnings.some(w => w.track === 'cut' && w.move.id === 'cut:s_mistletoe')) headStarted = true;
      laterStarted = run.boss.warnings.some(w => w.track === 'cut' && w.move.id === 'cut:w_lightbeam');
    }
    expect(headStarted).toBe(false);
    expect(laterStarted).toBe(true);
  });
});

// --- B3: critical entry is one-shot ------------------------------------------------

describe('B3 one-shot critical entry', () => {
  it('plays the core entry exactly once across 60 seconds past the 50% flip', () => {
    const layer = 2;
    const entryId = BOSSES[layer]!.critical.entry[0]!.id;
    expect(entryId).toBe('entry');
    const run = makeRun();
    startFight(run, layer);
    const boss = pinBoss(run, -400, true);
    boss.speed = 0;
    boss.hp = run.boss.maxHp * 0.49;
    stepRun(run, ZERO, STEP);
    expect(run.boss.critical, `layer ${layer}`).toBe(true);
    const entryCasts = new Set<string>();
    const loopCasts = new Set<string>();
    for (let i = 0; i < Math.round(60 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      for (const w of run.boss.warnings) {
        if (w.track !== 'own') continue;
        if (w.move.id === entryId) entryCasts.add(w.castId);
        else loopCasts.add(w.castId);
      }
    }
    expect(entryCasts.size, 'entry casts').toBe(1);
    expect(loopCasts.size, 'loops').toBeGreaterThan(0);
    expect(run.boss.tracks.own.entry).toHaveLength(0);
  }, 120_000);
});

// --- B4: locked dash origin and body-radius hitbox ---------------------------------

describe('B4 dash fairness', () => {
  it('locks the caster during the warning so the real start equals the drawn origin', () => {
    const run = makeRun(['s_bull']);
    startFight(run);
    const boss = pinBoss(run, -400); // default chase speed is deliberately kept
    let origin: { x: number; y: number } | null = null;
    let start: { x: number; y: number } | null = null;
    for (let i = 0; i < Math.round(4 / STEP) && !start; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      const warning = run.boss.warnings.find(w => w.track === 'cut');
      if (warning && !origin) origin = { x: warning.originX!, y: warning.originY! };
      stepRun(run, ZERO, STEP);
      if (boss.dashing) start = { x: boss.x, y: boss.y };
    }
    expect(origin).not.toBeNull();
    expect(start).not.toBeNull();
    expect(start!.x).toBeCloseTo(origin!.x, 9);
    expect(start!.y).toBeCloseTo(origin!.y, 9);
  });

  it('hits inside max(corridor, body radius) + hero radius and misses just outside', () => {
    for (const radius of [78, 84, 92]) {
      const inside = makeRun();
      inside.player.x = 800; inside.player.y = 450 + radius + 13;
      const inBody = attachment(inside, 800, 450, radius);
      const hp = inside.player.hp;
      startDash(inside, {
        castId: 'edge-in', casterId: 1, body: inBody, dirX: 1, dirY: 0,
        distance: 300, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
      });
      advance(inside, 0.2, ZERO, e => e === inBody);
      expect(hp - inside.player.hp, `radius ${radius} inside`).toBe(7);

      const outside = makeRun();
      outside.player.x = 800; outside.player.y = 450 + radius + 15;
      const outBody = attachment(outside, 800, 450, radius);
      const outHp = outside.player.hp;
      startDash(outside, {
        castId: 'edge-out', casterId: 1, body: outBody, dirX: 1, dirY: 0,
        distance: 300, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
      });
      advance(outside, 0.2, ZERO, e => e === outBody);
      expect(outside.player.hp, `radius ${radius} outside`).toBe(outHp);
    }
  });

  it('draws the dash warning as wide as the body hitbox', () => {
    const run = makeRun(['s_bull']);
    startFight(run);
    const boss = pinBoss(run, -400);
    let halfWidth = -1;
    for (let i = 0; i < Math.round(2 / STEP) && halfWidth < 0; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      const warning = run.boss.warnings.find(w => w.track === 'cut');
      const hazard = warning?.hazards[0];
      if (hazard && hazard.shape === 'line') halfWidth = hazard.halfWidth;
    }
    expect(halfWidth).toBe(Math.max(CUT_MOVES.dashHalfWidth, boss.radius));
  });
});

// --- B5: attachments never mint gold ----------------------------------------------

describe('B5 attachment gold is impossible', () => {
  it('drops no gold from a real e_banknote area hit and the attachment still bleeds', () => {
    const run = makeRun();
    const bank = CARDS.find(c => c.id === 'e_banknote')!;
    run.cardStates = [{ card: bank, level: 0, source: 0, wait: 0 }];
    const body = attachment(run, run.player.x, run.player.y);
    const hp = body.hp;
    const gold = run.gold;
    advance(run, 3, ZERO, e => e.proxyOf !== undefined);
    expect(body.hp, 'the area really hits the attachment').toBeLessThan(hp);
    expect(run.pickups.filter(p => p.kind === 'gold')).toHaveLength(0);
    expect(run.gold).toBe(gold);
  });

  it('drops no gold from a ticking area zone carrying goldPerHit and the attachment still bleeds', () => {
    const run = makeRun();
    const body = attachment(run, run.player.x, run.player.y);
    const hp = body.hp;
    run.zones.push({
      id: 1, cardId: 'e_banknote', source: 0, x: run.player.x, y: run.player.y,
      radius: 80, damage: 1, tickInterval: 0.2, tickLeft: 0, timeLeft: 1, goldPerHit: 3,
    });
    const gold = run.gold;
    advance(run, 1.2, ZERO, e => e.proxyOf !== undefined);
    expect(body.hp, 'the zone really ticks the attachment').toBeLessThan(hp);
    expect(run.pickups.filter(p => p.kind === 'gold')).toHaveLength(0);
    expect(run.gold).toBe(gold);
  });
});

// --- B6: s_boar damage + slow -----------------------------------------------------

describe('B6 s_boar lands damage and slow together', () => {
  /** Runs until the boar (the card that slows) lands, and returns what that step took. */
  function boarDamage(run: Run): number {
    for (let i = 0; i < Math.round(12 / STEP); i++) {
      const before = run.player.hp;
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      if (run.player.hp < before && run.debuffs.some(d => d.kind === 'slow')) return before - run.player.hp;
    }
    return 0;
  }

  it('deals 8 real HP damage and applies the slow', () => {
    const run = makeRun(['s_boar']);
    startFight(run);
    pinBoss(run, -400);
    expect(boarDamage(run)).toBe(8);
    expect(run.debuffs.some(d => d.kind === 'slow')).toBe(true);
  });

  it('decays after a same-class cut and scales with the layer damage multiplier', () => {
    const decayed = makeRun(['p_vitality', 's_boar']);
    startFight(decayed);
    pinBoss(decayed, -400);
    expect(boarDamage(decayed)).toBeCloseTo(8 * CUT_MOVES.decay, 6);

    const layered = makeRun(['s_boar']);
    startFight(layered, 1);
    pinBoss(layered, -400);
    expect(boarDamage(layered)).toBeCloseTo(8 * DIFFICULTY.baseLayers[1]!.damage, 6);
  });
});

// --- B7: trigger payout cap is per BOSS battle ------------------------------------

describe('B7 per-battle payout cap', () => {
  function collectChest(run: Run, want: number, maxSeconds: number): number {
    for (let i = 0; i < Math.round(maxSeconds / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      const w = run.boss.windows?.find(win => win.cardId === 'p_chest');
      if (w) { run.player.x = w.chestX; run.player.y = w.chestY; }
      if ((run.triggerPayouts['p_chest'] ?? 0) >= want) break;
    }
    return run.triggerPayouts['p_chest'] ?? 0;
  }

  it('lets layer 2 collect three fresh chest payouts after layer 1 spent its cap', () => {
    const run = makeRun(['p_chest']);
    startFight(run);
    const boss = pinBoss(run, -400);
    boss.speed = 0;
    const gold0 = run.gold;
    expect(collectChest(run, 3, 30)).toBe(3);
    expect(run.gold - gold0).toBe(600);

    boss.hp = 0;
    stepRun(run, ZERO, STEP);
    expect(run.layerIndex).toBe(1);

    const def = BOSSES[1]!;
    run.clock.elapsed = run.layerStart + def.portal.appearAt;
    const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
    tick();
    run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
    tick();
    enterPortal(run);
    run.boss.cap = 0;
    run.player.x = 800; run.player.y = 450;
    const boss2 = pinBoss(run, -400);
    boss2.speed = 0;
    expect(run.triggerPayouts['p_chest'] ?? 0).toBe(0);
    const gold1 = run.gold;
    expect(collectChest(run, 1, 10)).toBe(1);
    expect(run.gold - gold1).toBe(200);
  }, 120_000);
});
