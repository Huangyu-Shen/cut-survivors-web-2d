// The other full screens, all from one layout: a title strip, paper cards to
// pick, rows of results and buttons. Stance choice, merchant, pause and
// settlement are made from it. Also the short announcement over the battle.
import { BLUE, INK, RED, at, button, el, faceMark, label, paper, sheet, tape, type FaceMark } from '../paper';
import { dropIn, lay, move, slap, slideDown, slideUp } from '../motion';

export interface SheetCard {
  title: string; lines: readonly string[]; tag: string;
  /** The card's own mark, or a plain shape for non-card offers (plan U11). */
  face: FaceMark;
  disabled?: boolean;
}
export interface SheetView {
  title: string; subtitle: string;
  /** Up to five; the fifth makes them narrower. */
  cards?: readonly SheetCard[];
  /** Name and value rows, for results. */
  rows?: readonly (readonly [string, string])[];
  /** The first is the main one. */
  buttons?: readonly string[];
  /** Per-button grey-out flags, aligned with `buttons` (e.g. a page that cannot turn). */
  disabledButtons?: readonly boolean[];
}
export type SheetPick = { card: number } | { button: number };

/** Shows a sheet and resolves with what was clicked, as the sheet starts leaving. */
export async function showSheet(stage: HTMLElement, view: SheetView): Promise<SheetPick> {
  const { screen, layer } = await sheet(stage);
  return new Promise(resolve => {
    const head = at(el('', layer), 0, 0);
    const strip = paper(head, 250, 50, 1100, 130, { lift: 10, jag: 2 });
    tape(head, 300, 52, 120, -0.35);
    tape(head, 1306, 54, 120, 0.32);
    label(strip.face, view.title, 550, 12, 'serif s58', 'center');
    label(strip.face, view.subtitle, 550, 92, 'mid s18', 'center');
    void dropIn(head, 100);

    let busy = false;
    const done = async (pick: SheetPick, node: HTMLElement) => {
      if (busy) return;
      busy = true;
      await move(node, [{ scale: 1 }, { scale: 0.95, offset: 0.4 }, { scale: 1.04 }], 220);
      // The pick resolves as the last paper starts leaving (P2-2), so the caller's
      // curtain release fades in the same 380ms window as this slide-down.
      resolve(pick);
      await slideDown(screen);
      screen.remove();
    };
    const cards = view.cards ?? [], cw = cards.length > 4 ? 276 : 340, gap = cards.length > 4 ? 24 : cards.length > 3 ? 36 : 60, x0 = 800 - (cards.length * (cw + gap) - gap) / 2;
    cards.forEach((card, i) => {
      const node = button(layer, x0 + i * (cw + gap), 236, cw, 500);
      node.disabled = card.disabled ?? false;
      const f = paper(node, 0, 0, cw, 500, { lift: 12, jag: 2 }).face;
      el('dashed', f);
      faceMark(f, card.face, cw / 2, 116, 46, BLUE, 8, ((i % 3) - 1) * 0.1).classList.add('breathe');
      label(f, card.title, cw / 2, 206, 'serif s46', 'center');
      const body = at(el('', f), 26, 268, cw - 52, 140);
      Object.assign(body.style, { display: 'flex', flexDirection: 'column', gap: '8px', overflow: 'hidden' });
      const lineNodes = card.lines.map(line => el('t wrap s18', body, line));
      let size = 18;
      while (body.scrollHeight > 140 && size > 11) {
        size -= 1;
        for (const n of lineNodes) n.style.fontSize = `${size}px`;
      }
      const tag = paper(f, 60, 418, cw - 120, 52, { color: INK, lift: 3 });
      label(tag.face, card.tag, (cw - 120) / 2, 12, 'serif light s21', 'center');
      node.onclick = () => void done({ card: i }, node);
      void lay(node, 220 + i * 90);
    });
    if (view.rows) {
      // Row values may carry `\n`; each row grows to its line count so the sheet
      // height (and the space above the buttons) stays correct (plan U5).
      const heights = view.rows.map(([, value]) => Math.max(44, value.split('\n').length * 22 + 22));
      const height = heights.reduce((sum, row) => sum + row, 0) + 48;
      const results = paper(layer, 380, 214, 840, height, { lift: 12, jag: 2 });
      let y = 30;
      view.rows.forEach(([name, value], i) => {
        label(results.face, name, 48, y, 'serif mid s18');
        const valueNode = label(results.face, value, 792, y, 's18', 'right');
        valueNode.style.whiteSpace = 'pre-line';
        valueNode.style.lineHeight = '22px';
        valueNode.style.textAlign = 'right';
        // A wrapped value keeps its right edge on the paper's value column and
        // grows leftwards over the row instead of shrinking to a 48px sliver (plan U5).
        valueNode.style.width = '560px';
        y += heights[i]!;
      });
      void lay(results.box, 220);
    }
    const buttons = view.buttons ?? [], bw = 260, bx = 800 - (buttons.length * (bw + 40) - 40) / 2;
    buttons.forEach((text, i) => {
      const node = button(layer, bx + i * (bw + 40), 780, bw, 64);
      node.disabled = view.disabledButtons?.[i] ?? false;
      label(paper(node, 0, 0, bw, 64, { color: i === 0 ? RED : '#FBF7EC' }).face, text, bw / 2, 18, `serif s21 ${i === 0 ? 'light' : ''}`, 'center');
      node.onclick = () => void done({ button: i }, node);
      void lay(node, 480 + i * 70);
    });
    void slideUp(screen);
  });
}

/** A short announcement over the battle; it leaves by itself. */
export async function banner(stage: HTMLElement, title: string, note: string, danger = false): Promise<void> {
  const node = at(el('', stage), 0, 0, 1600, 0);
  node.style.transformOrigin = '800px 250px';
  const plate = paper(node, 480, 200, 640, 108, { color: danger ? RED : INK, lift: 12, jag: 2.4 });
  tape(node, 800, 202, 130, -0.02);
  label(plate.face, title, 320, 16, 'serif light s32', 'center').style.letterSpacing = '4px';
  label(plate.face, note, 320, 68, 'light s18', 'center');
  await slap(node);
  await move(node, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'none', offset: 0.85 }, { opacity: 0, transform: 'translateY(-60px)' }], 2400, 'ease-in');
  node.remove();
}
