// Persistent ground zones (plan U4/KTD3). stepZones ticks each due zone by building one
// speed-0 Shot and handing it to launch, so area damage has a single settlement point.
// Hero zones hurt enemies; fromEnemy zones hurt the hero through queueHeroHit. blockEnemyShot
// lets a hero wall eat enemy projectiles; reapZones clears expired or spent zones.
// Serves R1, R2, R9.
import type { Shot } from '../cards';
import type { EnemyShot } from '../enemies/ai';
import type { ActiveZone } from '../world/contracts';
import type { Run } from '../world/run';
import { launch } from './bullets';
import { EVT_BLOCK } from './events';
import { queueHeroHit } from './hero';

/** Float-comparison guard so a tick/expiry landing exactly on a step boundary is not lost to accumulator drift. */
const EPS = 1e-9;

/** Phase 4 (after launch, before contact hits): ticks every zone whose timer is due. */
export function stepZones(run: Run, dt: number): void {
  for (const z of run.zones) {
    z.timeLeft -= dt;
    z.tickLeft -= dt;
    if (z.tickLeft > EPS) continue;
    z.tickLeft += z.tickInterval;
    if (z.fromEnemy) {
      const p = run.player;
      if (z.damage > 0 && (p.x - z.x) ** 2 + (p.y - z.y) ** 2 <= z.radius * z.radius) {
        queueHeroHit(run, z.damage, z.castId === undefined ? 'enemy_zone' : (run.affixTable.some(a => a.id === z.cardId) || run.boss.cards.some(c => c.id === z.cardId)) ? 'boss_cut' : 'boss_hazard', 0, z.castId);
      }
      continue;
    }
    // A wall (damage 0) only blocks; it never fires a damage shot.
    if (z.damage <= 0) continue;
    const shot: Shot = {
      x: z.x, y: z.y,
      dx: z.aimX ?? 0, dy: z.aimY ?? 0,
      speed: 0, range: z.radius, damage: z.damage,
      pierce: 0, homing: false, source: z.source,
      slow: z.slow, slowFor: z.slowFor, goldPerHit: z.goldPerHit, purse: z.purse,
    };
    if (z.arc !== undefined) {
      shot.arc = z.arc;
      shot.dx = z.aimX ?? 1; shot.dy = z.aimY ?? 0;
    }
    launch(run, run.field, [shot]);
  }
}

/** Phase 2: a hero wall zone eats an enemy shot that enters its disc (s_wall). */
export function blockEnemyShot(run: Run, shot: EnemyShot): boolean {
  for (const z of run.zones) {
    if (z.fromEnemy || z.blockLeft === undefined || z.blockLeft <= 0) continue;
    if ((shot.x - z.x) ** 2 + (shot.y - z.y) ** 2 > z.radius * z.radius) continue;
    z.blockLeft -= 1;
    run.events.push(EVT_BLOCK, shot.x, shot.y, 0);
    return true;
  }
  return false;
}

/** Phase 5: removes zones whose time ran out or whose block budget is spent. */
export function reapZones(run: Run): void {
  const zones = run.zones;
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i]!;
    if (z.timeLeft <= EPS || z.blockLeft === 0) {
      zones[i] = zones[zones.length - 1]!;
      zones.pop();
    }
  }
}