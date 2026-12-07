import type { Behaviour } from './behaviour';

/**
 * Summon card: on cooldown, deploys row.count units of its own archetype when an enemy
 * is within the run's seek radius and there is room under the caps (plan U9/KTD7).
 * No enemy or no room keeps the card ready without starting its cooldown (AS3).
 * The run owns placement, caps and unit statistics; this behaviour only asks.
 */
export const summon = (): Behaviour => (state, row, world, dt) => {
  state.wait = Math.max(0, state.wait - dt);
  if (row.cooldown !== undefined) state.redeployTotal = row.cooldown;
  state.redeployLeft = state.wait;
  if (state.wait > 0) return;
  const seek = world.summonSeek ?? 0;
  if (seek <= 0 || !world.nearest(world.hero, seek)) return;
  const room = world.summonRoom(state.card.id);
  if (room <= 0) return;
  const count = Math.min(row.count ?? 1, room);
  if (count <= 0) return;
  world.summon({ kind: state.card.id, count, damage: row.damage ?? 0, row });
  state.wait = row.cooldown ?? 0;
  state.redeployLeft = state.wait;
};
