// A standing paper note above the battle for the first-run guides. It never
// blocks the pointer and updates in place instead of adding and removing sheets.
import { at, el, label, paper } from '../paper';

export interface GuideStrip {
  readonly root: HTMLDivElement;
  /** Shows the line, or hides the strip when the text is empty. */
  update(text: string): void;
}

/** y=276 sits below the BOSS plate, the cut strip and the critical tag (plan KTD13). */
export function createGuideStrip(parent: Element): GuideStrip {
  const root = el('guide-strip', parent);
  at(root, 0, 0, 1600, 0);
  root.style.pointerEvents = 'none';
  const plate = paper(root, 480, 276, 640, 54, { lift: 8, jag: 1.6 });
  plate.box.style.display = 'none';
  const line = label(plate.face, '', 320, 13, 'serif s21', 'center');
  let shown = '';
  return {
    root,
    update(text) {
      if (text === shown) return;
      shown = text;
      line.textContent = text;
      plate.box.style.display = text ? '' : 'none';
    },
  };
}
