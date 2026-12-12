// 剪卡（Card Sealing）core logic.
// Cutting a candidate card removes it from the pool for good and hands the player its two
// affixes: one of them (or a held scrap) is pasted onto a card the player already holds.
import type { Affix, Card, CutTuning, School } from '../../content';
import type { Run } from '../world/run';
import { attachRefusal } from '../cards/affixes';
import type { CardState } from '../cards/behaviour';
import { EVT_PASTE } from '../combat/events';

/** 剪卡记录的唯一写入口：每次剪卡恰好一条。 */
function recordCut(run: Run, cardId: string, school: School): number {
  return run.telemetry.cutsHistory.push({
    cardId,
    school,
    layerIndex: run.layerIndex,
    levelAtCut: run.level,
  }) - 1;
}

/** Why a candidate cannot be cut right now. */
export type CutRefusal = 'boss' | 'sealed' | 'held' | 'once';

/** Cuts a candidate: it leaves the pool, and the player is offered its affixes plus the held scraps. */
export function cutCandidate(run: Run, card: Card): { offered: readonly Affix[] } | CutRefusal {
  if (!canSealDuringBoss(run)) return 'boss';
  if (alreadySealed(run, card.id)) return 'sealed';
  if (run.cardStates.some(state => state.card.id === card.id)) return 'held';
  if (run.cutOffer) return 'once';
  const own = card.affixes.flatMap(id => run.affixTable.filter(a => a.id === id));
  const offered = [...own, ...run.scraps];
  run.cards.sealed.push(card.id);
  run.cutOffer = { cardId: card.id, ownCount: own.length, affixes: offered, historyIndex: recordCut(run, card.id, card.school) };
  return { offered };
}

/** A card the affix can go onto, and which affixes would have to make room (empty when a slot is free). */
export interface PasteTarget {
  cardId: string;
  replaceable: readonly Affix[];
}

/** The held cards `affix` can be pasted onto; incompatible cards are left out. */
export function pasteTargets(run: Run, affix: Affix, slots: number = run.cutTuning?.affixSlots ?? 0): PasteTarget[] {
  const out: PasteTarget[] = [];
  for (const state of run.cardStates) {
    const current = state.affixes ?? [];
    if (!affix.templates.includes(state.card.template) || current.some(a => a.id === affix.id)) continue;
    if (current.length < slots && attachRefusal(state.card, current, affix) === null) {
      out.push({ cardId: state.card.id, replaceable: [] });
      continue;
    }
    const replaceable = current.filter(c => {
      const rest = current.filter(a => a !== c);
      return rest.length < slots && attachRefusal(state.card, rest, affix) === null;
    });
    if (replaceable.length > 0) out.push({ cardId: state.card.id, replaceable });
  }
  return out;
}

/** Why a paste was refused. */
export type PasteRefusal = 'no_cut' | 'pasted' | 'not_offered' | 'no_card' | 'incompatible' | 'needs_replace';

/**
 * Pastes one of the offered affixes onto a held card. When the card cannot take it as it is,
 * `replaceId` names the affix to push off; that one becomes a scrap. One paste per cut: undo first to paste again.
 */
export function pasteAffix(run: Run, affixId: string, cardId: string, replaceId?: string): PasteRefusal | null {
  const offer = run.cutOffer;
  if (!offer) return 'no_cut';
  if (run.pasteUndo) return 'pasted';
  const at = offer.affixes.findIndex(a => a.id === affixId);
  if (at < 0) return 'not_offered';
  const affix = offer.affixes[at]!;
  const state: CardState | undefined = run.cardStates.find(s => s.card.id === cardId);
  if (!state) return 'no_card';
  const target = pasteTargets(run, affix).find(t => t.cardId === cardId);
  if (!target) return 'incompatible';
  const pushed = replaceId === undefined ? undefined : target.replaceable.find(a => a.id === replaceId);
  if (target.replaceable.length > 0 && !pushed) return 'needs_replace';
  const current = state.affixes ?? [];
  run.pasteUndo = { cardId, affixesBefore: [...current], scrapsBefore: [...run.scraps], takenBefore: run.taken.length };
  state.affixes = [...current.filter(a => a !== pushed), affix];
  // A scrap is used up when it is pasted; the cut card's own affix never was a scrap.
  if (at >= offer.ownCount) run.scraps.splice(run.scraps.indexOf(affix), 1);
  else if (!run.taken.some(t => t.affixId === affix.id)) run.taken.push({ affixId: affix.id, cardId: offer.cardId });
  if (pushed) {
    run.scraps.push(pushed);
    const cap = run.cutTuning?.scrapCap ?? 0;
    while (run.scraps.length > cap) run.scraps.shift();
  }
  const line = run.telemetry.cutsHistory[offer.historyIndex];
  if (line) { line.affixId = affix.id; line.targetId = cardId; }
  run.events.push(EVT_PASTE, run.player.x, run.player.y, run.cardStates.indexOf(state));
  return null;
}

/** Takes the last paste back: the card, the scraps and the held affixes are as they were. The cut itself stays. */
export function undoPaste(run: Run): boolean {
  const undo = run.pasteUndo;
  if (!undo) return false;
  const state = run.cardStates.find(s => s.card.id === undo.cardId);
  if (state) state.affixes = undo.affixesBefore;
  run.scraps = [...undo.scrapsBefore];
  run.taken.length = undo.takenBefore;
  run.pasteUndo = null;
  const line = run.cutOffer ? run.telemetry.cutsHistory[run.cutOffer.historyIndex] : undefined;
  if (line) { delete line.affixId; delete line.targetId; }
  return true;
}

/** Ends a choice: the cut offer and the undo are dropped, and the next choice may cut again. */
export function finishChoice(run: Run): void {
  run.cutOffer = null;
  run.pasteUndo = null;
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

/** The affixes the BOSS has learned: the ones the player took, oldest first. */
export function bossCutMoves(run: Run, maxCutsInBoss = run.cutTuning?.maxCutsInBoss ?? run.taken.length): string[] {
  return run.taken.slice(0, maxCutsInBoss).map(t => t.affixId);
}

/** An elite learns only the affixes taken most recently. */
export function eliteCutMoves(run: Run, maxRecent = run.cutTuning?.eliteRecent ?? 2): string[] {
  return run.taken.slice(-maxRecent).map(t => t.affixId);
}
