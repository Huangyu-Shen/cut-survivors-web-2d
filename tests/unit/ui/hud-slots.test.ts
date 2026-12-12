// Plan U3/KTD3: structure rebuilds only on name/level/shape/sealed changes; live
// numbers and the summon countdown update in place, the tooltip survives updates,
// sealed cards sit in their own row above the held rows.
import { beforeEach, describe, expect, it } from 'vitest';
import { cutMark } from '../../../src/content';
import { makeHud, type HudView, type SlotView } from '../../../src/ui';

const slot = (overrides: Partial<SlotView> = {}): SlotView => ({
  name: '追踪剑', level: 1, mark: cutMark('w_homing'), sealed: false, affixes: [], lines: ['伤害 10'], ...overrides,
});

function viewWith(attack: SlotView[], support: SlotView[] = [], debuffs: HudView['debuffs'] = []): HudView {
  return { clock: '00:12', layerName: '青竹坞', level: 1, xp: 0.4, hp: 80, maxHp: 100, shield: 0, gold: 10, scraps: 1, attack, support, debuffs };
}

function walk(node: FakeElement, out: FakeElement[] = []): FakeElement[] {
  out.push(node);
  for (const child of node.children) walk(child, out);
  return out;
}

function all(node: FakeElement): FakeElement[] { return walk(node); }
function byClass(stage: FakeElement, cls: string): FakeElement { return all(stage).find(node => node.className === cls)!; }

describe('hud slots (U3)', () => {
  it('draws one paper tab per pasted affix on the card icon, with its one-character badge', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update(viewWith([slot({ affixes: [{ name: '命中爆炸', short: '爆' }, { name: '击退', short: '退' }] })]));
    const texts = all(byClass(stage, 'hud-slots')).map(node => node.textContent);
    expect(texts).toContain('爆');
    expect(texts).toContain('退');
  });

  it('keeps the slot node and the open tooltip while live numbers change', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update(viewWith([slot()]));

    const slots = byClass(stage, 'hud-slots');
    const hover = slots.children.find(node => node.className.startsWith('hit '))!;
    expect(hover.tabIndex).toBe(0);
    hover.onmouseenter!();

    const tipLayer = byClass(stage, 'hud-tip');
    const tipBox = tipLayer.children[0]!;
    const tipFace = tipBox.children[0]!;
    expect(tipBox.style.display).toBe('');
    expect(all(tipFace).some(node => node.textContent === '伤害 10')).toBe(true);

    hud.update(viewWith([slot({ lines: ['伤害 20', '间隔 0.5 秒'] })]));
    expect(slots.children.find(node => node.className.startsWith('hit '))).toBe(hover);
    expect(tipLayer.children[0]).toBe(tipBox);
    expect(tipBox.children[0]).toBe(tipFace);
    expect(all(tipFace).some(node => node.textContent === '伤害 20')).toBe(true);
    expect(all(tipFace).some(node => node.textContent === '间隔 0.5 秒')).toBe(true);
    // Without layout (FakeElement) the fallback is 22px header + 24px per row + 24px padding.
    expect(tipBox.style.height).toBe('94px');
  });

  it('shows the summon cooldown, updates it in place and hides it at zero', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    const summon = slot({ name: '分裂萤', level: 2, mark: cutMark('s_bull'), lines: ['召唤一只纸萤'], cooldown: { left: 2, ratio: 1 } });
    hud.update(viewWith([summon]));

    const slots = byClass(stage, 'hud-slots');
    const cool = all(slots).find(node => node.className.includes('cool'))!;
    expect(cool.textContent).toBe('2.0s');
    expect(cool.style.display).toBe('');
    const levelText = all(slots).find(node => node.textContent === '2' && node.className.startsWith('t '))!;
    expect(levelText.style.display, 'the countdown takes the level digit\'s place instead of overlapping it').toBe('none');

    hud.update(viewWith([{ ...summon, cooldown: { left: 0.5, ratio: 0.25 } }]));
    expect(all(slots).find(node => node.className.includes('cool'))).toBe(cool);
    expect(cool.textContent).toBe('0.5s');
    const track = all(slots).find(node => node.className === 'cool-track')!;
    expect(track.children[0]!.style.transform).toBe('scaleX(0.25)');

    hud.update(viewWith([{ ...summon, cooldown: undefined }]));
    expect(all(slots).find(node => node.className.includes('cool'))).toBe(cool);
    expect(cool.style.display).toBe('none');
    expect(cool.textContent).toBe('');
    expect(levelText.style.display, 'the level digit comes back with the normal look').toBe('');
  });

  it('draws sealed cards in their own row above the held rows and clear of the debuff chips', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    const attack = [
      ...Array.from({ length: 6 }, (_, i) => slot({ name: `攻${i}`, level: 1, mark: cutMark('w_homing') })),
      slot({ name: '封A', level: 1, mark: cutMark('w_volley'), sealed: true }),
      slot({ name: '封B', level: 2, mark: cutMark('w_fireball'), sealed: true }),
    ];
    const support = [slot({ name: '封C', level: 1, mark: cutMark('p_might'), sealed: true }), slot({ name: '辅0', level: 1, mark: cutMark('p_haste') })];
    hud.update(viewWith(attack, support, [{ kind: 'slow', shape: 'hex', timeLeft: 2, maxTime: 3 }]));

    const slots = byClass(stage, 'hud-slots');
    const labels = all(slots).filter(node => node.className.startsWith('t '));
    expect(labels.some(node => node.textContent === '已归 BOSS 3')).toBe(true);
    expect(labels.find(node => node.textContent === '已归 BOSS 3')!.style.top).toBe('706px');
    expect(labels.some(node => node.textContent === '▲ 攻击 6/6')).toBe(true);

    const sealedBoxes = all(slots).filter(node => node.className === 'pp' && node.style.top === '736px');
    expect(sealedBoxes).toHaveLength(3);
    expect(sealedBoxes.map(node => node.style.left)).toEqual(['420px', '470px', '520px']);
    const heldBoxes = all(slots).filter(node => node.className === 'pp' && node.style.top === '822px');
    expect(heldBoxes).toHaveLength(7);

    const debuffs = byClass(stage, 'hud-debuffs');
    const chip = debuffs.children[0]!;
    const chipRight = parseFloat(chip.style.left) + parseFloat(chip.style.width);
    for (const box of sealedBoxes) expect(parseFloat(box.style.left)).toBeGreaterThan(chipRight);
  });
});

/** A tiny DOM stand-in: enough for paper sheets, labels, buttons and animations. */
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
  tabIndex = -1;
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  classList = { toggle() {} };
  onmouseenter?: () => void;
  onmouseleave?: () => void;
  onfocus?: () => void;
  onblur?: () => void;
  append(...nodes: FakeElement[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: FakeElement[]) { this.children = nodes; }
  setAttribute() {}
  remove() {}
  animate() { return { finished: Promise.resolve() }; }
}

beforeEach(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement()),
  };
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: true, media: '' });
});
