// The reference screens opened from the pause menu: settings, the card codex and
// the damage breakdown.
import { BLUE, CARD, INK, MID, RED, at, button, el, faceMark, label, paper, sheet, tape, type FaceMark } from '../paper';
import { dropIn, lay, slap, slideDown, slideUp } from '../motion';
import { drawCharts, tabRow, type ChartTab } from './charts';
import { paginate } from './paging';

/** A sheet with a title and a back button; resolves done after it has left. */
/** A titled full screen with a back button; `done` resolves when it closes. */
export async function panel(stage: HTMLElement, title: string, closeKeys: readonly string[] = ['Escape']): Promise<{ layer: HTMLDivElement; done: Promise<void> }> {
  const { screen, layer } = await sheet(stage);
  const head = at(el('', layer), 0, 0);
  const strip = paper(head, 120, 40, 1360, 96, { lift: 10, jag: 2 });
  tape(head, 180, 42, 110, -0.35);
  label(strip.face, title, 48, 16, 'serif s46');
  const back = button(head, 1250, 62, 190, 54);
  const hint = closeKeys.includes('Tab') ? '[Esc/Tab] 返回' : '[Esc] 返回';
  label(paper(back, 0, 0, 190, 54, { color: RED }).face, hint, 95, 13, 'serif light s21', 'center');
  const done = new Promise<void>(resolve => {
    const leave = async () => {
      removeEventListener('keydown', key);
      back.onclick = null;
      await slideDown(screen);
      screen.remove();
      resolve();
    };
    // Holding a key must not close the same sheet twice (plan U8/KTD9).
    const key = (event: KeyboardEvent) => {
      if (!event.repeat && closeKeys.includes(event.code)) void leave();
    };
    addEventListener('keydown', key);
    back.onclick = () => void leave();
  });
  void dropIn(head, 100);
  void slideUp(screen);
  return { layer, done };
}

export type Setting =
  | { key: string; name: string; note: string; kind: 'switch'; value: boolean }
  /** value is 0 to 10. */
  | { key: string; name: string; note: string; kind: 'level'; value: number; min?: number }
  /** A button; change(key, true) is called each time it is pressed. */
  | { key: string; name: string; note: string; kind: 'action'; action: string }
  /** A button that walks through the options; change gets the option's value. */
  | { key: string; name: string; note: string; kind: 'choice'; value: string; options: readonly (readonly [value: string, text: string])[] };

/** Shows the settings; change is called as soon as one is touched. */
export async function showSettings(stage: HTMLElement, settings: readonly Setting[], change: (key: string, value: boolean | number | string) => void): Promise<void> {
  const { layer, done } = await panel(stage, '设置');
  settings.forEach((setting, i) => {
    // Two columns of five, filled left first.
    const row = at(el('', layer), i < 5 ? 80 : 820, 180 + (i % 5) * 108);
    const face = paper(row, 0, 0, 700, 88, { lift: 8 }).face;
    label(face, setting.name, 40, 14, 'serif s28');
    label(face, setting.note, 40, 56, 'mid s16');
    if (setting.kind === 'switch') {
      let on = setting.value;
      const node = button(row, 500, 18, 160, 52, '');
      node.setAttribute('role', 'switch');
      const draw = () => {
        node.replaceChildren();
        node.setAttribute('aria-checked', String(on));
        node.setAttribute('aria-label', setting.name);
        const track = paper(node, 0, 0, 160, 52, { color: on ? BLUE : '#DDD3BC', lift: 3, jag: 1 }).face;
        label(track, on ? '开' : '关', on ? 44 : 116, 12, `serif s21 ${on ? 'light' : ''}`, 'center');
        const knob = paper(node, on ? 90 : 6, 6, 64, 40, { lift: 5, jag: 1, rotate: on ? 0.05 : -0.05 });
        return knob.box;
      };
      draw();
      node.onclick = () => { on = !on; void slap(draw()); change(setting.key, on); };
    } else if (setting.kind === 'action') {
      const node = button(row, 500, 18, 160, 52, '');
      node.setAttribute('aria-label', setting.name);
      label(paper(node, 0, 0, 160, 52, { color: RED, lift: 4, jag: 1 }).face, setting.action, 80, 12, 'serif light s21', 'center');
      node.onclick = () => { void slap(node); change(setting.key, true); };
    } else if (setting.kind === 'choice') {
      let index = Math.max(0, setting.options.findIndex(([value]) => value === setting.value));
      const node = button(row, 500, 18, 160, 52, '');
      const draw = () => {
        const text = setting.options[index]![1];
        node.replaceChildren();
        node.setAttribute('aria-label', `${setting.name}：${text}`);
        label(paper(node, 0, 0, 160, 52, { color: BLUE, lift: 4, jag: 1 }).face, text, 80, 12, 'serif light s21', 'center');
        return node;
      };
      draw();
      node.onclick = () => { index = (index + 1) % setting.options.length; void slap(draw()); change(setting.key, setting.options[index]![0]); };
    } else {
      let value = setting.value;
      const pips = at(el('', row), 296, 22);
      const draw = () => {
        pips.replaceChildren();
        for (let step = 1; step <= 10; step++) {
          const node = button(pips, (step - 1) * 38, 0, 34, 44, '');
          node.setAttribute('aria-label', `${setting.name} ${step}`);
          paper(node, 3, 22 - step * 2, 28, 22 + step * 2, { color: step <= value ? BLUE : '#DDD3BC', lift: 3, jag: 0.7 });
          node.onclick = () => { value = Math.max(setting.min ?? 0, step === value ? step - 1 : step); draw(); change(setting.key, value); };
        }
      };
      draw();
    }
    void lay(row, 200 + i * 60);
  });
  return done;
}

/** One codex grid entry; a locked entry's name and detail are never written to the DOM. */
export interface CodexEntry {
  name: string;
  /** The card's own mark, or a plain shape for BOSS pages (plan U11). */
  face: FaceMark;
  seen: boolean;
  /** The detail heading: type/school/family for a card, the floor for a BOSS. */
  kind: string;
  /** The detail description paragraph. */
  core: string;
  /** Two-column detail rows, e.g. Lv1 / 伤害 10 · 冷却 1.1 秒. */
  rows: readonly (readonly [string, string])[];
  /** Long row names (BOSS moves): each row is one flowing paragraph on a taller sheet. */
  stacked?: boolean;
  /** The text inside the dark note at the bottom of the detail column. */
  note: string;
  /** The heading of that note. */
  noteTitle: string;
}
export interface CodexTab { name: string; entries: readonly CodexEntry[] }

/** Twelve entries a page: six columns by two rows (plan KTD12). */
const CODEX_PAGE_SIZE = 12;

/** All cards by school plus the BOSS tab, paged; unseen entries stay face down. */
export async function showCodex(stage: HTMLElement, tabs: readonly CodexTab[]): Promise<void> {
  const { layer, done } = await panel(stage, '图鉴');
  const bar = at(el('', layer), 0, 0), grid = at(el('codex-grid', layer), 0, 0);
  const foot = at(el('', layer), 0, 0), detail = at(el('', layer), 0, 0);
  let active = 0, page = 0;

  function read(entry: CodexEntry | undefined) {
    detail.replaceChildren();
    const height = entry?.stacked ? 640 : 600;
    const face = paper(detail, 1090, 240, 390, height, { lift: 12, jag: 2 }).face;
    el('dashed', face);
    if (!entry?.seen) {
      label(face, entry ? '还没见过' : '指一张卡看看', 195, 280, 'serif mid s28', 'center');
      return;
    }
    faceMark(face, entry.face, 195, 64, 30, BLUE, 5).classList.add('breathe');
    label(face, entry.name, 195, 112, 'serif s32', 'center');
    label(face, entry.kind, 195, 158, 'mid s16', 'center');
    const core = at(el('t wrap s16', face, entry.core), 24, 190, 342);
    entry.rows.forEach(([name, value], i) => {
      if (entry.stacked) {
        // The paragraphs flow under the summary, so a long move line never overlaps the next.
        const row = el('s14', core);
        row.style.textAlign = 'left';
        row.style.marginTop = i === 0 ? '10px' : '3px';
        el('serif mid', row, `${name}　`).style.display = 'inline';
        row.append(value);
        return;
      }
      label(face, name, 24, 296 + i * 30, 'serif mid s16');
      at(el('t wrap s14', face, value), 76, 297 + i * 30, 290);
    });
    const warn = paper(face, 24, height - 138, 342, 118, { color: INK, lift: 3, jag: 2.4 }).face;
    label(warn, entry.noteTitle, 16, 10, 'serif coral s14');
    at(el('t wrap light s14', warn, entry.note), 14, 38, 314);
  }

  function drawTabs() {
    bar.replaceChildren();
    tabs.forEach((tab, i) => {
      const node = button(bar, 100 + i * 140, 162, 132, 52, i === active ? 'codex-tab' : 'lifts codex-tab');
      node.setAttribute('aria-label', tab.name);
      label(paper(node, 0, 0, 132, 52, { color: i === active ? INK : CARD, lift: i === active ? 2 : 6 }).face, tab.name, 66, 13, `serif s18 ${i === active ? 'light' : ''}`, 'center');
      node.onclick = () => { active = i; page = 0; drawTabs(); drawGrid(); drawPager(); read(undefined); };
    });
  }

  function drawGrid() {
    grid.replaceChildren();
    const shown = paginate(tabs[active]?.entries ?? [], CODEX_PAGE_SIZE, page);
    page = shown.page;
    shown.items.forEach((entry, i) => {
      const node = button(grid, 120 + (i % 6) * 158, 240 + Math.floor(i / 6) * 122, 142, 108, 'lifts codex-tile');
      node.setAttribute('aria-label', entry.seen ? entry.name : '未见过的卡');
      const face = paper(node, 0, 0, 142, 108, { color: entry.seen ? CARD : MID, lift: 5, jag: 1.2, rotate: ((i % 3) - 1) * 0.015 }).face;
      if (entry.seen) {
        faceMark(face, entry.face, 71, 40, 19, BLUE, 3);
        label(face, entry.name, 71, 74, 'serif s18', 'center');
      } else label(face, '？', 71, 30, 'serif light s32', 'center');
      node.onmouseenter = node.onfocus = () => read(entry);
      void lay(node, Math.min(i, 17) * 22);
    });
  }

  function drawPager() {
    foot.replaceChildren();
    const shown = paginate(tabs[active]?.entries ?? [], CODEX_PAGE_SIZE, page);
    if (shown.pages <= 1) return;
    const prevOn = page > 0, nextOn = page < shown.pages - 1;
    const prev = button(foot, 360, 500, 150, 46, 'codex-prev');
    prev.setAttribute('aria-label', '上一页');
    label(paper(prev, 0, 0, 150, 46, { color: prevOn ? BLUE : CARD, lift: 3 }).face, '上一页', 75, 10, `serif ${prevOn ? 'light' : 'mid'} s18`, 'center');
    prev.onclick = () => { if (page > 0) { page -= 1; drawGrid(); drawPager(); } };
    const next = button(foot, 790, 500, 150, 46, 'codex-next');
    next.setAttribute('aria-label', '下一页');
    label(paper(next, 0, 0, 150, 46, { color: nextOn ? BLUE : CARD, lift: 3 }).face, '下一页', 75, 10, `serif ${nextOn ? 'light' : 'mid'} s18`, 'center');
    next.onclick = () => { if (page < shown.pages - 1) { page += 1; drawGrid(); drawPager(); } };
    label(foot, `第 ${page + 1} / ${shown.pages} 页`, 640, 513, 'serif mid s18', 'center');
  }

  drawTabs();
  drawGrid();
  drawPager();
  read(undefined);
  return done;
}

/** One damage source, every figure already formatted. */
export interface DamageRow {
  name: string;
  face: FaceMark;
  /** "Lv3", or a dash for sources without a card. */
  level: string;
  /** The bar's length, 0..1 of the top row. */
  share: number;
  percent: string;
  value: string;
  overkill: string;
  overkillShare: string;
  hits: string;
  average: string;
  kills: string;
  dps: string;
  recentDps: string;
  sealed: boolean;
}

/** The whole run's sums, shown under the rows. */
export type DamageTotals = Pick<DamageRow, 'value' | 'overkill' | 'overkillShare' | 'hits' | 'average' | 'kills' | 'dps' | 'recentDps'>;

/** The figure columns: heading and right edge on the sheet. */
const DAMAGE_COLUMNS = [
  ['伤害', 'value', 680], ['过量', 'overkill', 800], ['过量比例', 'overkillShare', 890], ['命中', 'hits', 990],
  ['单次平均', 'average', 1090], ['击杀', 'kills', 1190], ['每秒', 'dps', 1310], ['近期每秒', 'recentDps', 1450],
] as const;

/** Rows per page; the remaining rows are one click away (plan U8/KTD9). */
const DAMAGE_PAGE_SIZE = 9;

/** Every figure for every source, largest first, with paging, totals and an empty state. */
export async function showDamage(stage: HTMLElement, rows: readonly DamageRow[], total?: DamageTotals, recentSeconds?: number, views: readonly ChartTab[] = []): Promise<void> {
  const { layer, done } = await panel(stage, '伤害记录', ['Escape', 'Tab']);
  const face = paper(layer, 50, 176, 1500, 680, { lift: 12, jag: 2 }).face;
  const body = at(el('', face), 0, 0);
  const foot = at(el('', face), 0, 0);
  let page = 0;

  function drawPage(): void {
    body.replaceChildren();
    foot.replaceChildren();
    if (rows.length === 0) {
      label(body, '本局还没有造成伤害', 750, 300, 'serif mid s28', 'center');
      return;
    }
    const shown = paginate(rows, DAMAGE_PAGE_SIZE, page);
    page = shown.page;
    label(body, '来源', 62, 20, 'mid s16');
    label(body, '等级', 300, 20, 'mid s16', 'center');
    label(body, '占比', 556, 20, 'mid s16', 'right');
    for (const [heading, key, x] of DAMAGE_COLUMNS) label(body, key === 'recentDps' && recentSeconds ? `近 ${recentSeconds} 秒每秒` : heading, x, 20, 'mid s16', 'right');
    shown.items.forEach((row, i) => {
      const y = 58 + i * 52, rank = shown.page * DAMAGE_PAGE_SIZE + i;
      faceMark(body, row.face, 34, y + 14, 13, row.sealed ? MID : BLUE, 3);
      label(body, row.sealed ? `${row.name}（已归 BOSS）` : row.name, 62, y + 3, `serif s18${rank === 0 ? ' red' : ''}`);
      label(body, row.level, 300, y + 4, 'num mid s16', 'center');
      const track = at(el('bar', body), 332, y + 5, 160, 20);
      track.style.background = '#DDD3BC';
      const fill = document.createElement('i');
      fill.style.background = rank === 0 ? RED : BLUE;
      fill.style.transform = `scaleX(${row.share})`;
      track.append(fill);
      fill.animate([{ transform: 'scaleX(0)' }, { transform: `scaleX(${row.share})` }], { duration: 600, delay: 260 + i * 50, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
      label(body, row.percent, 556, y + 4, 'num mid s16', 'right');
      for (const [, key, x] of DAMAGE_COLUMNS) label(body, row[key], x, y + (key === 'value' ? 1 : 4), key === 'value' ? 'num s21' : 'num mid s16', 'right');
    });
    if (total) {
      label(body, '合计', 62, 538, 'serif s18');
      for (const [, key, x] of DAMAGE_COLUMNS) label(body, total[key], x, 538, 'num s18', 'right');
    }
    if (shown.pages > 1) {
      const prevOn = page > 0;
      const prev = button(foot, 40, 608, 160, 48);
      label(paper(prev, 0, 0, 160, 48, { color: prevOn ? BLUE : '#DDD3BC', lift: 3 }).face, '上一页', 80, 11, `serif ${prevOn ? 'light' : 'mid'} s18`, 'center');
      prev.onclick = () => { if (page > 0) { page -= 1; drawPage(); } };
      const nextOn = page < shown.pages - 1;
      const next = button(foot, 1300, 608, 160, 48);
      label(paper(next, 0, 0, 160, 48, { color: nextOn ? BLUE : '#DDD3BC', lift: 3 }).face, '下一页', 80, 11, `serif ${nextOn ? 'light' : 'mid'} s18`, 'center');
      next.onclick = () => { if (page < shown.pages - 1) { page += 1; drawPage(); } };
      label(foot, `第 ${page + 1} / ${shown.pages} 页`, 750, 620, 'serif mid s18', 'center');
    }
  }

  if (views.length > 0 && rows.length > 0) {
    const chart = at(el('', face), 0, 0);
    tabRow(layer, ['表格', ...views.map(view => view.name)], 640, 64, 120, index => {
      chart.replaceChildren();
      const view = views[index - 1];
      body.style.display = foot.style.display = view ? 'none' : '';
      if (view) drawCharts(at(el('', chart), 20, 20), view, 1460, 640);
    });
  }
  drawPage();
  return done;
}
