// The reference screens opened from the pause menu: settings, the card codex and
// the damage breakdown.
import { BLUE, CARD, INK, MID, RED, at, button, el, label, paper, shape, sheet, tape, type ShapeName } from '../paper';
import { dropIn, lay, slap, slideDown, slideUp } from '../motion';
import { paginate } from './paging';

/** A sheet with a title and a back button; resolves done after it has left. */
function panel(stage: HTMLElement, title: string, closeKeys: readonly string[] = ['Escape']): { layer: HTMLDivElement; done: Promise<void> } {
  const { screen, layer } = sheet(stage);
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
  | { key: string; name: string; note: string; kind: 'level'; value: number }
  /** A button; change(key, true) is called each time it is pressed. */
  | { key: string; name: string; note: string; kind: 'action'; action: string };

/** Shows the settings; change is called as soon as one is touched. */
export function showSettings(stage: HTMLElement, settings: readonly Setting[], change: (key: string, value: boolean | number) => void): Promise<void> {
  const { layer, done } = panel(stage, '设置');
  settings.forEach((setting, i) => {
    const row = at(el('', layer), 300, 180 + i * 108);
    const face = paper(row, 0, 0, 1000, 88, { lift: 8 }).face;
    label(face, setting.name, 40, 14, 'serif s28');
    label(face, setting.note, 40, 56, 'mid s16');
    if (setting.kind === 'switch') {
      let on = setting.value;
      const node = button(row, 800, 18, 160, 52, '');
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
      const node = button(row, 800, 18, 160, 52, '');
      node.setAttribute('aria-label', setting.name);
      label(paper(node, 0, 0, 160, 52, { color: RED, lift: 4, jag: 1 }).face, setting.action, 80, 12, 'serif light s21', 'center');
      node.onclick = () => { void slap(node); change(setting.key, true); };
    } else {
      let value = setting.value;
      const pips = at(el('', row), 580, 22);
      const draw = () => {
        pips.replaceChildren();
        for (let step = 1; step <= 10; step++) {
          const node = button(pips, (step - 1) * 38, 0, 34, 44, '');
          node.setAttribute('aria-label', `${setting.name} ${step}`);
          paper(node, 3, 22 - step * 2, 28, 22 + step * 2, { color: step <= value ? BLUE : '#DDD3BC', lift: 3, jag: 0.7 });
          node.onclick = () => { value = step === value ? step - 1 : step; draw(); change(setting.key, value); };
        }
      };
      draw();
    }
    void lay(row, 200 + i * 60);
  });
  return done;
}

export interface CodexEntry { name: string; shape: ShapeName; seen: boolean; core: string; boss: string }
export interface CodexTab { name: string; entries: readonly CodexEntry[] }

/** All the cards by school; unseen ones stay face down. Hover to read one. */
export function showCodex(stage: HTMLElement, tabs: readonly CodexTab[]): Promise<void> {
  const { layer, done } = panel(stage, '图鉴');
  const grid = at(el('', layer), 0, 0), detail = at(el('', layer), 0, 0), bar = at(el('', layer), 0, 0);
  function read(entry: CodexEntry | undefined) {
    detail.replaceChildren();
    const face = paper(detail, 1090, 240, 390, 600, { lift: 12, jag: 2 }).face;
    el('dashed', face);
    if (!entry?.seen) {
      label(face, entry ? '还没见过' : '指一张卡看看', 195, 280, 'serif mid s28', 'center');
      return;
    }
    shape(face, entry.shape, 195, 140, 56, BLUE, 8).classList.add('breathe');
    label(face, entry.name, 195, 240, 'serif s46', 'center');
    at(el('t wrap s18', face, entry.core), 30, 320, 330);
    const warn = paper(face, 28, 440, 334, 130, { color: INK, lift: 3, jag: 2.4 }).face;
    label(warn, '若剪掉 · BOSS 会', 20, 18, 'serif coral s16');
    at(el('t wrap light s16', warn, entry.boss), 16, 56, 302);
  }
  function open(index: number) {
    bar.replaceChildren();
    tabs.forEach((tab, i) => {
      const node = button(bar, 120 + i * 138, 162, 128, 52, i === index ? '' : 'lifts');
      label(paper(node, 0, 0, 128, 52, { color: i === index ? INK : CARD, lift: i === index ? 2 : 6 }).face, tab.name, 64, 13, `serif s21 ${i === index ? 'light' : ''}`, 'center');
      node.onclick = () => open(i);
    });
    grid.replaceChildren();
    tabs[index]!.entries.forEach((entry, i) => {
      const node = button(grid, 120 + (i % 6) * 158, 240 + Math.floor(i / 6) * 122, 142, 108);
      node.setAttribute('aria-label', entry.seen ? entry.name : '未见过的卡');
      const face = paper(node, 0, 0, 142, 108, { color: entry.seen ? CARD : '#8C8272', lift: 5, jag: 1.2, rotate: ((i % 3) - 1) * 0.015 }).face;
      if (entry.seen) {
        shape(face, entry.shape, 71, 40, 19, BLUE, 3);
        label(face, entry.name, 71, 74, 'serif s18', 'center');
      } else label(face, '？', 71, 30, 'serif light s32', 'center');
      node.onmouseenter = node.onfocus = () => read(entry);
      void lay(node, Math.min(i, 17) * 22);
    });
    read(undefined);
  }
  open(0);
  return done;
}

/** One source of damage; share is 0 to 1 of the largest row, percent is 0 to 100 of the run. */
export interface DamageRow {
  name: string;
  shape: ShapeName;
  /** Bar fill, 0 to 1 of the largest row. */
  share: number;
  /** Share of the run's total effective damage, already formatted ("62%"). */
  percent: string;
  /** Overkill damage, already formatted ("过量 1,234"). */
  overkill: string;
  value: string;
  sealed: boolean;
}

/** Rows per page; the remaining rows are one click away (plan U8/KTD9). */
const DAMAGE_PAGE_SIZE = 9;

/** What each card has done in this run, largest first, with paging and an empty state. */
export function showDamage(stage: HTMLElement, rows: readonly DamageRow[]): Promise<void> {
  const { layer, done } = panel(stage, '伤害记录', ['Escape', 'Tab']);
  const face = paper(layer, 260, 176, 1080, 680, { lift: 12, jag: 2 }).face;
  const body = at(el('', face), 0, 0);
  const foot = at(el('', face), 0, 0);
  let page = 0;

  function drawPage(): void {
    body.replaceChildren();
    foot.replaceChildren();
    if (rows.length === 0) {
      label(body, '本局还没有造成伤害', 540, 300, 'serif mid s28', 'center');
      return;
    }
    const shown = paginate(rows, DAMAGE_PAGE_SIZE, page);
    page = shown.page;
    shown.items.forEach((row, i) => {
      const y = 30 + i * 56, rank = shown.page * DAMAGE_PAGE_SIZE + i;
      shape(body, row.shape, 60, y + 18, 15, row.sealed ? MID : BLUE, 3);
      label(body, row.sealed ? `${row.name}（已归 BOSS）` : row.name, 100, y + 5, `serif s18${rank === 0 ? ' red' : ''}`);
      const track = at(el('bar', body), 368, y + 7, 330, 22);
      track.style.background = '#DDD3BC';
      const fill = document.createElement('i');
      fill.style.background = rank === 0 ? RED : BLUE;
      fill.style.transform = `scaleX(${row.share})`;
      track.append(fill);
      fill.animate([{ transform: 'scaleX(0)' }, { transform: `scaleX(${row.share})` }], { duration: 600, delay: 260 + i * 50, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
      label(body, row.percent, 710, y + 5, 'num mid s16');
      label(body, row.overkill, 830, y + 5, 'num mid s16');
      label(body, row.value, 1036, y + 5, 'num s21', 'right');
    });
    if (shown.pages > 1) {
      const prevOn = page > 0;
      const prev = button(foot, 40, 600, 160, 48);
      label(paper(prev, 0, 0, 160, 48, { color: prevOn ? BLUE : '#DDD3BC', lift: 3 }).face, '上一页', 80, 11, `serif ${prevOn ? 'light' : 'mid'} s18`, 'center');
      prev.onclick = () => { if (page > 0) { page -= 1; drawPage(); } };
      const nextOn = page < shown.pages - 1;
      const next = button(foot, 880, 600, 160, 48);
      label(paper(next, 0, 0, 160, 48, { color: nextOn ? BLUE : '#DDD3BC', lift: 3 }).face, '下一页', 80, 11, `serif ${nextOn ? 'light' : 'mid'} s18`, 'center');
      next.onclick = () => { if (page < shown.pages - 1) { page += 1; drawPage(); } };
      label(foot, `第 ${page + 1} / ${shown.pages} 页`, 540, 612, 'serif mid s18', 'center');
    }
  }

  drawPage();
  return done;
}
