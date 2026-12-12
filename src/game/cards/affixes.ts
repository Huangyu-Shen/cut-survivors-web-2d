// Pasting affixes onto a card (plan U2). An affix never rewrites the card's data rows:
// it is applied on top of the row the card reads each step, so removing it restores the
// card exactly. The affix table is injected by the caller; this module reads no content values.
import type { Affix, Card, Row } from '../../content';
import type { CardState } from './behaviour';

/** `row` with every affix patch applied in order; the same row object when nothing is pasted. */
export function applyAffixes(row: Row, affixes: readonly Affix[] | undefined): Row {
  if (!affixes || affixes.length === 0) return row;
  const out: Record<string, number> = { ...row };
  for (const affix of affixes) {
    for (const [field, patch] of Object.entries(affix.row)) {
      if (patch.set !== undefined) out[field] = patch.set;
      else if (patch.add !== undefined) out[field] = (out[field] ?? 0) + patch.add;
      else if (patch.ofDamage !== undefined) out[field] = (out.damage ?? 0) * patch.ofDamage;
    }
  }
  return out;
}

/** Why an affix cannot be pasted, or null when it can. */
export type AttachRefusal = 'template' | 'category' | 'excluded' | 'duplicate';

/** Whether `next` can join `current` on `card`; the first reason it cannot, or null. */
export function attachRefusal(card: Card, current: readonly Affix[], next: Affix): AttachRefusal | null {
  if (!next.templates.includes(card.template)) return 'template';
  if (current.some(a => a.id === next.id)) return 'duplicate';
  if (current.some(a => a.category === next.category)) return 'category';
  if (current.some(a => a.excludes.includes(next.id) || next.excludes.includes(a.id))) return 'excluded';
  return null;
}

/** Pastes `affix` onto the card; returns the refusal, or null when it was pasted. */
export function attachAffix(state: CardState, affix: Affix): AttachRefusal | null {
  const refusal = attachRefusal(state.card, state.affixes ?? [], affix);
  if (refusal) return refusal;
  state.affixes = [...(state.affixes ?? []), affix];
  return null;
}

/** Takes an affix off the card; true when it was there. */
export function detachAffix(state: CardState, affixId: string): boolean {
  const before = state.affixes ?? [];
  const after = before.filter(a => a.id !== affixId);
  if (after.length === before.length) return false;
  state.affixes = after;
  return true;
}
