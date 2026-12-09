// Area D plan U3/KTD4: the batch sheets grow instead of reallocating, only the
// tail is parked each frame, and the layers hold no stray sprites.
import { describe, expect, it } from 'vitest';
import { Container, Sprite, Texture } from 'pixi.js';
import { makeLayers } from '../../../src/render/fx';
import { makeBatch, type BatchCaps } from '../../../src/render/batch/containers';
import type { BatchAtlas } from '../../../src/render/batch/atlas';

function fakeAtlas(): BatchAtlas {
  const pair = { normal: [Texture.EMPTY], flash: [Texture.EMPTY] };
  return {
    scale: 2,
    crowd: new Map([['chaser', pair], ['dart', pair]]),
    loot: { xp: Texture.EMPTY, gold: [Texture.EMPTY], heal: Texture.EMPTY, magnet: Texture.EMPTY, bomb: Texture.EMPTY },
    foeShots: [Texture.EMPTY],
  };
}

const CAPS: BatchCaps = { crowd: 2, loot: 1, foeShots: 2 };

function setup() {
  const layers = makeLayers();
  const hazards = new Container(), pulls = new Container();
  layers.warnings.addChild(hazards, pulls);
  const pickupSlot = new Container();
  const batch = makeBatch(fakeAtlas(), CAPS, layers, pickupSlot);
  return { layers, hazards, pulls, pickupSlot, batch };
}

describe('makeBatch', () => {
  it('hangs the crowd in the crowd layer and the shots after the hazards and pulls', () => {
    const { layers, hazards, pulls, pickupSlot, batch } = setup();
    expect(batch.crowd.view.parent).toBe(layers.crowd);
    expect(batch.foeShots.view.parent).toBe(layers.warnings);
    const order = layers.warnings.children;
    expect(order.indexOf(batch.foeShots.view)).toBeGreaterThan(order.indexOf(hazards));
    expect(order.indexOf(batch.foeShots.view)).toBeGreaterThan(order.indexOf(pulls));
    expect(pickupSlot.children).toContain(batch.loot.view);
  });

  it('leaves no sprite in the layers it draws', () => {
    const { layers, pickupSlot, batch } = setup();
    expect(batch.leaks()).toBe(0);
    layers.crowd.addChild(new Sprite(Texture.EMPTY));
    expect(batch.leaks()).toBe(1);
    pickupSlot.addChild(new Sprite(Texture.EMPTY));
    expect(batch.leaks()).toBe(2);
  });

  it('never asks the particles to rotate or tint', () => {
    const { batch } = setup();
    for (const sheet of [batch.crowd, batch.loot, batch.foeShots]) {
      expect(sheet.dynamic).toEqual({ position: true, uvs: true, rotation: false, color: false, vertex: false });
    }
  });
});

describe('sheet growth and parking', () => {
  it('grows past the request and never shrinks or replaces old particles', () => {
    const { batch } = setup();
    expect(batch.crowd.all.length).toBe(2);
    const first = batch.crowd.all[0]!;
    batch.ensureCrowd(11);
    expect(batch.crowd.all.length).toBeGreaterThanOrEqual(11);
    expect(batch.crowd.all[0]).toBe(first);
    const grown = batch.crowd.all.length;
    batch.ensureCrowd(3);
    expect(batch.crowd.all.length).toBe(grown);
  });

  it('counts only the growth events as overflow', () => {
    const { batch } = setup();
    expect(batch.overflow).toBe(0);
    batch.ensureCrowd(2);
    expect(batch.overflow).toBe(0);
    batch.ensureCrowd(9);
    expect(batch.overflow).toBe(1);
    batch.ensureCrowd(4);
    expect(batch.overflow).toBe(1);
  });

  it('parks only the tail it placed last frame, and ends the run at the new count', () => {
    const { batch } = setup();
    batch.ensureCrowd(6);
    for (let i = 0; i < 5; i++) { batch.crowd.all[i]!.x = i + 1; batch.crowd.all[i]!.y = i + 1; }
    batch.crowd.parkFrom(5);
    expect(batch.crowd.count).toBe(5);
    batch.crowd.parkFrom(2);
    expect(batch.crowd.count).toBe(2);
    for (let i = 0; i < 2; i++) expect(batch.crowd.all[i]!.x).toBe(i + 1);
    for (let i = 2; i < 5; i++) expect(batch.crowd.all[i]!.x).toBe(-10000);
  });

  it('reports what each sheet drew', () => {
    const { batch } = setup();
    batch.crowd.parkFrom(3);
    batch.loot.parkFrom(2);
    batch.foeShots.parkFrom(1);
    expect(batch.counts()).toEqual({ crowd: 3, loot: 2, foeShots: 1 });
  });
});
