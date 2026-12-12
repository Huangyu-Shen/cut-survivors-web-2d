// After a cut: the affixes the cut card gave (and any scraps) are laid out as paper strips,
// each with the cards it can be pasted onto. Pick one card to paste; a full card asks which
// affix to push off. Same paper look as the other sheets.
import { BLUE, at, button, el, faceMark, label, paper, sheet, tape, type FaceMark } from '../paper';
import { dropIn, lay, move, slideDown, slideUp } from '../motion';

export interface PasteTargetView {
  cardId: string;
  name: string;
  face: FaceMark;
  /** What the card already carries, by name. */
  has: readonly string[];
  /** Affixes that would have to make room; empty when a slot is free. */
  replace: readonly { id: string; name: string }[];
}
export interface PasteAffixView {
  id: string;
  name: string;
  text: string;
  /** A scrap kept from an earlier paste rather than one of the cut card's own affixes. */
  scrap: boolean;
  /** At most three; the first is the recommended one. */
  targets: readonly PasteTargetView[];
}
export interface PasteView {
  /** The cut card's name. */
  cutName: string;
  affixes: readonly PasteAffixView[];
}
/** The pasted affix, the card, and (when the card was full) the affix pushed off; null when the player lets it go. */
export type PasteChoice = { affixId: string; cardId: string; replaceId?: string } | null;

/** Shows the paste step and resolves with what the player chose, as the sheet starts leaving. */
export async function showPaste(stage: HTMLElement, view: PasteView): Promise<PasteChoice> {
  const { screen, layer } = await sheet(stage);
  return new Promise(resolve => {
    const head = at(el('', layer), 0, 0);
    const strip = paper(head, 250, 50, 1100, 130, { lift: 10, jag: 2 });
    tape(head, 300, 52, 120, -0.35);
    tape(head, 1306, 54, 120, 0.32);
    label(strip.face, '把词条贴到一张卡上', 550, 12, 'serif s58', 'center');
    label(strip.face, `剪掉了「${view.cutName}」，选一个词条贴到你已有的卡上`, 550, 92, 'mid s18', 'center');
    void dropIn(head, 100);

    let busy = false;
    let ask: HTMLElement | undefined;
    const finish = async (choice: PasteChoice) => {
      if (busy) return;
      busy = true;
      resolve(choice);
      await slideDown(screen);
      screen.remove();
    };
    const columns = view.affixes.length, cw = columns > 3 ? 300 : 340, gap = 40, x0 = 800 - (columns * (cw + gap) - gap) / 2;
    view.affixes.forEach((affix, i) => {
      const x = x0 + i * (cw + gap);
      const f = paper(layer, x, 220, cw, 560, { lift: 12, jag: 2, rotate: ((i % 3) - 1) * 0.012 }).face;
      el('dashed', f);
      label(f, affix.scrap ? '碎纸' : '剪下的词条', cw / 2, 20, 'serif mid s18', 'center');
      label(f, affix.name, cw / 2, 52, 'serif s46', 'center');
      const text = at(el('t wrap s18', f, affix.text), 24, 124, cw - 48, 90);
      text.style.overflow = 'hidden';
      if (affix.targets.length === 0) label(f, '没有能贴的卡', cw / 2, 300, 'mid s18', 'center');
      affix.targets.forEach((target, k) => {
        const y = 232 + k * 106;
        const node = button(f, 20, y, cw - 40, 96);
        const row = paper(node, 0, 0, cw - 40, 96, { lift: 4, jag: 1.4, color: k === 0 ? '#F4E7B8' : undefined });
        faceMark(row.face, target.face, 42, 48, 20, BLUE, 3);
        label(row.face, target.name, 80, 12, 'serif s21');
        label(row.face, target.has.length > 0 ? `已带：${target.has.join('、')}` : '还没有词条', 80, 46, 'mid s16');
        if (target.replace.length > 0) label(row.face, '要顶掉一个', 80, 68, 'red s16');
        else if (k === 0) label(row.face, '推荐', cw - 40 - 18, 8, 'red s16', 'right');
        node.onclick = () => {
          if (busy) return;
          if (target.replace.length === 0) void finish({ affixId: affix.id, cardId: target.cardId });
          else replaceAsk(affix, target);
        };
      });
      void lay(f.parentElement!, 200 + i * 90);
    });
    const skip = button(layer, 650, 810, 300, 56);
    label(paper(skip, 0, 0, 300, 56, { lift: 6 }).face, '都不贴', 150, 14, 'serif s21', 'center');
    skip.onclick = () => void finish(null);

    function replaceAsk(affix: PasteAffixView, target: PasteTargetView) {
      ask?.remove();
      ask = at(el('', layer), 0, 0);
      const veil = at(el('veil', ask), -900, -450, 3400, 2250);
      veil.onclick = () => ask?.remove();
      const h = 150 + target.replace.length * 70;
      const note = paper(ask, 500, 450 - h / 2, 600, h, { lift: 18, jag: 2.2 });
      tape(ask, 800, 450 - h / 2 + 2, 150, -0.03);
      label(note.face, `「${target.name}」已经满了`, 300, 20, 'serif s32', 'center');
      label(note.face, `贴上「${affix.name}」，要顶掉哪一个？顶掉的会变成碎纸。`, 300, 70, 's16', 'center');
      target.replace.forEach((old, k) => {
        const node = button(ask!, 560, 450 - h / 2 + 116 + k * 70, 480, 58);
        label(paper(node, 0, 0, 480, 58, { color: '#D8381F' }).face, `顶掉「${old.name}」`, 240, 15, 'serif s21 light', 'center');
        node.onclick = () => void finish({ affixId: affix.id, cardId: target.cardId, replaceId: old.id });
      });
      void move(note.box, [{ opacity: 0 }, { opacity: 1 }], 160);
    }
    void slideUp(screen);
  });
}
