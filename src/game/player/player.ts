import type { Character } from '../../content';

/** The hero's position and current life. Combat writes hp through damage in U2. */
export interface Player {
  x: number;
  y: number;
  /** Velocity in logical pixels per second, used by the walking animation. */
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  /** Ready for the damage pipeline in U2; U1 has no hits yet. */
  shield: number;
  /** Shield cap granted by the loadout; shield never refills by itself. */
  maxShield: number;
  armor: number;
  speed: number;
  /** Chance to ignore a hit entirely, 0 to 1. */
  dodge: number;
  facing: number;
  /** Seconds remaining of post-hit invulnerability. */
  safeFor: number;
}

/** A normalized movement request; zero means stand still. */
export interface Move {
  /** Horizontal request; any nonzero vector is normalized by movePlayer. */
  x: number;
  /** Vertical request; screen coordinates use y down. */
  y: number;
}

/** Creates the selected stance at the world origin. */
export function createPlayer(character: Character): Player {
  return {
    x: 0, y: 0, vx: 0, vy: 0,
    hp: character.maxHp, maxHp: character.maxHp,
    shield: 0, maxShield: 0, armor: character.armor, speed: character.speed, dodge: 0,
    facing: 0, safeFor: 0,
  };
}

/**
 * Moves without a world boundary. Diagonal input is normalized so two keys
 * do not make the hero faster. Non-finite values are ignored defensively.
 * `speedScale` applies cut-card slows without rewriting `player.speed`.
 */
export function movePlayer(player: Player, move: Move, dt: number, speedScale = 1): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const dx = Number.isFinite(move.x) ? move.x : 0;
  const dy = Number.isFinite(move.y) ? move.y : 0;
  const length = Math.hypot(dx, dy);
  if (length <= 0.0001) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const scale = Number.isFinite(speedScale) ? Math.max(0, speedScale) : 1;
  const nx = dx / length, ny = dy / length;
  player.vx = nx * player.speed * scale;
  player.vy = ny * player.speed * scale;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.facing = Math.atan2(ny, nx);
}
