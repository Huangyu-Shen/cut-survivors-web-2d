// U13: three floors end to end on both cut extremes, plus every one of the 87 cards
// cast once through the real shared executor and observed through real stepRun state.
import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING,
  CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES, FIELD_TUNING, LAYERS, LOOT,
  PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING, 
} from '../../../src/content';
import {
  createRun, currentLayer, enterPortal, refreshRunStats, stepRun, type Run,
} from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const STEP = 1 / 60;
const BOSS_STEP_LIMIT = 120 * 60;

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 23, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, ai: AI_TUNING,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING, fieldTuning: FIELD_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.player.hp = run.player.maxHp = 10000;
  return run;
}

/** A full-collection loadout: every card except the sealed ones, at its base level. */
function makeDeckRun(sealed: readonly string[]): Run {
  const run = makeRun();
  run.cards.owned = CARDS.map(c => c.id).filter(id => !sealed.includes(id));
  run.cardStates = buildCardStates(run.cards.owned, CARDS);
  refreshRunStats(run);
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  // Harness: keep the three-floor loop alive; survival is covered by dedicated combat tests.
  run.player.hp = run.player.maxHp = 10000;
  return run;
}

/** Opens the real fight with both move tracks running (own + cut), as shipped. */
function enterBoss(run: Run): void {
  run.boss.portal = { x: run.player.x, y: run.player.y };
  enterPortal(run);
  run.boss.gapLeft = 0;
}

/** Cut-only harness for the 87-card sweep: one card must be observable without own moves. */
function startCutOnly(run: Run): void {
  enterBoss(run);
  run.boss.tracks.own.moves = [];
  run.boss.tracks.own.entry = [];
  run.boss.tracks.cut.wait = 0;
  run.boss.gapLeft = 0;
}

/** Walk away from the crowd, shots, warnings and live BOSS sweeps. */
function dodge(run: Run): { x: number; y: number } {
  const p = run.player;
  let x = 0, y = 0;
  for (const e of run.enemies.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 > 0 && d2 < 320 * 320) { x += dx / d2 * 5e4; y += dy / d2 * 5e4; }
  }
  for (const s of run.enemyShots) {
    const dx = p.x - s.x, dy = p.y - s.y, d2 = dx * dx + dy * dy;
    if (d2 > 0 && d2 < 170 * 170) { const d = Math.sqrt(d2); x += dx / d * 4; y += dy / d * 4; }
  }
  const warnings = [...run.boss.warnings, ...run.enemies.eliteWarnings];
  for (const w of warnings) {
    for (const h of w.hazards) {
      if (h.shape === 'circle') {
        const dx = p.x - h.cx, dy = p.y - h.cy, d = Math.hypot(dx, dy);
        if (d < h.radius + 20) { x += dx / (d || 1) * 7; y += dy / (d || 1) * 7; }
      } else if (h.shape === 'line') {
        const dx = h.x2 - h.x1, dy = h.y2 - h.y1, len = Math.hypot(dx, dy) || 1;
        const t = Math.max(0, Math.min(1, ((p.x - h.x1) * dx + (p.y - h.y1) * dy) / (len * len)));
        const cx = h.x1 + dx * t, cy = h.y1 + dy * t;
        const ddx = p.x - cx, ddy = p.y - cy, d = Math.hypot(ddx, ddy);
        if (d < h.halfWidth + 22) { x += ddx / (d || 1) * 7; y += ddy / (d || 1) * 7; }
      }
    }
  }
  for (const a of run.boss.actives ?? []) {
    if (a.kind === 'expandingRing') {
      const d = Math.hypot(p.x - a.cx, p.y - a.cy);
      if (d > a.inner - a.band - 20 && d < a.outer + a.band + 20) {
        const dx = p.x - a.cx, dy = p.y - a.cy;
        x += dx / (d || 1) * 8; y += dy / (d || 1) * 8;
      }
    }
  }
  return { x, y };
}

function assertFinite(run: Run): void {
  const values = [run.player.x, run.player.y];
  for (const e of run.enemies.enemies) values.push(e.x, e.y, e.hp);
  for (const spot of run.boss.warnings) values.push(spot.t);
  expect(values.every(Number.isFinite)).toBe(true);
}

describe('U13 three-floor runs on both cut extremes', () => {
  const combos: readonly { name: string; sealed: readonly string[] }[] = [
    { name: 'zero cuts', sealed: [] },
    {
      name: 'six cuts A',
      sealed: ['w_lightbeam', 's_bull', 'w_icearray', 's_wall', 'p_slowaura', 'p_chest'],
    },
    {
      name: 'six cuts B',
      sealed: ['w_drone', 'w_homing', 's_hopper', 's_mistletoe', 'p_duration', 'e_idle'],
    },
  ];

  it.each(combos)('clears all three floors with $name on both real move tracks', ({ sealed }) => {
    const run = makeDeckRun(sealed);
    expect(run.cards.sealed).toEqual(sealed);

    for (let floor = 0; floor < 3; floor++) {
      expect(run.layerIndex).toBe(floor);
      enterBoss(run);
      let sawCritical = false, steps = 0;
      while (run.phase === 'boss' && run.result === null && steps < BOSS_STEP_LIMIT) {
        stepRun(run, dodge(run), STEP);
        if (run.boss.critical) sawCritical = true;
        assertFinite(run);
        steps++;
      }
      expect(steps, `floor ${floor} did not finish`).toBeLessThan(BOSS_STEP_LIMIT);
      expect(run.result).toBe(floor === 2 ? 'victory' : null);
      // The own track is never cleared, so the one-time sub-50% phase must happen here.
      expect(sawCritical, `floor ${floor} never crossed 50%`).toBe(true);
    }

    expect(run.result).toBe('victory');
    expect(run.layerIndex).toBe(2);
    expect(currentLayer(run).id).toBe('final-law');
    expect(run.enemies.enemies).toHaveLength(0);
    expect(run.enemies.eliteWarnings).toHaveLength(0);
    expect(run.boss.warnings).toHaveLength(0);
    expect(run.boss.actives ?? []).toHaveLength(0);
    expect(run.boss.windows).toHaveLength(0);
    expect(run.boss.dashes ?? []).toHaveLength(0);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.pendingEnemyShots ?? []).toHaveLength(0);
    expect(run.pendingSpawns).toHaveLength(0);
    expect(run.zones).toHaveLength(0);
    // Friendly deck summons may live on; no hostile cut attachment may cross the victory line.
    expect(run.summons.filter(s => s.fromCut)).toHaveLength(0);
    expect(Number.isFinite(run.player.x) && Number.isFinite(run.player.y)).toBe(true);
  });

  it.each(combos.filter(combo => combo.sealed.length > 0))(
    'starts every cut of $name while the own track keeps casting',
    ({ sealed }) => {
      const run = makeDeckRun(sealed);
      enterBoss(run);
      // Keep the hero out of every attack range so the BOSS lives long enough to schedule
      // all six cuts, while both real tracks keep producing warnings.
      const started = new Set<string>();
      let sawOwn = false;
      for (let i = 0; i < 90 * 60 && started.size < sealed.length; i++) {
        const boss = run.enemies.enemies.find(e => e.boss)!;
        run.player.x = boss.x + 4000;
        run.player.y = boss.y;
        stepRun(run, { x: 0, y: 0 }, STEP);
        for (const w of run.boss.warnings) {
          if (w.track === 'own') sawOwn = true;
          else if (w.move.cast) started.add(w.move.cast.cardId);
        }
      }
      expect(sawOwn, 'the own track never cast').toBe(true);
      for (const id of sealed) expect(started.has(id), `${id} never started`).toBe(true);
    },
  );
});

describe('U13 87-card zero-island coverage', () => {
  it('every sealed card casts once and leaves its prototype effect observable', () => {
    for (const card of CARDS) {
      const run = makeRun();
      run.cards.sealed.push(card.id);
      teachBoss(run, [card.id]);
      startCutOnly(run);
      // No dodge here: the hero must stay in the cut's target snapshot to observe the effect.
      run.player.dodge = 0;

      let started = false;
      for (let i = 0; i < 8 * 60 && !started; i++) {
        stepRun(run, { x: 0, y: 0 }, STEP);
        started = run.boss.warnings.some(w => w.track === 'cut' && w.move.cast?.cardId === card.id);
      }
      expect(started, `${card.id} never started`).toBe(true);

      const warning = run.boss.warnings.find(w => w.track === 'cut' && w.move.cast?.cardId === card.id)!;
      const castId = warning.castId;
      const hpBefore = run.player.hp;
      const bossCaster = run.boss.casterId;

      let resolved = false;
      for (let i = 0; i < 6 * 60 && !resolved; i++) {
        stepRun(run, { x: 0, y: 0 }, STEP);
        resolved = !run.boss.warnings.some(w => w.castId === castId);
      }
      expect(resolved, `${card.id} never resolved`).toBe(true);

      const prototype = card.boss.prototype;
      const observed = (): boolean => {
        switch (prototype) {
          case 'projectile':
            return run.enemyShots.some(s => s.fromCut === true && s.castId === castId);
          case 'dash':
            return (run.boss.dashes ?? []).some(d => d.castId === castId);
          case 'aoe':
            return run.player.hp < hpBefore || run.zones.some(z => z.casterId === bossCaster);
          case 'zone':
            return run.zones.some(z => z.casterId === bossCaster && z.cardId === card.id);
          case 'debuff':
            return (run.debuffs ?? []).length > 0 || run.player.hp < hpBefore;
          case 'trigger':
            return run.boss.windows.some(w => w.cardId === card.id);
          case 'summon':
            return run.summons.some(s => s.casterId === bossCaster);
          default:
            return false;
        }
      };
      let seen = observed();
      for (let i = 0; i < 2 * 60 && !seen; i++) {
        stepRun(run, { x: 0, y: 0 }, STEP);
        seen = observed();
      }
      expect(seen, `${card.id} (${prototype}) left no observable effect`).toBe(true);

      // A dash card must do something observable too, never just create a dash object:
      // the caster body really travels its warned distance, or the hero really loses HP.
      if (prototype === 'dash') {
        const caster = run.enemies.enemies.find(e => e.boss)!;
        const dash = (run.boss.dashes ?? []).find(d => d.castId === castId);
        expect(dash, `${card.id} never started its charge`).toBeDefined();
        const startX = dash!.startX, startY = dash!.startY, travel = dash!.distance;
        for (let i = 0; i < 3 * 60; i++) {
          stepRun(run, { x: 0, y: 0 }, STEP);
          if (!(run.boss.dashes ?? []).some(d => d.castId === castId)) break;
        }
        const moved = Math.hypot(caster.x - startX, caster.y - startY);
        expect(
          run.player.hp < hpBefore || moved >= travel * 0.9,
          `${card.id} dash neither hit the hero nor moved its caster`,
        ).toBe(true);
      }
    }
  });
});
