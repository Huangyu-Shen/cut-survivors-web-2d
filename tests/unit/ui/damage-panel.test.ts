// Plan U8/KTD9: the damage panel pages every row, keeps zero damage readable,
// highlights the top row and marks sealed cards; Escape/Tab close it once.
import { beforeEach, describe, expect, it } from 'vitest';
import { cutMark } from '../../../src/content';
import { showDamage, type DamageRow } from '../../../src/ui';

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

function byText(root: Node, text: string): Node | undefined {
  return walk(root).find(node => node.textContent === text);
}

function buttonByText(root: Node, text: string): Node | undefined {
  return walk(root).find(node => node.type === 'button' && walk(node).some(child => child.textContent === text));
}

const rows: DamageRow[] = Array.from({ length: 12 }, (_, i) => ({
  name: `卡${i}`,
  face: { kind: 'card', mark: cutMark('w_homing') },
  share: 1 - i * 0.05,
  percent: `${12 - i}%`,
  overkill: String(i * 10), level: 'Lv1', overkillShare: '0%', hits: '5', average: '20', kills: String(i + 100), dps: '7', recentDps: '9',
  value: String(1000 - i * 50),
  sealed: i === 2,
}));

let keys: ((event: { code: string; repeat: boolean }) => void)[] = [];

beforeEach(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement()),
  };
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: true, media: '' });
  keys = [];
  (globalThis as { addEventListener?: unknown }).addEventListener = (type: string, fn: (event: unknown) => void) => {
    if (type === 'keydown') keys.push(fn as (event: { code: string; repeat: boolean }) => void);
  };
  (globalThis as { removeEventListener?: unknown }).removeEventListener = (_type: string, fn: unknown) => {
    keys = keys.filter(handler => handler !== fn);
  };
});

describe('damage panel (U8/KTD9)', () => {
  it('shows nine rows a page, highlights the top row and marks the sealed card', async () => {
    const root = new FakeElement();
    let closed = false;
    const done = showDamage(root, rows);
    void done.then(() => { closed = true; });
    await new Promise(resolve => setTimeout(resolve, 0)); // panels arrive after any leaving paper (P2-2)

    let text = textOf(root);
    expect(text).toContain('伤害记录');
    expect(text).toContain('[Esc/Tab] 返回');
    expect(text).toContain('卡0');
    expect(text).toContain('卡8');
    expect(text).not.toContain('卡9');
    expect(text).toContain('第 1 / 2 页');
    expect(text, 'a sealed row says where it went').toContain('卡2（已归 BOSS）');
    expect(text).toContain('12%');
    expect(text).toContain('击杀');
    expect(text).toContain('102');
    expect(text).toContain('近 30 秒每秒');
    expect(byText(root, '卡0')!.className, 'the top row is red').toContain('red');
    expect(byText(root, '卡1')!.className, 'only the top row is red').not.toContain('red');

    const next = buttonByText(root, '下一页');
    expect(next).toBeDefined();
    next!.onclick!();
    text = textOf(root);
    expect(text).toContain('卡9');
    expect(text).not.toContain('卡0');
    expect(text).toContain('第 2 / 2 页');
    expect(byText(root, '卡9')!.className, 'no highlight on a later page').not.toContain('red');

    buttonByText(root, '上一页')!.onclick!();
    expect(textOf(root)).toContain('第 1 / 2 页');
    expect(closed).toBe(false);

    // Key repeat must not close twice; a real Tab closes once.
    keys[0]!({ code: 'Tab', repeat: true });
    await Promise.resolve();
    expect(closed).toBe(false);
    keys[0]!({ code: 'Tab', repeat: false });
    await done;
    expect(closed).toBe(true);
  });

  it('keeps the zero-damage state readable and hides the pager', async () => {
    const root = new FakeElement();
    const done = showDamage(root, []);
    await new Promise(resolve => setTimeout(resolve, 0)); // panels arrive after any leaving paper (P2-2)
    const text = textOf(root);
    expect(text).toContain('本局还没有造成伤害');
    expect(text).not.toContain('第 1 /');
    keys[0]!({ code: 'Escape', repeat: false });
    await done;
  });
});
