// U2: two independent tracks, the one-time 50% flip, and BOSS immunity, all through stepRun.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { fillField, launch } from '../../../src/game/combat/bullets';
import { EVT_BOSS_PHASE } from '../../../src/game/combat/events';
import { placeEnemy } from '../../../src/game/enemies/runtime';
import type { Shot } from '../../../src/game/cards';
import { spawnPickup } from '../../../src/game/loot/pickups';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const STEP = 1 / 60;
const NO_INPUT = { x: 0, y: 0 };
const CUT_IDS = ['w_volley', 'w_gas', 's_bull', 'p_might', 'w_retaliate', 'w_turret'];

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 11, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    summonTuning: SUMMON_TUNING, pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING,
    debuffTuning: DEBUFF_TUNING, triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  return run;
}

function startFight(run: Run, layer = 0): void {
  run.layerIndex = layer;
  run.layerStart = 0;
  const def = BOSSES[layer]!;
  run.clock.elapsed = def.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, STEP); };
  tick();
  run.player.x = run.boss.portal!.x;
  run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
}

function phaseEvents(run: Run): number {
  let count = 0;
  for (let i = 0; i < run.events.length; i++) if (run.events.kind[i] === EVT_BOSS_PHASE) count += 1;
  return count;
}

function hitBoss(run: Run, damage: number, push = 0): void {
  const boss = bossEnemy(run)!;
  fillField(run.field, run.enemies, run.player.x, run.player.y);
  const shot: Shot = {
    x: boss.x - 10, y: boss.y, dx: 1, dy: 0, speed: 0, range: 12, damage, pierce: 0,
    homing: false, source: 0, push,
  };
  launch(run, run.field, [shot]);
}

describe('U2 two-track schedule', () => {
  it('casts own and cut moves in parallel on all three layers, one live cast per track', () => {
    for (let layer = 0; layer < BOSSES.length; layer++) {
      const run = makeRun(CUT_IDS);
      startFight(run, layer);
      const boss = bossEnemy(run)!;
      boss.speed = 0;
      const starts: { at: number; id: string; track: string }[] = [];
      const lastActive: Record<string, string | null> = { own: null, cut: null };
      const cutSeen = new Set<string>();
      let maxOwn = 0, maxCut = 0;
      for (let i = 0; i < 60 * 60; i++) {
        run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
        run.player.hp = run.player.maxHp; // keep the scheduler observable for the whole window
        stepRun(run, NO_INPUT, STEP);
        run.events.clear();
        for (const key of ['own', 'cut'] as const) {
          const active = run.boss.tracks[key].activeCastId;
          if (active && active !== lastActive[key]) {
            starts.push({ at: run.t, id: active, track: key });
            lastActive[key] = active;
          }
          if (!active) lastActive[key] = null;
        }
        const own = run.boss.warnings.filter(w => w.track === 'own').length;
        const cut = run.boss.warnings.filter(w => w.track === 'cut').length;
        maxOwn = Math.max(maxOwn, own);
        maxCut = Math.max(maxCut, cut);
        for (const w of run.boss.warnings) if (w.move.id.startsWith('cut:')) cutSeen.add(w.move.id);
      }
      expect(maxOwn, `layer ${layer} own`).toBeLessThanOrEqual(1);
      expect(maxCut, `layer ${layer} cut`).toBeLessThanOrEqual(1);
      expect(starts.some(s => s.track === 'own'), `layer ${layer} own casts`).toBe(true);
      expect(starts.some(s => s.track === 'cut'), `layer ${layer} cut casts`).toBe(true);
      for (const id of CUT_IDS) expect(cutSeen.has(`cut:${id}`), `layer ${layer} ${id}`).toBe(true);
      // Global gap between any two cast starts.
      for (let i = 1; i < starts.length; i++) {
        expect(starts[i]!.at - starts[i - 1]!.at, `layer ${layer} gap`)
          .toBeGreaterThanOrEqual(LAYERS[layer]!.bossCastGap - STEP * 1.5);
      }
    }
  }, 240_000);
});

describe('U2 permanent 50% critical flip', () => {
  it('flips once, keeps HP monotonic, and lets a live warning finish hitting the hero', () => {
    const run = makeRun(['w_volley']);
    startFight(run);
    const boss = bossEnemy(run)!;
    boss.speed = 0;
    run.player.armor = 0;
    run.player.shield = 0;
    // Wait for a warning, then stand in its first hazard so its resolution is observable.
    for (let i = 0; i < 60 * 10 && run.boss.warnings.length === 0; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, STEP); run.events.clear(); }
    expect(run.boss.warnings.length).toBeGreaterThan(0);
    const warning = run.boss.warnings[0]!;
    const hazard = warning.hazards[0]!;
    const hx = 'cx' in hazard ? hazard.cx : (hazard.x1 + hazard.x2) / 2;
    const hy = 'cy' in hazard ? hazard.cy : (hazard.y1 + hazard.y2) / 2;
    run.player.x = hx; run.player.y = hy;
    boss.hp = run.boss.maxHp * 0.51;
    const hpBefore = run.player.hp;
    const bossHpBefore = boss.hp;
    hitBoss(run, run.boss.maxHp * 0.02);
    for (let i = 0; i < 60 * 3; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, STEP); if (run.player.hp < hpBefore) break; }
    expect(run.boss.critical).toBe(true);
    expect(phaseEvents(run)).toBe(1);
    expect(run.player.hp).toBeLessThan(hpBefore);
    expect(boss.hp).toBeLessThanOrEqual(bossHpBefore);
    // Raising HP and crossing again never re-fires the phase event.
    boss.hp = run.boss.maxHp * 0.8;
    hitBoss(run, run.boss.maxHp * 0.4);
    for (let i = 0; i < 10; i++) stepRun(run, NO_INPUT, STEP);
    expect(phaseEvents(run)).toBe(1);
  });

  it('switches every layer to a one-shot critical entry and then its critical loop', () => {
    for (let layer = 0; layer < BOSSES.length; layer++) {
      const run = makeRun([]);
      startFight(run, layer);
      const boss = bossEnemy(run)!;
      boss.hp = run.boss.maxHp * 0.49;
      stepRun(run, NO_INPUT, STEP);
      expect(run.boss.critical, `layer ${layer}`).toBe(true);
      expect(run.boss.tracks.own.entry.map(m => m.id), `layer ${layer} entry`)
        .toEqual(BOSSES[layer]!.critical.entry.map(m => m.id));
      expect(run.boss.tracks.own.moves.map(m => m.id), `layer ${layer} loop`)
        .toEqual(BOSSES[layer]!.critical.moves.map(m => m.id));
    }
  });
});

describe('U2 BOSS immunity', () => {
  it('ignores knockback while a normal enemy is still pushed', () => {
    const run = makeRun([]);
    startFight(run);
    const boss = bossEnemy(run)!;
    boss.speed = 0;
    const bx = boss.x, by = boss.y;
    hitBoss(run, 50, 40);
    expect(boss.hp).toBeLessThan(run.boss.maxHp);
    expect(boss.x).toBe(bx);
    expect(boss.y).toBe(by);
    const normal = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, 300, 300);
    const nx = normal.x;
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, [{ x: normal.x - 10, y: normal.y, dx: 1, dy: 0, speed: 0, range: 12, damage: 1, pierce: 0, homing: false, source: 0, push: 40 }]);
    expect(normal.x).toBeGreaterThan(nx);
  });

  it('marks the BOSS immune to execute and survives a bomb at 1 HP', () => {
    const run = makeRun([]);
    startFight(run);
    const boss = bossEnemy(run)!;
    boss.speed = 0; boss.hp = 1;
    expect(boss.immuneToExecute).toBe(true);
    spawnPickup(run, 'bomb', run.player.x, run.player.y, 0.5);
    for (let i = 0; i < 5; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined); stepRun(run, NO_INPUT, STEP); }
    expect(boss.hp).toBe(1);
  });
});
