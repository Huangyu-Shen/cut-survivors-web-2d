// Builds summon spawn requests from a card row (plan U9). Card deployment, p_leftover
// credits and split children all go through this one constructor, so inherited stats,
// the duration bonus and the battle caps live in one place. Serves R7, R8, R9.
import type { Row } from '../../content';
import type { SpawnOwner, SummonSpawnRequest } from '../combat/spawns';
import type { Run } from '../world/run';

/** One landing position and facing for a summon request. */
export interface SummonPoint { x: number; y: number; facing: number }

/** Fields a caller may override (split children shrink their parent's numbers). */
export interface SummonOverrides {
  owner?: SpawnOwner;
  hp?: number;
  armor?: number;
  speed?: number;
  maxTime?: number;
  damage?: number;
  radius?: number;
  splitDone?: boolean;
}

/**
 * Turns one row and a list of landing points into summon spawn requests.
 * `inheritPercent` rows (s_hero) take their HP, armour and speed from the player.
 */
export function summonRequests(
  run: Run,
  cardId: string,
  source: number,
  row: Row,
  points: readonly SummonPoint[],
  overrides: SummonOverrides = {},
): SummonSpawnRequest[] {
  const tuning = run.summonTuning;
  if (!tuning || points.length === 0) return [];
  const inherit = row.inheritPercent;
  const hp = overrides.hp ?? (inherit !== undefined ? run.player.maxHp * inherit : tuning.defaultHp);
  const armor = overrides.armor ?? (inherit !== undefined ? run.player.armor * inherit : 0);
  const speed = overrides.speed ?? (inherit !== undefined ? run.player.speed * inherit : row.moveSpeed ?? row.speed ?? 0);
  const maxTime = overrides.maxTime ?? row.duration! * (1 + run.bonuses.durationBonus);
  const damage = overrides.damage ?? row.damage!;
  const radius = overrides.radius ?? tuning.defaultRadius;
  return points.map(point => ({
    kind: 'summon',
    owner: overrides.owner ?? 'hero',
    cardId,
    source,
    x: point.x,
    y: point.y,
    facing: point.facing,
    hp,
    radius,
    maxTime,
    damage,
    speed,
    armor,
    row,
    splitDone: overrides.splitDone,
  }));
}
