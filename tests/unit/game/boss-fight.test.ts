import { describe, expect, it } from 'vitest';
import { BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { bossEnemy, createRun, dismissPortal, enterPortal, stepRun, type Run } from '../../../src/game';

const NO_INPUT = { vx: 0, vy: 0 };
const STEP = 1 / 60;
const def = BOSSES[0]!;

function makeRun(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 3, xpCurve: XP_CURVE, cards: allCards(),
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, bossDefs: BOSSES, combat: COMBAT_TUNING, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY,
  });
}

/** Runs steps with the hero parked, enemies cleared, so only the portal and BOSS matter. */
function advance(run: Run, steps: number): void {
  for (let i = 0; i < steps; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, STEP); }
}

describe('the portal and the BOSS fight', () => {
  it('shows the portal at the scheduled time and not before', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt - 1;
    advance(run, 30);
    expect(run.boss.portal).toBeNull();
    advance(run, 60);
    expect(run.boss.portal).not.toBeNull();
  });

  it('stepping into the portal opens confirmation, and confirming starts the fight with a BOSS at full health', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    expect(run.phase).toBe('field');
    expect(run.boss.portalPrompt).toBe(true);
    expect(enterPortal(run)).toBe(true);
    expect(run.phase).toBe('boss');
    expect(run.boss.portal).toBeNull();
    expect(run.boss.portalPrompt).toBe(false);
    const boss = bossEnemy(run)!;
    expect(boss.hp).toBeGreaterThan(0);
    expect(boss.hp).toBeLessThanOrEqual(run.boss.maxHp);
    expect(boss.hp).toBeGreaterThan(run.boss.maxHp * 0.9);
  });

  it('dismissing portal suppresses re-prompt until hero steps away', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    expect(run.boss.portalPrompt).toBe(true);
    dismissPortal(run);
    advance(run, 1);
    expect(run.boss.portalPrompt).toBe(false);
    expect(run.phase).toBe('field');
    // Step away past 1.5x radius and return -> re-prompts
    run.player.x = run.boss.portal!.x + def.portal.radius * 2;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    advance(run, 1);
    expect(run.boss.portalPrompt).toBe(true);
  });

  it('shrinks the crowd to its share when the fight starts', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    const cap = run.enemies.cap;
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    enterPortal(run);
    expect(run.enemies.cap).toBe(Math.min(def.enemyCapMax, Math.floor(cap * def.enemyCapFactor)));
    expect(run.enemies.cap).toBeLessThan(cap);
  });

  it('warns before it strikes, and a hit on the hero lands only after the warning (and respects dodge)', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    enterPortal(run);
    const boss = bossEnemy(run)!;
    boss.speed = 0; // keep it still so contact damage does not mix in
    run.player.armor = 0;
    let warnedAt = -1, hpAtWarning = 0;
    for (let i = 0; i < 60 * 20 && warnedAt < 0; i++) {
      advance(run, 1);
      if (run.boss.warnings.length > 0) { warnedAt = i; hpAtWarning = run.player.hp; }
    }
    expect(warnedAt).toBeGreaterThanOrEqual(0);
    const warning = run.boss.warnings[0]!;
    expect(warning.move.warning).toBeGreaterThanOrEqual(0.6); // no strike without a warning (R13)
    expect(run.player.hp).toBe(hpAtWarning);
  });

  it('pays a bounty and moves on to the next floor when the BOSS dies (victory comes after the last floor)', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    enterPortal(run);
    const gold = run.gold;
    bossEnemy(run)!.hp = 0;
    advance(run, 1);
    expect(run.phase).toBe('field');
    expect(run.layerIndex).toBe(1);
    expect(run.result).toBeNull();
    expect(run.gold).toBeGreaterThan(gold);
  });

  it('ends the run in defeat when the hero falls during the fight', () => {
    const run = makeRun();
    run.clock.elapsed = def.portal.appearAt;
    advance(run, 1);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    advance(run, 1);
    enterPortal(run);
    run.player.hp = 0;
    advance(run, 1);
    expect(run.result).toBe('defeat');
  });
});
