// The two-column end-of-run page (plan U9/KTD10): run stats on the left, the long
// lists (floors, held cards, cuts) on the right with paging so a full loadout
// never covers the buttons. The screen holds no rules; the app passes plain rows.
import { BLUE, INK, PAPER, RED, at, button, el, label, paper, sheet, tape } from '../paper';
import { dropIn, lay, slap, slideDown, slideUp } from '../motion';

/** One name/value line of the settlement page. */
export interface SettlementRow { name: string; value: string }

/** The page's plain view data. */
export interface SettlementView {
  title: string;
  subtitle: string;
  /** Left column: short run stats, one line each. */
  stats: readonly SettlementRow[];
  /** Right column: long lists, paged by height. */
  lists: readonly SettlementRow[];
}

/** Buttons that do something without leaving the page. */
export interface SettlementActions {
  /** 查看伤害: opens the damage panel above this page; resolves when it closes. */
  damage: () => void | Promise<void>;
  /** 一键复制战报: copies and reports; resolves when the copy flow settles. */
  copy: () => void | Promise<void>;
  /** 数据图表: opens the run's chart page; resolves when it closes. */
  charts: () => void | Promise<void>;
  /** 保存数据发给黄鱼: downloads the run's data file. */
  save: () => void | Promise<void>;
}

/** Resolves with the index of the button that closed the page (再来一局 or 回到标题). */
export type SettlementPick = { button: number };

/** The buttons in order; 查看伤害 and 一键复制战报 act in place (plan U9). */
export const SETTLEMENT_BUTTONS = ['再来一局', '查看伤害', '一键复制战报', '回到标题', '数据图表', '保存数据发给黄鱼'] as const;
/** Left-to-right order on the page; the button indices above stay put. */
const BUTTON_ORDER = [0, 1, 4, 5, 2, 3] as const;
/** Height available to the paged list body inside the right paper. */
const LIST_BODY = 430;

/** The run's stats and the full ledger, with paging that no loadout can overflow. */
export async function showSettlement(
  stage: HTMLElement,
  view: SettlementView,
  actions: SettlementActions,
): Promise<SettlementPick> {
  const { screen, layer } = await sheet(stage);
  return new Promise(resolve => {
    const head = at(el('', layer), 0, 0);
    const strip = paper(head, 250, 50, 1100, 130, { lift: 10, jag: 2 });
    tape(head, 300, 52, 120, -0.35);
    tape(head, 1306, 54, 120, 0.32);
    label(strip.face, view.title, 550, 12, 'serif s58', 'center');
    label(strip.face, view.subtitle, 550, 92, 'mid s18', 'center');
    void dropIn(head, 100);

    const left = paper(layer, 140, 214, 640, 540, { lift: 12, jag: 2 }).face;
    view.stats.forEach((row, i) => {
      label(left, row.name, 36, 28 + i * 44, 'serif mid s18');
      label(left, row.value, 600, 28 + i * 44, 's18', 'right');
    });
    void lay(left, 200);

    const right = paper(layer, 820, 214, 640, 540, { lift: 12, jag: 2 }).face;
    const body = at(el('', right), 0, 0);
    const foot = at(el('', right), 0, 0);
    // Wrapped values grow their row, and pages are cut by real height (plan U9).
    const heights = view.lists.map(row => Math.max(52, Math.ceil(row.value.length / 26) * 22 + 14));
    const pages: { index: number; height: number }[][] = [];
    let current: { index: number; height: number }[] = [], used = 0;
    view.lists.forEach((_, index) => {
      const height = heights[index]!;
      if (current.length > 0 && used + height > LIST_BODY) {
        pages.push(current);
        current = [];
        used = 0;
      }
      current.push({ index, height });
      used += height;
    });
    if (current.length > 0) pages.push(current);
    let page = 0;

    function drawPage(): void {
      body.replaceChildren();
      foot.replaceChildren();
      if (view.lists.length === 0) {
        label(body, '这一局没有留下记录', 320, 240, 'serif mid s24', 'center');
        return;
      }
      const shown = pages[Math.min(page, pages.length - 1)]!;
      let y = 26;
      for (const entry of shown) {
        const row = view.lists[entry.index]!;
        label(body, row.name, 32, y + 2, 'serif mid s16');
        const value = at(el('t s16', body, row.value), 204, y, 404);
        value.style.whiteSpace = 'pre-line';
        value.style.lineHeight = '22px';
        y += entry.height;
      }
      if (pages.length > 1) {
        const prevOn = page > 0;
        const prev = button(foot, 24, 468, 140, 44);
        label(paper(prev, 0, 0, 140, 44, { color: prevOn ? BLUE : '#DDD3BC', lift: 3 }).face, '上一页', 70, 9, `serif ${prevOn ? 'light' : 'mid'} s18`, 'center');
        prev.onclick = () => { if (page > 0) { page -= 1; drawPage(); } };
        const nextOn = page < pages.length - 1;
        const next = button(foot, 476, 468, 140, 44);
        label(paper(next, 0, 0, 140, 44, { color: nextOn ? BLUE : '#DDD3BC', lift: 3 }).face, '下一页', 70, 9, `serif ${nextOn ? 'light' : 'mid'} s18`, 'center');
        next.onclick = () => { if (page < pages.length - 1) { page += 1; drawPage(); } };
        label(foot, `第 ${page + 1} / ${pages.length} 页`, 320, 478, 'serif mid s16', 'center');
      }
    }
    drawPage();
    void lay(right, 260);

    let busy = false;
    // In-place actions hold the page while they run: a second click during the
    // slide-in must not stack another panel (plan U9 review).
    let acting = false;
    const runAction = (action: () => void | Promise<void>) => {
      if (acting) return;
      acting = true;
      try {
        void Promise.resolve(action()).finally(() => { acting = false; });
      } catch {
        acting = false;
      }
    };
    const close = async (pick: SettlementPick, node: HTMLElement) => {
      if (busy) return;
      busy = true;
      await slideDown(screen);
      screen.remove();
      resolve(pick);
    };
    const inPlace: Partial<Record<number, () => void | Promise<void>>> = { 1: actions.damage, 2: actions.copy, 4: actions.charts, 5: actions.save };
    BUTTON_ORDER.forEach((i, slot) => {
      const node = button(layer, 80 + slot * 244, 780, 220, 64);
      // 再来一局 and the one the friend is asked to press stand out.
      const color = i === 0 ? RED : i === 5 ? BLUE : '#FBF7EC';
      label(paper(node, 0, 0, 220, 64, { color }).face, SETTLEMENT_BUTTONS[i]!, 110, 18, `serif s21 ${i === 0 || i === 5 ? 'light' : ''}`, 'center');
      const action = inPlace[i];
      if (action) node.onclick = () => { void slap(node); runAction(action); };
      else node.onclick = () => void close({ button: i }, node);
      void lay(node, 480 + slot * 70);
    });
    void slideUp(screen);
  });
}

/** Shown above the fallback textarea. */
const UI_FALLBACK_NOTE = '剪贴板不可用，请全选下面的战报并手动复制：';

/**
 * The clipboard was refused: show the full report in a selectable, focused
 * textarea so the player can copy it by hand (plan U10/KTD10). Escape or the
 * button closes it.
 */
export async function showCopyFallback(stage: HTMLElement, text: string): Promise<void> {
  const { screen, layer } = await sheet(stage);
  return new Promise(resolve => {
    const head = at(el('', layer), 0, 0);
    const strip = paper(head, 420, 90, 760, 96, { lift: 10, jag: 2 });
    tape(head, 420, 92, 110, -0.35);
    label(strip.face, '复制战报', 48, 16, 'serif s46');
    const plate = paper(layer, 220, 226, 1160, 500, { lift: 12, jag: 2 }).face;
    el('dashed', plate);
    label(plate, UI_FALLBACK_NOTE, 36, 28, 'mid s18');
    const area = document.createElement('textarea');
    area.readOnly = true;
    area.value = text;
    area.className = 'copy-text';
    area.setAttribute('aria-label', '战报全文');
    Object.assign(area.style, {
      position: 'absolute', left: '36px', top: '72px', width: '1088px', height: '360px',
      boxSizing: 'border-box', resize: 'none', border: '0', outline: 'none', padding: '14px',
      background: PAPER, color: INK,
      font: '16px/22px "Noto Sans SC", sans-serif',
      // The stage and paper pieces disable selection and pointer events; this
      // field must override both to be copyable (plan U10).
      userSelect: 'text', pointerEvents: 'auto',
    });
    plate.append(area);
    const closeNode = button(layer, 690, 752, 220, 58);
    label(paper(closeNode, 0, 0, 220, 58, { color: RED }).face, '[Esc] 关闭', 110, 14, 'serif light s21', 'center');
    const leave = async () => {
      removeEventListener('keydown', key);
      closeNode.onclick = null;
      await slideDown(screen);
      screen.remove();
      resolve();
    };
    const key = (event: KeyboardEvent) => { if (!event.repeat && event.code === 'Escape') void leave(); };
    addEventListener('keydown', key);
    closeNode.onclick = () => void leave();
    void dropIn(head, 100);
    void slideUp(screen);
    // preventScroll keeps the focus from scrolling the clipped UI frame (plan U10 review B1).
    area.focus({ preventScroll: true });
    area.select();
    // Select-all scrolls to the caret; bring the report's head back into view.
    area.scrollTop = 0;
  });
}
