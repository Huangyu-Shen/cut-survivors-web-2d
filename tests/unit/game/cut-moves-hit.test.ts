// v0.1.7 R6: every cut card's BOSS move hurts a hero who just stands there.
import { teachBoss } from '../../fixtures/legacy-cards';
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = allCards();

function fight(cardId: string, distance: number): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 41, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(cardId);
  teachBoss(run, [cardId]);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  run.clock.elapsed = BOSSES[0]!.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  const boss = bossEnemy(run)!;
  boss.x = run.player.x - distance; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
  return run;
}

describe('every cut card hurts a hero who stands still', () => {
  it.each([200, 420])('at %ipx from the BOSS', distance => {
    const harmless: string[] = [];
    for (const card of CARDS) {
      const run = fight(card.id, distance);
      const hp = run.player.hp;
      for (let i = 0; i < Math.round(14 / STEP) && run.player.hp === hp; i++) {
        run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined);
        run.cardStates.length = 0;
        run.bullets.length = 0;
        // The hero keeps attacking: a counter card only ever answers damage dealt to the BOSS.
        const boss = bossEnemy(run);
        if (boss && run.boss.windows?.some(w => w.condition === 'counterOnDamage')) boss.hp -= 1;
        stepRun(run, ZERO, STEP);
      }
      // Its counter circle sits on the BOSS, so it is checked from inside that circle below.
      if (card.id === 'w_retaliate') continue;
      if (run.player.hp === hp) harmless.push(`${card.id}:${card.boss.prototype}`);
    }
    expect(harmless).toEqual([]);
  }, 240_000);

  it('w_retaliate counters a hero who attacks from inside its circle', () => {
    const run = fight('w_retaliate', 80);
    const hp = run.player.hp;
    for (let i = 0; i < Math.round(8 / STEP) && run.player.hp === hp; i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      run.bullets.length = 0;
      if (run.boss.windows?.length) bossEnemy(run)!.hp -= 1;
      stepRun(run, ZERO, STEP);
    }
    expect(run.player.hp).toBeLessThan(hp);
  });

  it.each(['p_focus', 'w_singularity'])('lets a hero walk out of the %s strike', cardId => {
    const run = fight(cardId, 420);
    const hp = run.player.hp;
    for (let i = 0; i < Math.round(8 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      run.bullets.length = 0;
      run.cardStates.length = 0;
      stepRun(run, { x: 0, y: run.boss.warnings.length > 0 ? 1 : 0 }, STEP);
    }
    expect(run.player.hp).toBe(hp);
  });
});
