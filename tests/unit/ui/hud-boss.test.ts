// U12 review round 1: the BOSS plate may only drop in on its first appearance or on a
// BOSS switch; cast highlighting and the critical banner update the same nodes in place.
import { describe, expect, it } from 'vitest';
import { cutMark } from '../../../src/content';
import { makeHud, type HudView } from '../../../src/ui/screens/hud';

/** A tiny DOM stand-in: enough nodes, styles and animations for the paper HUD. */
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
  innerHTML = '';
  title = '';
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  animateCount = 0;
  classList = { toggle() {} };
  append(...nodes: FakeElement[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: FakeElement[]) { this.children = nodes; }
  setAttribute() {}
  animate() { this.animateCount += 1; return { finished: Promise.resolve() }; }
}

(globalThis as { document?: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement()),
};
(globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: true, media: '' });

/** Slot i's paper box; each slot also owns its own tape box, so indices step by two. */
const slotAt = (layer: FakeElement, i: number): FakeElement => layer.children[1 + i * 2]!;
const noticeAt = (layer: FakeElement): FakeElement => layer.children[layer.children.length - 1]!;

const BASE: HudView = {
  clock: '00:00', layerName: '第一层', level: 1, xp: 0.2, hp: 100, maxHp: 100, shield: 0,
  gold: 0, cuts: 0, attack: [], support: [], debuffs: [],
};

const boss = (over: Partial<NonNullable<HudView['boss']>> = {}): NonNullable<HudView['boss']> => ({
  name: '猎人', hp: 0.8, note: '带着你剪掉的 6 张卡',
  cuts: ['w_homing', 'w_volley', 'w_fireball', 'w_sweep', 'w_strike', 'p_might'].map(cutMark),
  castIndex: 0, noticeLeft: 0, ...over,
});

describe('BOSS plate lifecycle (R14)', () => {
  it('drops in once and updates cast/banner in place without rebuilding the plate', () => {
    const stage = new FakeElement();
    // The first update is done inside makeStage with cast 0 / no banner.
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update({ ...BASE, boss: boss() });
    const layer = stage.children[0]!.children.find(c => c.className === 'boss')!;
    expect(layer.animateCount).toBe(1);
    const plate = layer.children[0]!;

    hud.update({ ...BASE, boss: boss({ castIndex: 1, noticeLeft: 1 }) });
    // Same root and same plate: no replaceChildren, no second dropIn.
    expect(stage.children[0]!.children.find(c => c.className === 'boss')).toBe(layer);
    expect(layer.children[0]).toBe(plate);
    expect(layer.animateCount).toBe(1);
    // Highlight moved to the second cut slot in place.
    expect(slotAt(layer, 0).style.outline).toBe('');
    expect(slotAt(layer, 1).style.outline).toContain('solid');
    expect(slotAt(layer, 1).style.scale).toBe('1.15');
    // Each cut slot wears the card's own mark and reads out its name on hover (plan U11).
    expect(slotAt(layer, 0).title).toBe('追踪剑');
    expect(slotAt(layer, 1).title).toBe('飞剑连射');
    // The critical banner lives below the cut strip and is visible for its notice window.
    const tag = noticeAt(layer);
    expect(tag.style.top).toBe('240px');
    expect(tag.style.display).toBe('');
    expect(tag.children[0]!.children[0]!.textContent).toBe('临界');

    hud.update({ ...BASE, boss: boss({ castIndex: 1, noticeLeft: 0 }) });
    expect(noticeAt(layer).style.display).toBe('none');
    expect(layer.animateCount).toBe(1);
    expect(layer.children[0]).toBe(plate);
  });

  it('rebuilds and drops in again only when the BOSS itself changes', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update({ ...BASE, boss: boss() });
    const layer = stage.children[0]!.children.find(c => c.className === 'boss')!;
    const firstPlate = layer.children[0]!;
    expect(layer.animateCount).toBe(1);

    hud.update({ ...BASE, boss: boss({ name: '棱镜', cuts: ['w_fireball', 'w_sweep'].map(cutMark), noticeLeft: 0 }) });
    const nextPlate = layer.children[0]!;
    expect(nextPlate).not.toBe(firstPlate);
    expect(layer.animateCount).toBe(2);
    expect(nextPlate.children[0]!.children[0]!.textContent).toBe('棱镜');
  });
});
