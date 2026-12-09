// The eleven summons as layered paper (Area D plan KTD11/KTD12). Each figure is a
// registry entry keyed by card id: geometry here, size and accent colours in
// data/summon_looks.json, state in the SummonInstance fields. Nothing branches on
// a card id; figurePose reads the tags below.
//
// Tags figurePose animates: rotor_a rotor_b (drone), barrel (turret recoil), beak (duck
// jab), wing wing_r glow (firefly), petal (mistletoe), spark alarm_a alarm_b (imp), trail1..3
// (bull), ear_l ear_r (hopper), ring (boar), blade halo (hero), flame (hound heads).
import { regular, star, type Point } from '../../core';
import { PALETTE, SUMMON_LOOKS, type CampLook, type SummonLooks } from '../../content';
import {
  JAG, LIFT, centre, circle, ellipse, grow, limb, mirror, part, rect, reach, shift, slender, turnPoly, zigzag,
  type PartLayer, type PartSpec, type Poly, type Role,
} from './parts';

/** How a figure walks: bobbing, swaying side to side, or not at all unless the summon moves. */
export type Gait = 'bob' | 'waddle';

/** One summon's layered paper. */
export interface FigureSpec {
  gait: Gait;
  /** True when a BOSS or elite can cut this card into an enemy summon (cards whose boss prototype is summon). */
  hostile: boolean;
  parts: readonly PartSpec[];
}

const tri = (a: Point, b: Point, c: Point): Poly => [a, b, c];
const pair = (poly: Poly): [Poly, Poly] => [poly, mirror(poly)];
const eyes = (x: number, y: number, r = 0.1): readonly Poly[] => [shift(circle(r, 8), x, -y), shift(circle(r, 8), x, y)];
const ground = (id: string, rx: number, ry: number, x = 0.15, y = 0.2): PartSpec =>
  part(id, 'shadow', 'shade', [ellipse(rx, ry)], { follow: 'fixed', at: [x, y], alpha: 0.3 });

function drone(): FigureSpec {
  const tips: Point[] = [[0.95, 0.95], [0.95, -0.95], [-0.95, 0.95], [-0.95, -0.95]];
  return {
    gait: 'bob', hostile: true,
    parts: [
      ground('shadow', 1.2, 0.62, 0.1, 0.55),
      part('arms', 'body', 'shade', tips.map(t => limb([0, 0], t, 0.16)), { alpha: 1 }),
      part('rotor_a', 'body', 'trim', tips.map(t => shift(circle(0.42, 14), t[0], t[1])), { tag: 'rotor_a', alpha: 0.62 }),
      part('rotor_b', 'body', 'trim', tips.map(t => shift(turnPoly(ellipse(0.55, 0.16, 12), Math.atan2(t[1], t[0])), t[0], t[1])), { tag: 'rotor_b', alpha: 0.62 }),
      part('hull', 'body', 'body', [regular(6, 0.6, 0)], { main: true }),
      part('lens', 'detail', 'accent', [shift(circle(0.22, 10), 0.34, 0)]),
      part('screws', 'detail', 'mark', [shift(circle(0.07, 6), -0.3, -0.25), shift(circle(0.07, 6), -0.3, 0.25), shift(circle(0.07, 6), 0, 0.42), shift(circle(0.07, 6), 0, -0.42)]),
    ],
  };
}

function turret(): FigureSpec {
  const nails = [0.7, 2.3, 3.9, 5.5].map(a => shift(turnPoly(tri([0.28, 0], [-0.1, -0.22], [-0.1, 0.22]), a), Math.cos(a) * 1.3, Math.sin(a) * 1.3));
  return {
    gait: 'bob', hostile: true,
    parts: [
      ground('shadow', 1.4, 0.85, 0.2, 0.25),
      part('nails', 'detail', 'mark', nails, { follow: 'fixed' }),
      part('base', 'body', 'shade', [regular(8, 1.0, Math.PI / 8)], { follow: 'upright', main: true }),
      part('tower', 'body', 'body', [rect(-0.55, -0.5, 0.5, 0.5)]),
      part('barrel', 'body', 'mark', [rect(0, -0.17, 1.7, 0.17)], { at: [0.25, 0], tag: 'barrel' }),
      part('muzzle', 'detail', 'accent', [rect(1.45, -0.24, 1.75, 0.24)], { at: [0.25, 0], tag: 'barrel' }),
      part('hatch', 'detail', 'trim', [circle(0.24, 10)], { at: [-0.1, 0] }),
    ],
  };
}

function bull(): FigureSpec {
  const hornCurve: Poly = [[0.55, 0.3], [0.95, 0.6], [1.3, 1.05], [1.75, 0.95], [1.3, 0.5], [0.95, 0.28]];
  return {
    gait: 'bob', hostile: false,
    parts: [
      ground('shadow', 1.7, 1.0, 0.0, 0.3),
      part('trail1', 'fx', 'trim', [rect(-2.3, -0.6, -1.3, 0.6)], { tag: 'trail1' }),
      part('trail2', 'fx', 'trim', [rect(-3.3, -0.5, -2.45, 0.5)], { tag: 'trail2' }),
      part('trail3', 'fx', 'trim', [rect(-4.2, -0.4, -3.45, 0.4)], { tag: 'trail3' }),
      part('tail', 'body', 'mark', [limb([-1.1, 0], [-1.6, 0.2], 0.14), shift(star(4, 0.34, 0.12, 0), -1.75, 0.2)]),
      part('horns', 'body', 'trim', pair(hornCurve)),
      part('body', 'body', 'body', [shift(ellipse(1.1, 0.8, 18), -0.15, 0)], { main: true }),
      part('head', 'body', 'body', [shift(ellipse(0.52, 0.46, 12), 0.88, 0)]),
      part('spots', 'detail', 'trim', [shift(ellipse(0.28, 0.16, 8), -0.45, -0.35), shift(ellipse(0.28, 0.16, 8), -0.45, 0.35), shift(ellipse(0.2, 0.14, 8), -1.0, 0)]),
      part('face', 'detail', 'mark', [...eyes(1.0, 0.24, 0.09), shift(circle(0.08, 6), 1.38, -0.12), shift(circle(0.08, 6), 1.38, 0.12)]),
    ],
  };
}

function duck(): FigureSpec {
  const wing = turnPoly(ellipse(0.6, 0.3, 12), 0.4);
  return {
    gait: 'waddle', hostile: true,
    parts: [
      ground('shadow', 1.0, 0.65, 0.05, 0.2),
      part('tail', 'body', 'trim', [tri([-0.8, -0.1], [-1.7, -0.7], [-1.2, 0.2])]),
      part('wings', 'body', 'trim', [shift(wing, -0.2, -0.85), shift(mirror(wing), -0.2, 0.85)]),
      part('body', 'body', 'body', [shift(ellipse(0.92, 0.82, 16), -0.1, 0)], { main: true }),
      part('head', 'body', 'body', [shift(circle(0.46, 12), 0.68, 0)]),
      part('beak', 'body', 'accent', [tri([0, -0.3], [0.85, 0], [0, 0.3])], { at: [1.0, 0], tag: 'beak' }),
      part('eyes', 'detail', 'mark', eyes(0.84, 0.24, 0.09)),
      part('feathers', 'detail', 'trim', [shift(ellipse(0.4, 0.14, 8), -0.45, 0)]),
    ],
  };
}

function firefly(): FigureSpec {
  const wing = shift(turnPoly(shift(ellipse(0.72, 0.3, 12), 0, -0.42), -0.45), -0.05, -0.1);
  return {
    gait: 'bob', hostile: true,
    parts: [
      ground('shadow', 0.8, 0.5, 0.1, 0.5),
      part('glow_halo', 'fx', 'accent', [shift(circle(0.8, 14), -0.95, 0)], { alpha: 0.32, tag: 'glow' }),
      part('wing_l', 'body', 'trim', [wing], { alpha: 0.7, tag: 'wing' }),
      part('wing_r', 'body', 'trim', [mirror(wing)], { alpha: 0.7, tag: 'wing_r' }),
      part('body', 'body', 'body', [shift(ellipse(0.62, 0.5, 14), 0, 0), shift(ellipse(0.72, 0.34, 12), -0.85, 0)], { main: true }),
      part('head', 'body', 'body', [shift(circle(0.3, 10), 0.58, 0)]),
      part('glow_core', 'detail', 'accent', [shift(circle(0.36, 12), -0.95, 0)], { tag: 'glow' }),
      part('eyes', 'detail', 'mark', eyes(0.72, 0.14, 0.07)),
    ],
  };
}

function mistletoe(): FigureSpec {
  const tendril = (side: number): Poly => limb([0.5, 0], [1.9, side * 0.55], 0.15);
  return {
    gait: 'bob', hostile: false,
    parts: [
      ground('shadow', 1.5, 1.05, 0.1, 0.2),
      part('roots', 'detail', 'shade', [zigzag(regular(8, 1.05, 0.2), 1, 0.16)], { follow: 'fixed' }),
      part('tendrils', 'body', 'shade', [tendril(1), tendril(-1)]),
      part('leaves', 'body', 'body', [star(6, 1.4, 0.55, 0)], { tag: 'petal', main: true }),
      part('veins', 'detail', 'trim', [star(6, 0.82, 0.3, Math.PI / 6)], { tag: 'petal' }),
      part('bud', 'detail', 'accent', [circle(0.28, 10)], { tag: 'petal' }),
    ],
  };
}

function imp(): FigureSpec {
  const horn = tri([0.2, -0.3], [1.0, -1.25], [0.8, -0.1]);
  const shape: Poly[] = [shift(ellipse(0.78, 0.64, 14), -0.05, 0), shift(circle(0.5, 12), 0.5, 0)];
  return {
    gait: 'bob', hostile: false,
    parts: [
      ground('shadow', 0.95, 0.55, 0.0, 0.2),
      part('tail', 'body', 'mark', [limb([-0.7, 0], [-1.45, 0.3], 0.1), shift(turnPoly(tri([0.35, 0], [-0.2, -0.28], [-0.2, 0.28]), 0.3), -1.65, 0.34)]),
      part('horns', 'body', 'accent', pair(horn)),
      part('body', 'body', 'body', [shape[0]!], { main: true }),
      part('head', 'body', 'body', [shape[1]!]),
      part('fuse', 'detail', 'mark', [limb([0.15, 0], [0.5, 0.0], 0.08)]),
      part('spark', 'detail', 'accent', [star(4, 0.5, 0.17, 0)], { at: [0.45, 0], tag: 'spark' }),
      part('eyes', 'detail', 'mark', eyes(0.82, 0.22, 0.08)),
      part('alarm_a', 'fx', 'trim', shape, { alpha: 0.88, tag: 'alarm_a' }),
      part('alarm_b', 'fx', 'accent', shape, { alpha: 0.88, tag: 'alarm_b' }),
    ],
  };
}

function hopper(): FigureSpec {
  const ear = turnPoly(shift(ellipse(0.8, 0.17, 12), -0.8, 0), 0.8);
  return {
    gait: 'bob', hostile: false,
    parts: [
      ground('shadow', 1.1, 0.66, 0.0, 0.3),
      part('ear_l', 'body', 'body', [ear], { at: [-0.05, -0.3], tag: 'ear_l' }),
      part('ear_r', 'body', 'body', [mirror(ear)], { at: [-0.05, 0.3], tag: 'ear_r' }),
      part('tail', 'body', 'trim', [shift(circle(0.3, 10), -1.02, 0)]),
      part('body', 'body', 'body', [shift(ellipse(0.88, 0.64, 16), -0.1, 0)], { main: true }),
      part('head', 'body', 'body', [shift(circle(0.42, 12), 0.68, 0)]),
      part('inner', 'detail', 'accent', [shift(turnPoly(ellipse(0.4, 0.07, 8), 0.8), -0.55, -0.8), shift(turnPoly(ellipse(0.4, 0.07, 8), -0.8), -0.55, 0.8)], { at: [0, 0] }),
      part('face', 'detail', 'mark', [...eyes(0.82, 0.2, 0.08), shift(circle(0.07, 6), 1.08, 0)]),
    ],
  };
}

function boar(): FigureSpec {
  const crystal = (i: number): Poly => {
    const a = (Math.PI * 2 * i) / 6 + 0.26;
    return shift(turnPoly(regular(4, 0.34, 0), a), Math.cos(a) * 1.55, Math.sin(a) * 1.55);
  };
  const tusk = tri([0, 0], [0.75, -0.12], [0.2, 0.2]);
  return {
    gait: 'bob', hostile: false,
    parts: [
      ground('shadow', 1.5, 1.15, 0.0, 0.25),
      part('ring_blue', 'body', 'accent', [0, 2, 4].map(crystal), { follow: 'upright', tag: 'ring' }),
      part('ring_card', 'body', 'trim', [1, 3, 5].map(crystal), { follow: 'upright', tag: 'ring' }),
      part('ears', 'body', 'shade', [tri([0.2, -0.85], [-0.2, -1.2], [-0.35, -0.7]), tri([0.2, 0.85], [-0.2, 1.2], [-0.35, 0.7])]),
      part('body', 'body', 'body', [circle(1.0, 18)], { main: true }),
      part('snout', 'body', 'shade', [shift(ellipse(0.42, 0.34, 12), 0.98, 0)]),
      part('tusks', 'body', 'trim', [shift(tusk, 1.0, -0.3), shift(mirror(tusk), 1.0, 0.3)]),
      part('face', 'detail', 'mark', [...eyes(0.55, 0.38, 0.1), shift(circle(0.06, 6), 1.3, -0.1), shift(circle(0.06, 6), 1.3, 0.1)]),
    ],
  };
}

function hero(): FigureSpec {
  const cape: Poly = [[-0.3, -0.95], [-1.9, -1.4], [-1.45, 0], [-1.9, 1.4], [-0.3, 0.95]];
  const shield: Poly = [[0.8, -0.95], [1.05, 0], [0.8, 0.95], [-0.5, 0.85], [-0.85, 0], [-0.5, -0.85]];
  const sword: Poly = [[2.0, 0], [1.7, -0.17], [0, -0.12], [0, 0.12], [1.7, 0.17]];
  return {
    gait: 'bob', hostile: true,
    parts: [
      ground('shadow', 1.9, 1.2, 0.0, 0.3),
      part('halo', 'fx', 'accent', Array.from({ length: 12 }, (_, i): Poly => shift(regular(4, 0.17, 0), Math.cos((Math.PI * i) / 6) * 1.7, Math.sin((Math.PI * i) / 6) * 1.7)), { follow: 'upright', tag: 'halo' }),
      part('cape', 'body', 'trim', [cape]),
      part('shield', 'body', 'body', [shield], { main: true }),
      part('helm', 'body', 'shade', [shift(circle(0.5, 12), 0.05, 0)]),
      part('blade', 'body', 'trim', [sword], { at: [0.7, 0.8], tag: 'blade' }),
      part('guard', 'detail', 'mark', [rect(-0.06, -0.4, 0.12, 0.4)], { at: [0.7, 0.8], tag: 'blade' }),
      part('crest', 'detail', 'accent', [tri([0.45, 0], [-0.05, -0.2], [-0.05, 0.2])], { at: [0.05, 0] }),
      part('rim', 'detail', 'trim', [grow(shield, 0.58)]),
    ],
  };
}

function cerberus(): FigureSpec {
  const head: Poly[] = [shift(ellipse(0.52, 0.42, 12), 0.2, 0), rect(0.5, -0.2, 0.95, 0.2), tri([0.1, -0.4], [-0.1, -0.75], [0.4, -0.45]), tri([0.1, 0.4], [-0.1, 0.75], [0.4, 0.45])];
  return {
    gait: 'bob', hostile: true,
    parts: [
      ground('shadow', 2.0, 1.4, 0.0, 0.35),
      part('ridge', 'body', 'shade', [star(10, 1.3, 0.95, 0)]),
      part('body', 'body', 'body', [circle(0.98, 18)], { main: true }),
      part('heads', 'body', 'body', head, { at: [1.0, 0], repeat: 'heads' }),
      part('chest', 'detail', 'trim', [star(5, 0.46, 0.2, 0)]),
      part('eyes', 'detail', 'mark', eyes(0.4, 0.2, 0.08), { at: [1.0, 0], repeat: 'heads' }),
      part('flames', 'fx', 'accent', [tri([0.9, -0.3], [1.85, 0], [0.9, 0.3])], { at: [1.0, 0], repeat: 'heads', tag: 'flame' }),
    ],
  };
}

/** The registry: card id to layered paper. A test keeps its keys exactly equal to the summon cards. */
export const FIGURES: Readonly<Record<string, FigureSpec>> = {
  w_drone: drone(), w_turret: turret(), s_bull: bull(), s_duck: duck(), s_firefly: firefly(), s_mistletoe: mistletoe(),
  s_imp: imp(), s_hopper: hopper(), s_boar: boar(), s_hero: hero(), s_cerberus: cerberus(),
};

/** The look for a card id that has no figure of its own (a fixture, a future card): a plain paper disc. */
const GENERIC: FigureSpec = {
  gait: 'bob', hostile: false,
  parts: [ground('shadow', 1.1, 0.7), part('body', 'body', 'body', [circle(1.0, 14)], { main: true }), part('mark', 'detail', 'mark', [shift(circle(0.2, 8), 0.4, 0)])],
};

/** The figure for a kind; an unknown kind falls back to the plain disc rather than crashing. */
export function figureFor(kind: string): FigureSpec {
  return FIGURES[kind] ?? GENERIC;
}

/** Which side a summon fights for. */
export type Camp = 'ally' | 'enemy';

/** A part ready to bake: pixels and a colour, no roles left. */
export interface ComposedPart {
  id: string;
  layer: PartLayer;
  follow: PartSpec['follow'];
  tag?: string;
  repeat?: 'heads';
  /** Pixel position of the part's pivot, relative to the figure's centre. */
  at: Point;
  polys: readonly Poly[];
  color: string;
  alpha: number;
  lift: number;
  jag: number;
  /** True for the edge paper and serrated base added under the main part. */
  underlay: boolean;
}

/** How much larger the edge paper under the main part is. */
const EDGE_GROW = 1.1, SAW_GROW = 1.1, SAW_TOOTH = 0.12;
/** The enemy's two slanting ink cuts: half-length share of the body reach, width, tilt and spacing. */
const CUT_LONG = 0.85, CUT_WIDE = 0.09, CUT_TILT = 0.62, CUT_GAP = 0.3;

function colourOf(role: Role, camp: CampLook, accent: string): string {
  const name = role === 'body' ? camp.body : role === 'trim' ? camp.trim : role === 'shade' ? camp.shade : role === 'mark' ? camp.mark : camp.accent ?? accent;
  return PALETTE[name]!;
}

/**
 * The paper a figure is cut from on one side: the spec's parts in draw order (ground first,
 * then body, detail, fx), scaled to pixels, with the main part's edge paper under the body
 * and, on the enemy side, a saw-edged wine base and two ink cuts across it.
 */
export function composeFigure(kind: string, camp: Camp, looks: SummonLooks = SUMMON_LOOKS): ComposedPart[] {
  const spec = figureFor(kind), look = looks.figures[kind], side = looks.camps[camp];
  const accent = look?.accent ?? 'gold', px = looks.states.unit * (look?.scale ?? 1);
  const make = (p: PartSpec, over: Partial<ComposedPart> = {}): ComposedPart => ({
    id: p.id, layer: p.layer, follow: p.follow, ...(p.tag === undefined ? {} : { tag: p.tag }), ...(p.repeat === undefined ? {} : { repeat: p.repeat }),
    at: [p.at[0] * px, p.at[1] * px], polys: p.polys.map(poly => grow(poly, px)), color: colourOf(p.role, side, accent),
    alpha: p.alpha, lift: LIFT[p.layer], jag: p.layer === 'body' && !slender(p.polys) ? JAG.broad : JAG.fine, underlay: false, ...over,
  });
  const main = spec.parts.find(p => p.main === true);
  const base: ComposedPart[] = [], marks: ComposedPart[] = [];
  if (main) {
    const edge = camp === 'enemy' ? main.polys.map(poly => zigzag(poly, SAW_GROW, SAW_TOOTH)) : main.polys.map(poly => grow(poly, EDGE_GROW));
    const { tag: _tag, ...bare } = main;
    base.push(make({ ...bare, id: `${main.id}_edge`, layer: 'body', role: 'trim', polys: edge }, { underlay: true, lift: LIFT.body }));
    if (camp === 'enemy') {
      const r = reach(main.polys) * CUT_LONG, mid = centre(main.polys[0]!);
      for (const [i, sign] of [[0, 1], [1, -1]] as const) {
        const strip = shift(turnPoly(rect(-r, -CUT_WIDE, r, CUT_WIDE), sign * CUT_TILT), mid[0], mid[1] + (i === 0 ? -CUT_GAP : CUT_GAP));
        marks.push(make({ ...bare, id: `cut_${i}`, layer: 'detail', role: 'mark', polys: [strip], main: false }, { underlay: true, lift: LIFT.detail }));
      }
    }
  }
  const own = spec.parts.map(p => make(p));
  const ordered = (layer: PartLayer): ComposedPart[] => own.filter(p => p.layer === layer);
  const fixedRig = own.filter(p => p.follow === 'fixed' && p.layer !== 'shadow');
  const rig = (layer: PartLayer): ComposedPart[] => ordered(layer).filter(p => p.follow !== 'fixed');
  return [...ordered('shadow'), ...fixedRig, ...base, ...rig('body'), ...rig('detail'), ...marks, ...rig('fx')];
}

/** The polygons that make up a figure's outline in figure units: every body-layer part, heads placed. */
export function bodyPolys(spec: FigureSpec, heads: number): Poly[] {
  const out: Poly[] = [];
  for (const p of spec.parts) {
    if (p.layer !== 'body') continue;
    for (const poly of p.polys) {
      if (p.repeat === 'heads') {
        for (let i = 0; i < heads; i++) out.push(shift(turnPoly(shift(poly, p.at[0], p.at[1]), (Math.PI * 2 * i) / heads), 0, 0));
      } else out.push(shift(poly, p.at[0], p.at[1]));
    }
  }
  return out;
}
