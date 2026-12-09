// The render contract for summons (plan U13, replaced in Area D M2 per KTD13): each kind has its
// own stable figure that is never the hero's or the BOSS's, the eleven are all different, and the
// actors order keeps summons above pickups and below elites and the hero.
import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { SHAPES } from '../../../src/core';
import { ACTOR_ORDER } from '../../../src/render/stage';
import { FIGURES, bodyPolys, composeFigure } from '../../../src/render/summons/figures';
import { makeFigurePool } from '../../../src/render/summons/figure';
import { makeSummonBaker } from '../../../src/render/summons';
import type { SummonInstance } from '../../../src/game';

const SUMMON_IDS = ['w_drone', 'w_turret', 's_bull', 's_duck', 's_firefly', 's_mistletoe', 's_imp', 's_hopper', 's_boar', 's_hero', 's_cerberus'];

describe('summon looks (U13, M2)', () => {
  it('gives the same kind the same figure every time, never the hero\'s or the BOSS\'s outline', () => {
    for (const id of SUMMON_IDS) {
      expect(JSON.stringify(composeFigure(id, 'ally'))).toBe(JSON.stringify(composeFigure(id, 'ally')));
      const outline = JSON.stringify(bodyPolys(FIGURES[id]!, 3));
      for (const name of ['hero', 'boss'] as const) expect(outline).not.toBe(JSON.stringify([SHAPES[name]]));
    }
  });

  it('cuts the eleven kinds as eleven different figures', () => {
    expect(Object.keys(FIGURES).sort()).toEqual([...SUMMON_IDS].sort());
    expect(new Set(SUMMON_IDS.map(id => JSON.stringify(bodyPolys(FIGURES[id]!, 3)))).size).toBe(SUMMON_IDS.length);
  });

  it('draws summons above pickups and below elites and the hero', () => {
    const at = (name: string) => ACTOR_ORDER.indexOf(name as (typeof ACTOR_ORDER)[number]);
    expect(at('summonLayer')).toBeGreaterThan(at('pickupLayer'));
    expect(at('summonLayer')).toBeLessThan(at('eliteLayer'));
    expect(at('summonLayer')).toBeLessThan(at('hero'));
  });

  it('turns a summon immediately on update, not one frame later (review P2-1)', () => {
    const pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), new Container());
    const summon: SummonInstance = {
      id: 1, kind: 'w_turret', cardId: 'w_turret', source: 0, x: 0, y: 0, facing: Math.PI, hp: 1, maxHp: 1, radius: 12,
      timeLeft: 5, maxTime: 5, cooldownLeft: 0, damage: 1,
    };
    pool.begin();
    const figure = pool.acquire(summon);
    figure.update(summon, 0);
    pool.end();
    const turned = figure.view.children.filter(c => c.visible && Math.abs(c.rotation - Math.PI) < 1e-9);
    expect(turned.length).toBeGreaterThan(0);
  });
});
