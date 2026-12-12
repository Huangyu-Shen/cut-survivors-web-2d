// Shared settlement math for BOSS cut actions (P1-1 review). The offer copy in
// app/offers and the real settlement (cutexec/fight) must convert the same way,
// or the copy drifts from what the game actually applies; every conversion lives
// here once. No gameplay literals: each input comes from compiled action data,
// run tuning or the caster body.
import type { Run } from '../world/run';
import { currentLayer } from '../world/run';
import { baseDamageScale } from '../difficulty';

/** Settled damage: action damage × a damage factor. The copy shown to the player passes the floor's base factor (`baseDamageScale`); the real settlement passes the same with the hidden adjustment on top (`moveDamageScale`). */
export function settledDamage(baseDamage: number, damageScale: number): number {
  return baseDamage * damageScale;
}

/** Settled summon HP: action HP × the boss summon HP column clamped to the layer. */
export function settledSummonHp(baseHp: number, hpByLayer: readonly number[], layerIndex: number): number {
  const index = Math.max(0, Math.min(hpByLayer.length - 1, layerIndex));
  return baseHp * (hpByLayer[index] ?? 1);
}

/** Settled dash corridor: the wider of action half-width and caster body edge
 *  (KTD11), plus the full width the copy prints. */
export function settledDashWidth(actionHalfWidth: number, casterRadius: number): { halfWidth: number; width: number } {
  const halfWidth = Math.max(actionHalfWidth, casterRadius);
  return { halfWidth, width: halfWidth * 2 };
}

/** The layer context a cut settles in. The codex has no run and shows base values. */
export interface CutScale {
  damageScale: number;
  summonHpByLayer: readonly number[];
  layerIndex: number;
  casterRadius: number;
}

/** Reads the settlement context of one run. The caster of cut actions is the BOSS. */
export function cutScale(run: Run): CutScale {
  const layer = currentLayer(run);
  const boss = run.enemies.enemies.find(e => e.boss === true);
  const def = run.boss.defs.find(d => d.layer === layer.id);
  return {
    damageScale: baseDamageScale(run),
    summonHpByLayer: run.bossSummonTuning?.hpByLayer ?? [],
    layerIndex: run.layerIndex,
    casterRadius: boss?.radius ?? def?.radius ?? 0,
  };
}
