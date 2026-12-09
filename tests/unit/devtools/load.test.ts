// Area D plan U6/KTD6: the stress page's load is put into the real run through the
// game's own entry points, and the hero cannot be wiped while measuring.
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/content';
import { createRun, currentLayer, isAttachment, stepRun, timeAtTargetCap, type Run } from '../../../src/game';
import { rageMultipliers } from '../../../src/game/layers/spawner';
import { buildRunConfig } from '../../../src/app/run-config';
import { keepLoad, loadRun, type LoadCounts } from '../../../src/devtools/stress/load';

const CONFIG = buildRunConfig(1);
const LOAD: LoadCounts = { normals: 50, elites: 2, foe_shots: 10, xp: 20, warnings: 2 };
const BUILD = ['w_volley', 's_imp'];

function loaded(build = BUILD): Run {
  const run = createRun({ character: CHARACTERS[0]!, ...CONFIG });
  loadRun(run, CONFIG.cards, LOAD, build);
  return run;
}

const crowd = (run: Run): number => run.enemies.enemies.filter(e => e.boss !== true && e.elite === undefined && !isAttachment(e)).length;

describe('loadRun', () => {
  it('puts the run at the moment its floor reaches the target cap', () => {
    const run = loaded();
    const layer = currentLayer(run);
    expect(rageMultipliers(layer, timeAtTargetCap(layer)).targetCount).toBe(layer.rage.targetCap);
    expect(run.clock.elapsed).toBe(run.layerStart + timeAtTargetCap(layer));
  });

  it('applies the build to the real card state', () => {
    const run = loaded();
    expect(run.cards.owned).toContain('w_volley');
    expect(run.cards.owned).toContain('s_imp');
  });

  it('fills the field with exactly the requested counts', () => {
    const run = loaded();
    expect(crowd(run)).toBe(LOAD.normals);
    expect(run.enemies.enemies.filter(e => e.elite !== undefined)).toHaveLength(LOAD.elites);
    expect(run.enemyShots).toHaveLength(LOAD.foe_shots);
    expect(run.pickups.filter(p => p.kind === 'xp')).toHaveLength(LOAD.xp);
    expect(run.boss.warnings).toHaveLength(LOAD.warnings);
  });

  it('lands BOSS-cut summons through the cut path and refills a slot when its summon is gone', () => {
    const hostile: LoadCounts = { ...LOAD, hostile_summons: 3, hostile_cards: ['w_drone', 's_duck', 'w_turret'] };
    const run = createRun({ character: CHARACTERS[0]!, ...CONFIG });
    loadRun(run, CONFIG.cards, hostile, BUILD);
    for (let i = 0; i < 3; i++) { stepRun(run, { x: 0, y: 0 }, 1 / 60); keepLoad(run, hostile, CONFIG.cards); }
    const cut = () => run.summons.filter(s => s.fromCut === true);
    expect(cut().map(s => s.kind).sort()).toEqual(['s_duck', 'w_drone', 'w_turret']);
    // The cut path calls any card with a fire rate ranged, the turret included; it simply has no speed to move with.
    expect(cut().map(s => s.archetype).sort()).toEqual(['melee', 'ranged', 'ranged']);
    expect(run.enemies.enemies.filter(isAttachment).length).toBeGreaterThanOrEqual(3);
    run.summons.splice(0, run.summons.length, ...cut().slice(1));
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    keepLoad(run, hostile, CONFIG.cards);
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(cut()).toHaveLength(3);
  });

  it('adds no BOSS-cut summons when the load asks for none', () => {
    const run = loaded();
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.summons.filter(s => s.fromCut === true)).toHaveLength(0);
  });

  it('keeps the hero up with a post-hit shield', () => {
    const run = loaded();
    expect(run.player.safeFor).toBeGreaterThan(1e8);
  });
});

describe('keepLoad', () => {
  it('restores the field after a real step without growing it', () => {
    const run = loaded();
    for (let i = 0; i < 30; i++) {
      stepRun(run, { x: 1, y: 0 }, 1 / 60);
      keepLoad(run, LOAD);
    }
    expect(crowd(run)).toBeGreaterThanOrEqual(LOAD.normals);
    expect(run.enemyShots.length).toBeLessThanOrEqual(LOAD.foe_shots);
    expect(run.pickups.filter(p => p.kind === 'xp').length).toBeGreaterThanOrEqual(LOAD.xp);
    expect(run.boss.warnings.length).toBeGreaterThanOrEqual(LOAD.warnings);
    expect(run.player.safeFor).toBeGreaterThan(1e8);
  });

  it('walks the run forward, killing and looting like the shipped rules', () => {
    const run = loaded();
    const before = run.kills;
    for (let i = 0; i < 120; i++) {
      stepRun(run, { x: 1, y: 0 }, 1 / 60);
      keepLoad(run, LOAD);
    }
    expect(run.kills).toBeGreaterThan(before);
    expect(run.player.hp).toBeGreaterThan(0);
  });
});
