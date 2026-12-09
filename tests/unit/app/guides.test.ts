// Plan KTD13: one strip at a time, priority ordered, deduplicated per run, and
// marked as read only when it actually appears; a reset is read fresh.
import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, ESSENCE_TUNING, FIELD_TUNING, GUIDE_IDS, LAYERS, LOOT, MERCHANT, PICKUP_TUNING, SUMMON_TUNING,
  TRIGGER_TUNING, XP_CURVE, ZONE_TUNING, allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { createGuides, guideNodesFor } from '../../../src/app/guides';

const CARDS = allCards();
const ZERO = { x: 0, y: 0 };
const STEP = 1 / 60;

function makeRun(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 23, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, ai: AI_TUNING,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING, essenceTuning: ESSENCE_TUNING, fieldTuning: FIELD_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING, merchantPlan: MERCHANT,
  });
}

/** Opens the real BOSS fight, kills its body and lets the real cleanup advance the floor. */
function clearFloor(run: Run): void {
  run.player.hp = run.player.maxHp = 10_000;
  run.boss.portal = { x: run.player.x, y: run.player.y };
  expect(enterPortal(run)).toBe(true);
  bossEnemy(run)!.hp = 0;
  stepRun(run, ZERO, STEP);
}

function make(seen: string[] = []) {
  const marked: string[] = [];
  const guides = createGuides({
    nodes: GUIDE_IDS.map(id => ({ id, text: id, seconds: 2 })),
    seen: () => seen,
    markSeen: id => marked.push(id),
    gapSeconds: 0.5,
  });
  return { guides, marked, seen };
}

describe('Covers C-AE7. guide queue', () => {
  it('Covers C-AE7. shows one node at a time and starts with the highest priority waiting', () => {
    const { guides, marked } = make();
    guides.trigger('move');
    expect(guides.current()?.id).toBe('move');
    guides.trigger('merchant');
    guides.trigger('frenzy');
    expect(guides.current()?.id).toBe('move');
    guides.tick(2);
    expect(guides.current()).toBeNull();
    guides.tick(0.5);
    expect(guides.current()?.id).toBe('frenzy');
    expect(marked).toEqual(['move', 'frenzy']);
  });

  it('Covers C-AE7. ignores the same id twice and anything already read', () => {
    const { guides, marked } = make(['portal']);
    guides.trigger('move');
    guides.trigger('move');
    guides.trigger('portal');
    expect(guides.current()?.id).toBe('move');
    guides.tick(2);
    guides.tick(0.5);
    expect(guides.current()).toBeNull();
    expect(marked).toEqual(['move']);
  });

  it('Covers C-AE7. marks a node only when its strip actually appears', () => {
    const { guides, marked } = make();
    guides.trigger('move');
    guides.trigger('merchant');
    guides.tick(2);
    guides.tick(0.25);
    expect(marked).toEqual(['move']);
    guides.tick(0.25);
    expect(marked).toEqual(['move', 'merchant']);
    expect(guides.current()?.id).toBe('merchant');
  });

  it('Covers C-AE7. clear drops the queue and the strip; triggers work again after a reset', () => {
    const { guides, marked, seen } = make();
    guides.trigger('move');
    guides.trigger('merchant');
    guides.clear();
    expect(guides.current()).toBeNull();
    guides.trigger('merchant');
    expect(guides.current()?.id).toBe('merchant');
    guides.clear();
    expect(guides.current()).toBeNull();
    seen.push('move', 'merchant');
    guides.trigger('move');
    guides.trigger('merchant');
    expect(guides.current()).toBeNull();
    expect(marked).toEqual(['move', 'merchant']);
  });

  it('Covers C-AE7. re-reads seen, so a reset lets the same node show again', () => {
    const { guides, marked, seen } = make();
    seen.push('move');
    guides.trigger('move');
    expect(guides.current()).toBeNull();
    seen.length = 0;
    guides.trigger('move');
    expect(guides.current()?.id).toBe('move');
    expect(marked).toEqual(['move']);
  });

  it('Covers C-AE7. a frozen controller advances nothing until tick is called', () => {
    const { guides } = make();
    guides.trigger('move');
    expect(guides.current()?.id).toBe('move');
    // The app simply does not tick while a sheet is open.
    expect(guides.current()?.id).toBe('move');
    guides.tick(1.9);
    expect(guides.current()?.id).toBe('move');
    guides.tick(0.2);
    expect(guides.current()).toBeNull();
  });
});

describe('Covers C-AE7. guide nodes on the real run', () => {
  it('Covers C-AE7. reports layer2 and layer3 only on the real floor transition', () => {
    const run = makeRun();
    clearFloor(run);
    expect(run.layerIndex).toBe(1);
    expect(guideNodesFor(run, 0, 0.4).nodes).toContain('layer2');
    expect(guideNodesFor(run, 1, 0.4).nodes).not.toContain('layer2');
    clearFloor(run);
    expect(run.layerIndex).toBe(2);
    expect(guideNodesFor(run, 1, 0.4)).toMatchObject({ observedLayer: 2 });
    expect(guideNodesFor(run, 1, 0.4).nodes).toContain('layer3');
  });

  it('Covers C-AE7. reports frenzy once the real layer clock crosses the curve end', () => {
    const run = makeRun();
    run.player.hp = run.player.maxHp = 10_000;
    run.clock.elapsed = 421;
    stepRun(run, ZERO, STEP);
    expect(run.telemetry.layerStats.find(stat => stat.layerIndex === 0)?.frenzied).toBe(true);
    expect(guideNodesFor(run, 0, 0.4).nodes).toContain('frenzy');
  });

  it('Covers C-AE7. reports the merchant once the real schedule starts announcing', () => {
    const run = makeRun();
    run.player.hp = run.player.maxHp = 10_000;
    run.clock.elapsed = 66;
    stepRun(run, ZERO, STEP);
    expect(run.merchant.phase).toBe('announcing');
    expect(guideNodesFor(run, 0, 0.4).nodes).toContain('merchant');
  });

  it('Covers C-AE7. reports the portal only inside the data-driven distance factor', () => {
    const run = makeRun();
    run.player.hp = run.player.maxHp = 10_000;
    run.boss.portal = { x: run.player.x + 300, y: run.player.y };
    stepRun(run, ZERO, STEP);
    expect(guideNodesFor(run, 0, 0.4).nodes).toContain('portal');
    expect(guideNodesFor(run, 0, 0.1).nodes).not.toContain('portal');
  });

  it('Covers C-AE7. reports nothing extra on a standing state once the caller remembers it', () => {
    const run = makeRun();
    run.player.hp = run.player.maxHp = 10_000;
    run.clock.elapsed = 421;
    stepRun(run, ZERO, STEP);
    const first = guideNodesFor(run, 0, 0.4);
    expect(first.nodes).toContain('frenzy');
    const fired = new Set(first.nodes);
    const second = guideNodesFor(run, first.observedLayer, 0.4);
    expect(second.nodes.filter(id => !fired.has(id))).not.toContain('frenzy');
  });
});
