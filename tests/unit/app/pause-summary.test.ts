// Plan U5: the pause sheet summarizes the build, clamps long lists above the
// buttons, and grows rows that carry `\n` in their value.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, recordHit, type Run } from '../../../src/game';
import { pauseSummary } from '../../../src/app/hud-view';
import { showSheet } from '../../../src/ui';

const CARDS = allCards();

function arena(held: readonly string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
  run.cardStates.length = 0;
  for (const id of held) run.cardStates.push({ card: CARDS.find(card => card.id === id)!, level: 0, source: run.cardStates.length, wait: 0 });
  run.cards.owned = [...held];
  return run;
}

describe('pause build summary (U5)', () => {
  it('says 暂无 for an empty build', () => {
    expect(pauseSummary(arena(), CARDS)).toEqual({ attack: '暂无', support: '暂无', sealed: '暂无', topDamage: '暂无' });
  });

  it('lists a full loadout over two lines and only clips what truly overflows', () => {
    const attack = CARDS.filter(card => card.slot === 'attack').slice(0, 6).map(card => card.id);
    const support = CARDS.filter(card => card.slot === 'support').slice(0, 6).map(card => card.id);
    const held = new Set([...attack, ...support]);
    const run = arena([...attack, ...support]);
    run.cards.sealed = CARDS.filter(card => !held.has(card.id)).slice(0, 12).map(card => card.id);
    const summary = pauseSummary(run, CARDS);
    const names = (ids: readonly string[]) => ids.map(id => `${CARDS.find(card => card.id === id)!.name} Lv1`);
    expect(summary.attack).toBe([names(attack).slice(0, 3).join('、'), names(attack).slice(3).join('、')].join('\n'));
    expect(summary.support).toBe([names(support).slice(0, 3).join('、'), names(support).slice(3).join('、')].join('\n'));
    expect(summary.attack).not.toContain('等 6 张');
    expect(summary.sealed).toContain('等 12 张');
  });

  it('takes the top damage card from the aggregate ranking', () => {
    const run = arena(['w_homing']);
    run.cardStates.push({ card: CARDS.find(card => card.id === 'p_might')!, level: 0, source: 1, wait: 0 });
    recordHit(run.damageRecord, 0, { effective: 70, overkill: 0 });
    recordHit(run.damageRecord, 1, { effective: 30, overkill: 4 });
    const summary = pauseSummary(run, CARDS);
    expect(summary.topDamage).toBe('追踪剑 · 70%');
  });

  it('grows sheet rows that contain a line break so the text stays above the buttons', async () => {
    const stage = new FakeElement();
    void showSheet(stage as unknown as HTMLElement, {
      title: '先歇一下', subtitle: '战斗已经停住', buttons: ['继续'],
      rows: [['攻击卡', '追踪剑 Lv1\n飞剑连射 Lv2'], ['辅助卡', '力量 Lv2']],
    });
    // Sheets only arrive after any previous paper has left (P2-2), so give the
    // microtask queue one turn before reading the built DOM.
    await new Promise(resolve => setTimeout(resolve, 0));
    const layer = stage.children[0]!.children[0]!;
    const results = layer.children.find(node => node.style.top === '214px')!;
    expect(results.style.height).toBe('158px');
    const face = results.children[0]!;
    const multiline = face.children.find(node => node.className.includes('t') && node.textContent.includes('追踪剑'))!;
    expect(multiline.style.whiteSpace).toBe('pre-line');
    // The value keeps its right edge at the value column (x=792) and wraps leftwards
    // across the row; a shrink-to-fit width would wrap it one character at a time.
    expect(multiline.style.left).toBe('792px');
    expect(multiline.style.width).toBe('560px');
  });
});

/** A tiny DOM stand-in: enough nodes, styles and animations for the paper sheets. */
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
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  classList = { toggle() {} };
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
