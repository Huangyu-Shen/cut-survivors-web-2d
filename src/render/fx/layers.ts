// The battle's drawing order (plan R16). Bottom to top:
//   zones    ground, friendly soft areas and walls, warden auras
//   crowd    the ordinary enemy crowd
//   strikes  friendly flying blades, orbiting blades, attack effects and the paper the player scatters
//   warnings enemy warnings, the BOSS pull and enemy shots
//   actors   pickups, summons, merchant, portal, elites, the BOSS and the hero
//   bursts   enemy impacts, elites and the BOSS coming apart, level-ups
//   numbers  damage numbers, always on top
// Each layer has an explicit zIndex so the order holds whatever is added later.
import { Container } from 'pixi.js';

/** The layers from bottom to top. */
export const LAYER_ORDER = ['zones', 'crowd', 'strikes', 'warnings', 'actors', 'bursts', 'numbers'] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

/** Gap between layers' zIndex, so a layer's own children can be ordered inside it. */
export const LAYER_STEP = 10;

export type Layers = Readonly<Record<LayerName, Container>> & { readonly root: Container };

/** The seven layer containers inside one sorted root, in drawing order. */
export function makeLayers(): Layers {
  const root = new Container();
  root.sortableChildren = true;
  const made = {} as Record<LayerName, Container>;
  LAYER_ORDER.forEach((name, i) => {
    const layer = new Container();
    layer.label = name;
    layer.zIndex = i * LAYER_STEP;
    root.addChild(layer);
    made[name] = layer;
  });
  return { ...made, root };
}
