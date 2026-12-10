// Stance selection is the first real screen of a run. It only turns content
// rows into the existing paper sheet and reports the chosen card index.
import type { Character } from '../../content';
import { showSheet, type SheetPick } from './sheets';

/** Shows the two sword stances and resolves the selected character. */
export async function showStance(stage: HTMLElement, characters: readonly Character[]): Promise<Character> {
  const pick: SheetPick = await showSheet(stage, {
    title: '御剑者',
    subtitle: '选一种姿态开始这一局',
    cards: characters.map(c => ({ title: c.shortName, lines: c.lines, tag: c.tag, face: { kind: 'shape', shape: c.shape } })),
  });
  if (!('card' in pick)) throw new Error('stance sheet requires a card choice');
  const character = characters[pick.card];
  if (!character) throw new Error(`stance index ${pick.card} is out of range`);
  return character;
}
