// A tabbed page of charts, used by the run's chart page and, inside it, by the
// damage page's extra views (plan 0.1.6 U3).
import { chartSvg, type ChartSpec } from '../charts/charts';
import { BLUE, at, button, el, label, paper } from '../paper';
import { panel } from './panels';

/** One tab: one chart, or two side by side or stacked. */
export interface ChartTab {
  name: string;
  layout: 'row' | 'column';
  charts: readonly ChartSpec[];
}

/** Draws a tab's charts into a box of the given size. */
export function drawCharts(body: HTMLElement, tab: ChartTab, width: number, height: number): void {
  const count = Math.max(1, tab.charts.length);
  const w = tab.layout === 'row' ? width / count : width;
  const h = tab.layout === 'column' ? height / count : height;
  tab.charts.forEach((spec, i) => {
    const holder = at(el('', body), tab.layout === 'row' ? i * w : 0, tab.layout === 'column' ? i * h : 0, w, h);
    // The paper ignores the pointer; hovering a chart must not.
    holder.style.pointerEvents = 'auto';
    holder.append(chartSvg(spec, w - 16, h - 8));
  });
}

/** A row of tab buttons; calls `pick` with the chosen index, and once at the start. */
export function tabRow(parent: HTMLElement, names: readonly string[], x: number, y: number, width: number, pick: (index: number) => void): void {
  const row = at(el('', parent), 0, 0);
  const select = (chosen: number): void => {
    row.replaceChildren();
    names.forEach((name, i) => {
      const node = button(row, x + i * (width + 12), y, width, 48);
      node.setAttribute('aria-pressed', String(i === chosen));
      label(paper(node, 0, 0, width, 48, { color: i === chosen ? BLUE : '#FBF7EC', lift: 3 }).face, name, width / 2, 11, `serif s18${i === chosen ? ' light' : ''}`, 'center');
      node.onclick = () => select(i);
    });
    pick(chosen);
  };
  select(0);
}

/** The run's chart page; resolves when it is closed. */
export async function showCharts(stage: HTMLElement, tabs: readonly ChartTab[]): Promise<void> {
  const { layer, done } = await panel(stage, '数据图表');
  const face = paper(layer, 50, 224, 1500, 646, { lift: 12, jag: 2 }).face;
  const body = at(el('', face), 0, 0);
  tabRow(layer, tabs.map(tab => tab.name), 60, 158, 150, index => {
    body.replaceChildren();
    const tab = tabs[index];
    if (tab) drawCharts(at(el('', body), 20, 16), tab, 1460, 614);
  });
  return done;
}
