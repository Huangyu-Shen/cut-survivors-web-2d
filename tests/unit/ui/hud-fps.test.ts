// The corner frame readout: only shown while the performance monitor is on, and
// parked above the clock card rather than over it.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeHud, type HudView } from '../../../src/ui';

function view(overrides: Partial<HudView> = {}): HudView {
  return {
    clock: '00:12', layerName: '青竹坞', level: 1, xp: 0.4, hp: 80, maxHp: 100, shield: 0,
    gold: 10, cuts: 3, attack: [], support: [], debuffs: [], ...overrides,
  };
}

function walk(node: FakeElement, out: FakeElement[] = []): FakeElement[] {
  out.push(node);
  for (const child of node.children) walk(child, out);
  return out;
}

const frameReadouts = (stage: FakeElement) => walk(stage).filter(node => node.textContent.endsWith(' 帧'));

describe('hud frame readout', () => {
  it('stays hidden until the monitor supplies a rate, then shows the rounded count', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update(view());
    expect(frameReadouts(stage)).toHaveLength(0);

    hud.update(view({ fps: 59.6 }));
    const shown = frameReadouts(stage);
    expect(shown).toHaveLength(1);
    expect(shown[0]!.textContent).toBe('60 帧');
    // label → face → paper box
    const card = shown[0]!.parent!.parent!;
    expect(card.className).toBe('pp');
    expect(parseFloat(card.style.top) + parseFloat(card.style.height)).toBeLessThanOrEqual(38);
  });

  it('goes away again when the monitor is turned off', () => {
    const stage = new FakeElement();
    const hud = makeHud(stage as unknown as HTMLElement);
    hud.update(view({ fps: 60 }));
    expect(frameReadouts(stage)).toHaveLength(1);
    hud.update(view());
    expect(frameReadouts(stage)).toHaveLength(0);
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
  parent: FakeElement | undefined;
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  classList = { toggle() {} };
  onmouseenter?: () => void;
  onmouseleave?: () => void;
  onfocus?: () => void;
  onblur?: () => void;
  append(...nodes: FakeElement[]) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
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
