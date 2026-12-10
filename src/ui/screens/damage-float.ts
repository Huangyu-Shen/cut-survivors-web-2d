// The in-battle damage ranking down the left of the screen. It never takes the
// mouse (walking toward the cursor keeps working under it) and reuses its rows,
// so a refresh only rewrites what changed.
import type { DamagePanelMode } from '../../core';
import type { DamagePanelLooks } from '../../content';
import { MID, BLUE, el, faceMark, type FaceMark } from '../paper';

export interface FloatRow {
  key: string;
  name: string;
  face: FaceMark;
  /** Share of all effective damage, 0..1. */
  share: number;
  /** The bar's length, 0..1 of the strongest row. */
  length: number;
  value: string;
  sealed: boolean;
  mark?: 'best' | 'worst';
}

export interface FloatView {
  mode: DamagePanelMode;
  /** How solid the backing is, 0..1; the words stay solid. */
  opacity: number;
  rows: readonly FloatRow[];
}

const HEADER = 24;
const MARKS = { best: '强', worst: '弱' } as const;

interface Row { node: HTMLDivElement; name: HTMLElement; bar: HTMLElement; fill: HTMLElement; percent: HTMLElement; value: HTMLElement; tag: HTMLElement }

export function makeDamageFloat(parent: Element, looks: DamagePanelLooks): { root: HTMLDivElement; update(view: FloatView): void } {
  const root = el('dmg-float', parent);
  const backing = el('dmg-back', root);
  el('dmg-head', root, '伤害 · Tab');
  const rows = new Map<string, Row>();

  function build(row: FloatRow): Row {
    const node = el('dmg-row', root);
    const icon = el('dmg-icon', node);
    faceMark(icon, row.face, 0, 0, 8, row.sealed ? MID : BLUE, 2);
    const name = el('dmg-name', node), bar = el('dmg-bar', node), fill = document.createElement('i');
    bar.append(fill);
    return { node, name, bar, fill, percent: el('dmg-percent num', node), value: el('dmg-value num', node), tag: el('dmg-tag', node) };
  }

  const text = (node: HTMLElement, value: string) => { if (node.textContent !== value) node.textContent = value; };

  return {
    root,
    update(view) {
      const hidden = view.mode === 'hidden' || view.rows.length === 0;
      root.style.display = hidden ? 'none' : '';
      if (hidden) return;
      const width = { icons: looks.width_icons, names: looks.width_names, values: looks.width_values, hidden: 0 }[view.mode];
      const height = Math.min(looks.row_max, (looks.bottom - looks.top - HEADER) / view.rows.length);
      root.dataset.mode = view.mode;
      Object.assign(root.style, { left: `${looks.x}px`, top: `${looks.top}px`, width: `${width}px`, height: `${HEADER + height * view.rows.length}px` });
      backing.style.opacity = String(view.opacity);
      const live = new Set(view.rows.map(row => row.key));
      for (const [key, row] of rows) if (!live.has(key)) { row.node.remove(); rows.delete(key); }
      view.rows.forEach((data, i) => {
        let row = rows.get(data.key);
        if (!row) { row = build(data); rows.set(data.key, row); }
        row.node.style.height = `${height}px`;
        row.node.style.transform = `translateY(${HEADER + height * i}px)`;
        row.node.dataset.mark = data.mark ?? '';
        row.node.dataset.sealed = String(data.sealed);
        text(row.name, data.name);
        row.fill.style.transform = `scaleX(${data.length})`;
        text(row.percent, `${Math.round(data.share * 100)}%`);
        text(row.value, data.value);
        text(row.tag, data.mark ? MARKS[data.mark] : '');
      });
    },
  };
}
