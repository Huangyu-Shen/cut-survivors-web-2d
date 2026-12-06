// Cut-card moves synthesized for BOSS and elite enemies.
// Card.boss.prototype maps each card to one of seven behavior prototypes:
// projectile / aoe / dash / summon / zone / debuff / trigger.
// Each prototype corresponds to one BOSS/elite attack shape; scale is the
// numeric factor applied (attenuation for duplicate prototypes, or 0.3 for elites).
import type { Run } from '../world/run';
import type { Card, Prototype, Row } from '../../content';
import { prototypeAttenuation, ELITE_MOVE_SCALE, bossCutMoves, eliteCutMoves } from './cut';

/** One cut-card move descriptor. Caller (integration layer) turns scale + prototype into actual geometry/behavior. */
export interface CutMove {
  cardId: string;
  prototype: Prototype;
  params: Row;
  scale: number;
  who: 'boss' | 'elite';
}

/** Build BOSS move set from run.sealed. Max absorbs 5 cut cards. */
export function buildBossMoveSet(
  run: Run,
  book: readonly Card[],
  ownedLevels?: ReadonlyMap<string, number>,
): CutMove[] {
  const card = (id: string) => book.find(c => c.id === id);
  const cuts = bossCutMoves(run, 5);

  // Count per prototype to compute same-prototype attenuation.
  const counts: Record<string, number> = {};
  const out: CutMove[] = [];

  for (const id of cuts) {
    const c = card(id);
    if (!c) continue;
    const proto = c.boss.prototype;
    const count = counts[proto] ?? 0;
    counts[proto] = count + 1;
    const scale = prototypeAttenuation(count);
    const lv = ownedLevels?.get(id) ?? 1;
    const row = c.levels[Math.min(lv - 1, c.levels.length - 1)]!;
    out.push({ cardId: id, prototype: proto, params: { ...row }, scale, who: 'boss' });
  }
  return out;
}

/** Build elite move set from run.sealed. Absorbs most recent 2 cuts, all ×0.3. */
export function buildEliteMoveSet(
  run: Run,
  book: readonly Card[],
): CutMove[] {
  const card = (id: string) => book.find(c => c.id === id);
  const cuts = eliteCutMoves(run, 2);

  // Same-prototype attenuation also applies to elites before the global ×0.3.
  const counts: Record<string, number> = {};
  const out: CutMove[] = [];
  for (const id of cuts) {
    const c = card(id);
    if (!c) continue;
    const proto = c.boss.prototype;
    const count = counts[proto] ?? 0;
    counts[proto] = count + 1;
    // Base attenuation (floor 0.15) × elite scale 0.3, floored at a safe minimum.
    const scale = Math.max(0.05, prototypeAttenuation(count) * ELITE_MOVE_SCALE);
    const row = c.levels[0]!;
    out.push({ cardId: id, prototype: proto, params: { ...row }, scale, who: 'elite' });
  }
  return out;
}
