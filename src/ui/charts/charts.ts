// Hand-drawn SVG charts (plan 0.1.6 U3/KTD6). Plain data in, one <svg> out: no
// rules, no library, nothing fetched. Marks stay straight-edged so values read
// true; every series is named in text, never by colour alone.
import { CARD, INK, MID } from '../../core';

export interface Slice { name: string; value: number; color: string }
export interface Series { name: string; values: readonly number[]; color: string }
/** A moment worth marking on a time axis. */
export interface Mark { t: number; label: string }

export type ChartSpec =
  | { kind: 'donut'; title: string; slices: readonly Slice[] }
  /** Horizontal bars, one per row. */
  | { kind: 'bars'; title: string; rows: readonly Slice[] }
  /** Columns grouped by label, one colour per series. */
  | { kind: 'columns'; title: string; labels: readonly string[]; series: readonly Series[]; marks?: readonly Mark[]; secondsPerColumn?: number }
  /** Series over game seconds; `x` is shared. */
  | { kind: 'lines'; title: string; x: readonly number[]; series: readonly Series[]; marks?: readonly Mark[] }
  /** Cells of a grid, darker for more. `rowLabels` names the rows when they mean something. */
  | { kind: 'heat'; title: string; cols: number; rows: number; cells: readonly { col: number; row: number; value: number }[]; color: string; rowLabels?: readonly string[]; colLabels?: readonly string[]; marks?: readonly Mark[]; secondsPerColumn?: number };

const NS = 'http://www.w3.org/2000/svg';
const GRID = '#DDD3BC';
const NUMBER = new Intl.NumberFormat('en-US');

type Attrs = Record<string, string | number>;

function node(parent: Element, tag: string, attrs: Attrs = {}, text?: string): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
}

function text(parent: Element, x: number, y: number, value: string, attrs: Attrs = {}): SVGElement {
  return node(parent, 'text', { x, y, fill: INK, 'font-size': 16, ...attrs }, value);
}

/** The browser's own hover note. */
function tip(el: Element, value: string): void {
  node(el, 'title', {}, value);
}

const mmss = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** A short axis figure: 12000 reads as 1.2万. */
const figure = (value: number): string =>
  value >= 10000 ? `${NUMBER.format(Math.round(value / 1000) / 10)}万` : NUMBER.format(Math.round(value * 10) / 10);

const clip = (value: string, length: number): string => (value.length > length ? `${value.slice(0, length - 1)}…` : value);

/** A round number at or above `max`, for the top of an axis. */
export function niceMax(max: number): number {
  // Four gridlines, so a top below 4 would label fractions of a coin or a kill.
  if (!(max > 4)) return 4;
  const unit = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * unit >= max) return step * unit;
  return 10 * unit;
}

function legend(svg: Element, series: readonly { name: string; color: string }[], x: number, y: number, width: number): void {
  const each = Math.min(220, width / Math.max(1, series.length));
  series.forEach((s, i) => {
    node(svg, 'rect', { x: x + i * each, y: y - 11, width: 12, height: 12, fill: s.color });
    text(svg, x + i * each + 18, y, clip(s.name, Math.max(4, Math.floor((each - 24) / 16))));
  });
}

function donut(svg: Element, slices: readonly Slice[], w: number, h: number): void {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const r = Math.min(h / 2 - 30, w / 4), cx = r + 30, cy = h / 2 + 14, inner = r * 0.56;
  let angle = -Math.PI / 2;
  const at = (a: number, radius: number): string => `${cx + Math.cos(a) * radius} ${cy + Math.sin(a) * radius}`;
  for (const slice of slices) {
    if (!(slice.value > 0)) continue;
    // A full circle has no arc to draw, so it stops a hair short of closing.
    const sweep = Math.min(slice.value / total * Math.PI * 2, Math.PI * 2 - 0.001);
    const end = angle + sweep, large = sweep > Math.PI ? 1 : 0;
    const path = node(svg, 'path', {
      d: `M ${at(angle, r)} A ${r} ${r} 0 ${large} 1 ${at(end, r)} L ${at(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${at(angle, inner)} Z`,
      fill: slice.color, stroke: CARD, 'stroke-width': 2,
    });
    tip(path, `${slice.name}：${NUMBER.format(Math.round(slice.value))}`);
    angle = end;
  }
  text(svg, cx, cy + 7, figure(total), { 'text-anchor': 'middle', 'font-size': 21, 'font-weight': 700 });
  const lx = cx + r + 40, rowH = Math.min(40, (h - 60) / Math.max(1, slices.length));
  slices.forEach((s, i) => {
    const y = cy - (slices.length - 1) * rowH / 2 + i * rowH;
    node(svg, 'rect', { x: lx, y: y - 12, width: 14, height: 14, fill: s.color });
    text(svg, lx + 24, y + 1, clip(s.name, 10));
    text(svg, w - 12, y + 1, `${total > 0 ? Math.round(s.value / total * 100) : 0}%`, { 'text-anchor': 'end', fill: MID });
  });
}

function bars(svg: Element, rows: readonly Slice[], w: number, h: number): void {
  const top = niceMax(Math.max(0, ...rows.map(r => r.value)));
  const rowH = Math.min(46, (h - 50) / Math.max(1, rows.length)), left = 170, span = w - left - 90;
  rows.forEach((row, i) => {
    const y = 44 + i * rowH, thick = Math.min(22, rowH - 6), length = Math.max(0, row.value / top * span);
    text(svg, left - 12, y + thick / 2 + 6, clip(row.name, 9), { 'text-anchor': 'end' });
    const bar = node(svg, 'rect', { x: left, y, width: length, height: thick, rx: 3, fill: row.color });
    tip(bar, `${row.name}：${NUMBER.format(Math.round(row.value))}`);
    text(svg, left + length + 8, y + thick / 2 + 6, figure(row.value), { fill: MID });
  });
}

/** Marks that must keep their word when labels crowd. */
const FIRST_MARKS = ['死亡', '复活'];
const MARK_SIZE = 14;
const MARK_ROWS = 3;

/**
 * Dashed lines for the moments on a time axis. Labels step down a row instead of
 * overlapping, turn leftwards at the right edge, and a death is placed first.
 */
function drawMarks(svg: Element, marks: readonly Mark[], px: (t: number) => number, box: { x: number; y: number; w: number; h: number }): void {
  const taken: { from: number; to: number; row: number }[] = [];
  const ordered = [...marks].sort((a, b) => Number(FIRST_MARKS.includes(b.label)) - Number(FIRST_MARKS.includes(a.label)));
  for (const mark of ordered) {
    const at = px(mark.t);
    const line = node(svg, 'line', { x1: at, x2: at, y1: box.y, y2: box.y + box.h, stroke: MID, 'stroke-width': 1, 'stroke-dasharray': '3 4' });
    tip(line, `${mmss(mark.t)} ${mark.label}`);
    const width = mark.label.length * MARK_SIZE + 6;
    const left = at + width > box.x + box.w ? at - width : at;
    for (let row = 0; row < MARK_ROWS; row++) {
      if (taken.some(other => other.row === row && left < other.to && left + width > other.from)) continue;
      taken.push({ from: left, to: left + width, row });
      text(svg, left + 3, box.y + MARK_SIZE + row * (MARK_SIZE + 3), mark.label, { fill: MID, 'font-size': MARK_SIZE });
      break;
    }
  }
}

/** Gridlines and figures shared by the two upright charts; returns the plot box. */
function axes(svg: Element, top: number, w: number, h: number) {
  const box = { x: 70, y: 52, w: w - 90, h: h - 86 };
  for (let i = 0; i <= 4; i++) {
    const y = box.y + box.h * (1 - i / 4);
    node(svg, 'line', { x1: box.x, x2: box.x + box.w, y1: y, y2: y, stroke: GRID, 'stroke-width': 1 });
    text(svg, box.x - 8, y + 5, figure(top * i / 4), { 'text-anchor': 'end', fill: MID });
  }
  return box;
}

function columns(svg: Element, spec: Extract<ChartSpec, { kind: 'columns' }>, w: number, h: number): void {
  const { labels, series } = spec;
  const top = niceMax(Math.max(0, ...series.flatMap(s => s.values)));
  const box = axes(svg, top, w, h);
  const group = box.w / Math.max(1, labels.length), thick = Math.min(26, (group - 4) / Math.max(1, series.length));
  const every = Math.ceil(labels.length / Math.max(1, Math.floor(box.w / 70)));
  labels.forEach((name, i) => {
    const x = box.x + i * group + (group - thick * series.length) / 2;
    series.forEach((s, j) => {
      const value = s.values[i] ?? 0, height = value / top * box.h;
      const bar = node(svg, 'rect', { x: x + j * thick, y: box.y + box.h - height, width: Math.max(1, thick - 2), height, fill: s.color });
      tip(bar, `${name} ${s.name}：${NUMBER.format(Math.round(value))}`);
    });
    if (i % every === 0) text(svg, box.x + (i + 0.5) * group, box.y + box.h + 22, clip(name, 8), { 'text-anchor': 'middle', fill: MID });
  });
  if (series.length > 1) legend(svg, series, box.x, 42, box.w);
  if (spec.secondsPerColumn) drawMarks(svg, spec.marks ?? [], t => box.x + Math.min(labels.length, t / spec.secondsPerColumn!) * group, box);
}

function lines(svg: Element, x: readonly number[], series: readonly Series[], marks: readonly Mark[], w: number, h: number): void {
  const top = niceMax(Math.max(0, ...series.flatMap(s => s.values)));
  // Several lines are named at their ends as well as in the legend.
  const named = series.length > 1 ? 90 : 0;
  const box = axes(svg, top, w - named, h);
  // Every time chart starts at the run's start, so stacked charts line up.
  const from = 0, span = Math.max(1, x[x.length - 1] ?? 0);
  const px = (t: number): number => box.x + (t - from) / span * box.w;
  const py = (v: number): number => box.y + box.h * (1 - v / top);
  const ticks = w < 900 ? 4 : 6;
  for (let i = 0; i <= ticks; i++) text(svg, box.x + box.w * i / ticks, box.y + box.h + 22, mmss(from + span * i / ticks), { 'text-anchor': 'middle', fill: MID });
  drawMarks(svg, marks, px, box);
  for (const s of series) {
    const points = s.values.map((v, i) => `${px(x[i] ?? 0)},${py(v)}`);
    if (points.length === 1) node(svg, 'circle', { cx: px(x[0] ?? 0), cy: py(s.values[0] ?? 0), r: 4, fill: s.color });
    else node(svg, 'polyline', { points: points.join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' });
  }
  if (named > 0) {
    const ends = series.map(s => ({ name: s.name, y: py(s.values[s.values.length - 1] ?? 0) })).sort((a, b) => a.y - b.y);
    // Pushed apart from the top, then back up so none leaves the plot.
    ends.forEach((end, i) => { if (i > 0) end.y = Math.max(end.y, ends[i - 1]!.y + 16); });
    for (let i = ends.length - 1; i >= 0; i--) ends[i]!.y = Math.min(ends[i]!.y, box.y + box.h - (ends.length - 1 - i) * 16);
    for (const end of ends) text(svg, box.x + box.w + 8, end.y + 5, clip(end.name, 5), { 'font-size': MARK_SIZE });
  }
  // One invisible column per point, so hovering anywhere reads every series.
  const column = box.w / Math.max(1, x.length);
  x.forEach((t, i) => {
    const hit = node(svg, 'rect', { x: px(t) - column / 2, y: box.y, width: column, height: box.h, fill: 'transparent' });
    tip(hit, [mmss(t), ...series.map(s => `${s.name} ${NUMBER.format(Math.round((s.values[i] ?? 0) * 10) / 10)}`)].join('\n'));
  });
  if (series.length > 1) legend(svg, series, box.x, 42, box.w);
}

function heat(svg: Element, spec: Extract<ChartSpec, { kind: 'heat' }>, w: number, h: number): void {
  const left = spec.rowLabels ? 150 : 12, bottom = spec.colLabels ? 30 : 12;
  const room = { w: w - left - 12, h: h - 40 - bottom };
  // A map keeps square cells; a labelled table fills its box.
  const cw = spec.rowLabels ? room.w / spec.cols : Math.min(40, room.w / spec.cols, room.h / spec.rows);
  const ch = spec.rowLabels ? Math.min(44, room.h / spec.rows) : cw;
  const x0 = left + (room.w - cw * spec.cols) / 2, y0 = 40;
  node(svg, 'rect', { x: x0, y: y0, width: cw * spec.cols, height: ch * spec.rows, fill: GRID, 'fill-opacity': 0.35 });
  const max = Math.max(0, ...spec.cells.map(c => c.value));
  for (const cell of spec.cells) {
    if (!(cell.value > 0)) continue;
    const rect = node(svg, 'rect', {
      x: x0 + cell.col * cw, y: y0 + cell.row * ch, width: Math.max(1, cw - 1), height: Math.max(1, ch - 1),
      fill: spec.color, 'fill-opacity': 0.12 + 0.88 * Math.sqrt(cell.value / max),
    });
    const where = spec.rowLabels ? `${spec.rowLabels[cell.row] ?? ''} ${spec.colLabels?.[cell.col] ?? ''} 起：` : '';
    tip(rect, `${where}${NUMBER.format(Math.round(cell.value * 10) / 10)}`);
  }
  if (spec.secondsPerColumn) {
    drawMarks(svg, spec.marks ?? [], t => x0 + Math.min(spec.cols, t / spec.secondsPerColumn!) * cw, { x: x0, y: y0, w: cw * spec.cols, h: ch * spec.rows });
  }
  spec.rowLabels?.forEach((name, i) => text(svg, x0 - 10, y0 + (i + 0.5) * ch + 6, clip(name, 8), { 'text-anchor': 'end' }));
  const every = Math.ceil(spec.cols / 6);
  spec.colLabels?.forEach((name, i) => {
    if (i % every === 0) text(svg, x0 + i * cw, y0 + ch * spec.rows + 22, name, { fill: MID });
  });
}

/** Whether a chart has nothing to show. */
function empty(spec: ChartSpec): boolean {
  switch (spec.kind) {
    case 'donut': return !spec.slices.some(s => s.value > 0);
    case 'bars': return spec.rows.length === 0;
    case 'columns': return spec.labels.length === 0;
    case 'lines': return spec.x.length === 0 || spec.series.length === 0;
    case 'heat': return spec.cells.length === 0;
  }
}

/** The chart as an <svg> of the given logical size, titled. */
export function chartSvg(spec: ChartSpec, w: number, h: number): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  for (const [key, value] of Object.entries({ viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': spec.title, class: 'chart' })) {
    svg.setAttribute(key, String(value));
  }
  text(svg, 12, 20, spec.title, { 'font-size': 18, 'font-weight': 900 });
  if (empty(spec)) text(svg, w / 2, h / 2, '这一项还没有数据', { 'text-anchor': 'middle', fill: MID, 'font-size': 18 });
  else if (spec.kind === 'donut') donut(svg, spec.slices, w, h);
  else if (spec.kind === 'bars') bars(svg, spec.rows, w, h);
  else if (spec.kind === 'columns') columns(svg, spec, w, h);
  else if (spec.kind === 'lines') lines(svg, spec.x, spec.series, spec.marks ?? [], w, h);
  else heat(svg, spec, w, h);
  return svg;
}
