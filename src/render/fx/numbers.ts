// Damage numbers. Hits close together in place and time add into one number, as
// the crowd renderer's numbers do (render/horde/effects.ts); crits and elite hits
// keep their own look so they stay readable in a crowd.
import { Container, Text, type TextStyleOptions } from 'pixi.js';
import { CARD, GOLD, INK, RED, WINE } from '../../core';
import { watchCreated } from './pooled';

/** What a number says: a plain hit, a crit, a hit on an elite or BOSS, damage to the hero, or a dodge. */
export type NumberKind = 'hit' | 'crit' | 'elite' | 'hurt' | 'dodge';

/** One floating number. */
export interface Floating { x: number; y: number; value: number; kind: NumberKind; age: number }

/** A hit this close to a number just shown adds to it. */
export const MERGE_WITHIN = 44;
/** A number stops taking hits this many seconds after its last one. */
export const MERGE_SECONDS = 0.3;
export const NUMBER_SECONDS = 0.8;

/** Higher wins when hits of different kinds merge. */
const RANK: Readonly<Record<NumberKind, number>> = { hit: 0, crit: 1, elite: 2, hurt: 3, dodge: 3 };

export interface NumberTracker {
  readonly items: readonly Floating[];
  add(x: number, y: number, value: number, kind: NumberKind): void;
  update(dt: number): void;
  /** Drops every live number (used when damage numbers are switched off). */
  clear(): void;
}

/** The merging and ageing, with nothing drawn. At most `max` numbers; the oldest goes first. */
export function makeTracker(max: number): NumberTracker {
  const items: Floating[] = [];
  return {
    items,
    add(x, y, value, kind) {
      if (kind !== 'dodge') {
        for (const n of items) {
          if (n.kind === 'dodge' || n.age > MERGE_SECONDS || Math.abs(n.x - x) > MERGE_WITHIN || Math.abs(n.y - y) > MERGE_WITHIN) continue;
          if ((n.kind === 'hurt') !== (kind === 'hurt')) continue;
          n.value += value;
          n.age = 0;
          if (RANK[kind] > RANK[n.kind]) n.kind = kind;
          return;
        }
      }
      if (items.length >= max) items.shift();
      items.push({ x, y, value, kind, age: 0 });
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        items[i]!.age += dt;
        if (items[i]!.age >= NUMBER_SECONDS) items.splice(i, 1);
      }
    },
    clear() { items.length = 0; },
  };
}

const STYLES: Readonly<Record<NumberKind, TextStyleOptions>> = {
  hit: { fontFamily: 'sans-serif', fontWeight: '700', fontSize: 18, fill: INK, stroke: { color: CARD, width: 4 } },
  crit: { fontFamily: 'sans-serif', fontWeight: '900', fontSize: 28, fill: RED, stroke: { color: CARD, width: 5 } },
  elite: { fontFamily: 'sans-serif', fontWeight: '900', fontSize: 24, fill: GOLD, stroke: { color: INK, width: 5 } },
  hurt: { fontFamily: 'sans-serif', fontWeight: '900', fontSize: 24, fill: WINE, stroke: { color: CARD, width: 5 } },
  dodge: { fontFamily: 'sans-serif', fontWeight: '700', fontSize: 20, fill: INK, stroke: { color: CARD, width: 4 } },
};

export interface Numbers {
  view: Container;
  add(x: number, y: number, value: number, kind: NumberKind): void;
  update(dt: number): void;
  /** Turns damage numbers on/off; disabling clears them at once but keeps "闪避" (plan U6/KTD6). */
  configure(options: { enabled: boolean }): void;
  /** How many numbers are showing. */
  showing(): number;
  /** Text objects made since startup; the pool keeps this at zero. */
  created(): number;
}

/** The numbers as drawn text: a fixed pool, each floating up as it ages. */
export function makeNumbers(max: number): Numbers {
  const view = new Container(), tracker = makeTracker(max);
  const pool = Array.from({ length: max }, () => {
    const text = new Text({ text: '', style: STYLES.hit });
    text.anchor.set(0.5);
    text.visible = false;
    view.addChild(text);
    return { text, shown: '' };
  });
  const created = watchCreated(view);
  function sync(): void {
    const list = tracker.items;
    list.forEach((n, i) => {
      const s = pool[i]!, label = n.kind === 'dodge' ? '闪避' : String(n.value), key = `${n.kind}:${label}`;
      if (s.shown !== key) {
        s.text.text = label;
        s.text.style = STYLES[n.kind];
        s.shown = key;
      }
      const k = n.age / NUMBER_SECONDS, pop = n.age < 0.1 ? 1 + (1 - n.age / 0.1) * 0.35 : 1;
      s.text.visible = true;
      s.text.position.set(n.x, n.y - 14 - n.age * 40);
      s.text.scale.set(pop);
      s.text.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    });
    for (let i = list.length; i < pool.length; i++) pool[i]!.text.visible = false;
  }
  let enabled = true;
  return {
    view,
    add(x, y, value, kind) {
      // "闪避" is feedback, not a damage number; it survives the switch (AS2).
      if (!enabled && kind !== 'dodge') return;
      tracker.add(x, y, value, kind);
    },
    update(dt) { tracker.update(dt); sync(); },
    configure(options) {
      enabled = options.enabled;
      if (!enabled) { tracker.clear(); sync(); }
    },
    showing: () => tracker.items.length,
    created,
  };
}
