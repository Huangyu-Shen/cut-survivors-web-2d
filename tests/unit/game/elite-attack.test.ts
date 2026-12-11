// v0.1.7 R7: both timed elites attack on their own, with nothing cut, and reach a distant hero.
import { describe, expect, it } from 'vitest';
import { buildRunConfig } from '../../../src/app/run-config';
import { CHARACTERS } from '../../../src/content';
import { createRun, spawnElite, stepRun, type Run } from '../../../src/game';

const STEP = 1 / 60;

/** A field run holding no cards, with one pinned elite 300px away and no other enemies. */
function lone(floor: number, kind: 'hunter' | 'warden'): Run {
  const run = createRun({ character: CHARACTERS[0]!, ...buildRunConfig(3) });
  run.layerIndex = floor;
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 100000;
  run.player.armor = 0; run.player.dodge = 0;
  const elite = spawnElite(run, kind, run.player.x - 300, run.player.y)!;
  elite.speed = 0;
  elite.damage = 0;
  elite.huntCooldown = 1e9;
  return run;
}

describe('timed elites attack without any cut', () => {
  it.each([0, 1, 2].flatMap(floor => (['hunter', 'warden'] as const).map(kind => [floor + 1, kind, floor] as const)))(
    'floor %i %s hurts a standing hero', (_label, kind, floor) => {
      const run = lone(floor, kind);
      const hp = run.player.hp;
      let warned = false;
      for (let i = 0; i < Math.round(12 / STEP) && run.player.hp === hp; i++) {
        run.enemies.enemies = run.enemies.enemies.filter(e => e.elite);
        stepRun(run, { x: 0, y: 0 }, STEP);
        warned ||= run.enemies.eliteWarnings.length > 0;
      }
      expect(warned).toBe(true);
      expect(run.player.hp).toBeLessThan(hp);
    });
});
