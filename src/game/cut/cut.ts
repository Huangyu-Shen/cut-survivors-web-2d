// 剪卡（Card Sealing）core logic.
// 剪卡把一张卡从卡池中移除（玩家不再抽到/买到），并按规则给 BOSS 和精英使用。
import type { Card, CutTuning, School } from '../../content';
import { grantEssence, type Run } from '../world/run';

/** 剪卡记录的唯一写入口：每次剪卡恰好一条（plan U7/KTD8）。 */
function recordCut(run: Run, cardId: string, school: School, owned: boolean): void {
  run.telemetry.cutsHistory.push({
    cardId,
    school,
    layerIndex: run.layerIndex,
    levelAtCut: run.level,
    owned,
  });
}

/** 流派依次取自卡状态、本局卡表、角色流派，兼容无卡表夹具（plan U7/KTD8）。 */
function schoolOf(run: Run, cardId: string): School {
  const held = new Map(run.cardStates.map(state => [state.card.id, state.card.school]));
  const book = new Map(run.boss.cards.map(card => [card.id, card.school]));
  return held.get(cardId) ?? book.get(cardId) ?? run.character.school;
}

/** 剪已持有卡（攻击槽满强制时）：零收益。 */
export function sealOwnedCard(run: Run, cardId: string): void {
  const idx = run.cards.owned.indexOf(cardId);
  if (idx >= 0) run.cards.owned.splice(idx, 1);
  run.cards.sealed.push(cardId);
  recordCut(run, cardId, schoolOf(run, cardId), true);
}

/** 剪未持有卡 → 玩家获得金币 + 流派精华（数值从数据表读取）。 */
export function sealUnownedCard(
  run: Run,
  card: Card,
  tuning: Pick<CutTuning, 'unownedGold' | 'unownedEssence'> | null = run.cutTuning,
): { gold: number; essence: number; school: string } {
  const gold = tuning?.unownedGold ?? 0;
  const essence = tuning?.unownedEssence ?? 0;
  run.gold += gold;
  run.cards.sealed.push(card.id);
  const school = essence > 0 ? grantEssence(run, card.school, essence) : card.school;
  recordCut(run, card.id, card.school, false);
  return { gold, essence, school };
}

/** 剩余剪卡次数（当前层）。剪卡跨层保留 → 累计扣减。 */
export function remainingCuts(run: Run, cutsPerLayer: readonly number[] | undefined = run.cutTuning?.cutsPerLayer): number {
  if (!cutsPerLayer || cutsPerLayer.length === 0) return 0;
  const given = cutsPerLayer.slice(0, run.layerIndex + 1).reduce((sum, n) => sum + n, 0);
  return Math.max(0, given - run.cards.sealed.length);
}

/** BOSS 战中禁止剪卡：phase === 'boss' 时返回 false。 */
export function canSealDuringBoss(run: Run): boolean {
  return run.phase !== 'boss';
}

/** 预检查：卡是否已被剪过（不能重复）。 */
export function alreadySealed(run: Run, cardId: string): boolean {
  return run.cards.sealed.includes(cardId);
}

/** Same-prototype attenuation factor: attenuation^count clamped at floor. */
export function prototypeAttenuation(
  countInPrototype: number,
  attenuation = 0.6,
  floor = 0.15,
): number {
  if (countInPrototype <= 0) return 1.0;
  return Math.max(floor, Math.pow(attenuation, countInPrototype));
}

/** BOSS 吸收的被剪卡 id 列表。 */
export function bossCutMoves(run: Run, maxCutsInBoss = run.cutTuning?.maxCutsInBoss ?? run.cards.sealed.length): string[] {
  return run.cards.sealed.slice(0, maxCutsInBoss);
}

/** 精英招式 = 最近被剪的几张卡。 */
export function eliteCutMoves(run: Run, maxRecent = run.cutTuning?.eliteRecent ?? 2): string[] {
  return run.cards.sealed.slice(-maxRecent);
}
