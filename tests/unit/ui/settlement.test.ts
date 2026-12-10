// Plan U9/KTD10: the two-column settlement page keeps every button reachable with
// a full loadout (the list column pages by height), and in-place actions
// (查看伤害 / 一键复制战报) never close the page.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLEMENT_BUTTONS, showSettlement, type SettlementView } from '../../../src/ui';

class FakeCanvas {
  width = 0;
  height = 0;
  getContext() {
    return {
      fillStyle: '', strokeStyle: '',
      fillRect() {}, beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {},
    };
  }
  toDataURL() { return 'data:image/png;base64,'; }
}

class FakeElement {
  className = '';
  textContent = '';
  type = '';
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  classList = { toggle() {}, add() {} };
  onclick?: () => void;
  append(...nodes: FakeElement[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: FakeElement[]) { this.children = nodes; }
  setAttribute() {}
  remove() {}
  animate() { return { finished: Promise.resolve() }; }
}

type Node = FakeElement;

function walk(node: Node, out: Node[] = []): Node[] {
  out.push(node);
  for (const child of node.children) walk(child, out);
  return out;
}

function textOf(root: Node): string {
  return walk(root).map(node => node.textContent).join('\n');
}

function buttonByText(root: Node, text: string): Node | undefined {
  return walk(root).find(node => node.type === 'button' && walk(node).some(child => child.textContent === text));
}

const view: SettlementView = {
  title: '这一局先到这里',
  subtitle: '生存 03:12　·　第一层 · 寒渊外廓',
  stats: [
    { name: '版本', value: 'dev' },
    { name: '种子', value: '7' },
    { name: '姿态', value: '追锋' },
    { name: '主 / 副流派', value: '点杀 / 元素' },
    { name: '等级', value: '8（升级 7 次）' },
    { name: '总击杀', value: '1,204' },
    { name: '生存时间', value: '03:12' },
    { name: '总有效伤害', value: '48,210' },
    { name: '总承伤', value: '412' },
    { name: '死亡来源', value: '敌方弹幕（追猎者）' },
  ],
  // Twenty one-line lists force three height-sized pages (eight rows each).
  lists: Array.from({ length: 20 }, (_, i) => ({
    name: `层${i}`,
    value: `追踪剑 Lv3、力量 Lv2、${i}`,
  })),
};

beforeEach(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement()),
  };
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: true, media: '' });
  (globalThis as { addEventListener?: unknown }).addEventListener = () => {};
  (globalThis as { removeEventListener?: unknown }).removeEventListener = () => {};
});

describe('settlement page (U9/KTD10)', () => {
  it('shows every R8 stat and all four buttons, paging long lists without overflow', async () => {
    const root = new FakeElement();
    const actions = { damage: vi.fn(), copy: vi.fn() };
    let closed = false;
    const done = showSettlement(root, view, actions);
    void done.then(() => { closed = true; });
    await new Promise(resolve => setTimeout(resolve, 0)); // sheets arrive after any leaving paper (P2-2)

    const text = textOf(root);
    for (const label of ['版本', '种子', '姿态', '主 / 副流派', '等级', '总击杀', '生存时间', '总有效伤害', '总承伤', '死亡来源']) {
      expect(text, `${label} is on the page`).toContain(label);
    }
    for (const button of SETTLEMENT_BUTTONS) expect(text).toContain(button);
    expect(text).toContain('第 1 / 3 页');
    expect(text).toContain('层0');
    expect(text).not.toContain('层19');
    // Every rendered list row stays inside the right paper and above the pager.
    const valueRows = walk(root).filter(node => node.className === 't s16');
    expect(valueRows.length).toBeGreaterThan(0);
    for (const row of valueRows) {
      const top = parseFloat(row.style.top ?? '0');
      expect(top).toBeGreaterThanOrEqual(26);
      expect(top, 'a row never reaches the pager').toBeLessThan(468);
    }

    buttonByText(root, '下一页')!.onclick!();
    expect(textOf(root)).toContain('第 2 / 3 页');
    buttonByText(root, '下一页')!.onclick!();
    const last = textOf(root);
    expect(last).toContain('第 3 / 3 页');
    expect(last).toContain('层19');

    // In-place actions keep the page open, and a second click while the panel is
    // still opening must not stack another one (plan U9 review).
    let finishDamage: () => void = () => {};
    actions.damage.mockImplementation(() => new Promise<void>(resolve => { finishDamage = resolve; }));
    buttonByText(root, '查看伤害')!.onclick!();
    buttonByText(root, '查看伤害')!.onclick!();
    expect(actions.damage).toHaveBeenCalledOnce();
    finishDamage();
    await Promise.resolve();
    await Promise.resolve();
    buttonByText(root, '一键复制战报')!.onclick!();
    expect(actions.copy).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(closed).toBe(false);

    // 再来一局 closes and reports its index.
    buttonByText(root, '再来一局')!.onclick!();
    await expect(done).resolves.toEqual({ button: 0 });
  });

  it('closes with 回到标题 and shows an empty-list state', async () => {
    const root = new FakeElement();
    const done = showSettlement(root, { ...view, lists: [] }, { damage: vi.fn(), copy: vi.fn() });
    await new Promise(resolve => setTimeout(resolve, 0)); // sheets arrive after any leaving paper (P2-2)
    expect(textOf(root)).toContain('这一局没有留下记录');
    expect(textOf(root)).not.toContain('第 1 /');
    buttonByText(root, '回到标题')!.onclick!();
    await expect(done).resolves.toEqual({ button: 3 });
  });
});
