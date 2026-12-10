// Cut paper in the DOM, ported from art/art-direction.html, style B (the approved
// look). Every panel of the interface is made here, so edges, shadows and grain
// stay the same everywhere. Sizes are in the 1600×900 logical stage.
import { BLUE, CARD, INK, RED, SHAPES, TABLE, WINE, flattenPath, rough, scrapAt, type Point, type ShapeName } from '../core';
import { ENEMY, MISC_ICONS, SCHOOL_COLORS, iconPath, iconSvg, type CutMark } from '../content';
import { whenPapersClear } from './motion';

export { BLUE, CARD, GOLD, INK, MID, ORANGE, PAPER, RED, SAGE, SHAPES, TABLE, WINE, hash, rough, scrapAt, type Point, type Scrap, type ShapeName } from '../core';

export const polygon = (points: readonly Point[]): string => `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

let grainUrl = '';
/** The paper grain as a repeating background image, painted once. */
export function grain(): string {
  if (grainUrl) return grainUrl;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 300;
  const c = canvas.getContext('2d')!;
  let s = 23;
  const between = (a: number, b: number) => a + (((s = (s * 16807) % 2147483647) - 1) / 2147483646) * (b - a);
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = between(0, 1) < 0.5 ? `rgba(90,70,45,${between(0.03, 0.11)})` : `rgba(255,255,255,${between(0.2, 0.6)})`;
    c.fillRect(between(0, 300), between(0, 300), between(0.6, 2.2), between(0.6, 1.2));
  }
  c.strokeStyle = 'rgba(110,90,60,.09)';
  for (let i = 0; i < 90; i++) {
    const x = between(0, 280), y = between(0, 280);
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + between(-14, 14), y + between(-14, 14), x + between(-18, 18), y + between(-18, 18)); c.stroke();
  }
  return (grainUrl = `url(${canvas.toDataURL()})`);
}

/** A new element with a class, a parent and optional text. */
export function el(className: string, parent?: Element, text?: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

/** Puts a node at a place on the stage. */
export function at<T extends HTMLElement>(node: T, x: number, y: number, w?: number, h?: number): T {
  Object.assign(node.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, width: w === undefined ? '' : `${w}px`, height: h === undefined ? '' : `${h}px` });
  return node;
}

export interface PaperOptions { color?: string; lift?: number; jag?: number; rotate?: number }

/**
 * One piece of paper. Returns the outer element (move and animate it) and its
 * face (put content in it; positions inside are from the piece's corner).
 */
export function paper(parent: Element, x: number, y: number, w: number, h: number, options: PaperOptions = {}): { box: HTMLDivElement; face: HTMLDivElement } {
  const { color = CARD, lift = 7, jag = 1.6, rotate = 0 } = options;
  const box = at(el('pp', parent), x, y, w, h);
  // One shadow per piece: the old second drop-shadow doubled the filter cost of
  // every animated sheet for almost no look (Area F U3).
  box.style.filter = `drop-shadow(${lift * 0.75}px ${lift}px 0 rgba(55,38,18,.20))`;
  if (rotate) box.style.rotate = `${rotate}rad`;
  const face = el('pp-face', box);
  face.style.clipPath = polygon(rough([[0, 0], [w, 0], [w, h], [0, h]], jag));
  face.style.background = `${grain()}, ${color}`;
  return { box, face };
}

/** A paper shape of radius r centred at (x, y). */
export function shape(parent: Element, name: ShapeName, x: number, y: number, r: number, color: string, lift = 6, rotate = 0): HTMLDivElement {
  const half = r * 1.7;
  const piece = paper(parent, x - half, y - half, half * 2, half * 2, { color, lift, jag: 0, rotate });
  piece.face.style.clipPath = polygon(rough(SHAPES[name].map(([px, py]): Point => [half + px! * r, half + py! * r]), 0.9));
  return piece.box;
}

/**
 * Builds the SVG `path()` clip string for one icon inside a `half*2 × half*2`
 * paper square. Icon coordinates live in `[0, 512]`, so mapping into
 * `[pad, span - pad]` centres the glyph instead of shifting it into the
 * bottom-right quadrant.
 */
export function markIconPath(iconName: string, half: number): string {
  const span = half * 2, pad = Math.min(2, span * 0.04), inner = Math.max(1, span - pad * 2);
  return flattenPath(iconPath(iconName))
    .map(poly => rough(poly.map(([px, py]): Point => [pad + (px / 512) * inner, pad + (py / 512) * inner]), 0.8))
    .map(poly => `M${poly.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z`)
    .join('');
}

/** A card's own icon, cut from its school's paper — the mark every card wears (plan U11). */
export function markIcon(parent: Element, mark: CutMark, x: number, y: number, r: number, lift = 6, rotate = 0): HTMLDivElement {
  const half = r * 1.35;
  const piece = paper(parent, x - half, y - half, half * 2, half * 2, { color: SCHOOL_COLORS[mark.school], lift, jag: 0, rotate });
  piece.face.style.clipPath = `path("${markIconPath(mark.icon, half)}")`;
  piece.box.title = mark.name;
  piece.box.setAttribute('aria-label', mark.name);
  return piece.box;
}

/** What a face wears: a card's own mark, or a plain cut shape for non-cards (plan U11). */
export type FaceMark = { kind: 'card'; mark: CutMark } | { kind: 'shape'; shape: ShapeName };

/** Draw a face mark: the card's icon on its school paper, or a plain cut shape. */
export function faceMark(parent: Element, face: FaceMark, x: number, y: number, r: number, color: string, lift = 6, rotate = 0): HTMLDivElement {
  return face.kind === 'card'
    ? markIcon(parent, face.mark, x, y, r, lift, rotate)
    : shape(parent, face.shape, x, y, r, color, lift, rotate);
}

/** A strip of masking tape centred at (x, y). */
export function tape(parent: Element, x: number, y: number, w: number, rotate: number): HTMLDivElement {
  const piece = paper(parent, x - w / 2, y - 10, w, 20, { lift: 0, jag: 1.8, rotate });
  piece.face.style.background = 'rgba(214,190,130,.75)';
  return piece.box;
}

/** A line of text with its top-left (or centre, or right edge) at (x, y). */
export function label(parent: Element, text: string, x: number, y: number, className: string, align: 'left' | 'center' | 'right' = 'left'): HTMLDivElement {
  const node = at(el(`t ${className}`, parent, text), x, y);
  if (align !== 'left') node.style.translate = align === 'center' ? '-50% 0' : '-100% 0';
  return node;
}

/** A clickable area at a place on the stage; draw paper inside it. */
export function button(parent: Element, x: number, y: number, w: number, h: number, className = 'lifts'): HTMLButtonElement {
  const node = at(document.createElement('button'), x, y, w, h);
  node.type = 'button';
  node.className = `hit ${className}`;
  parent.append(node);
  return node;
}

/** A sheet of table paper that slides over the battle. Put content in its layer. */
export async function sheet(stage: Element): Promise<{ screen: HTMLDivElement; layer: HTMLDivElement }> {
  // A new paper only arrives once the previous one has fully left (P2-2).
  await whenPapersClear();
  const screen = el('screen', stage), layer = el('in', screen);
  screen.style.background = `${grain()}, ${TABLE}`;
  // The old rough clip-path ran over the whole 3400×2250 sheet on every
  // transition; only its top edge is ever seen, so keep just a small torn strip
  // there (Area F U3).
  const edge = at(el('', screen), 0, -26, 3400, 44);
  edge.style.background = `${grain()}, ${TABLE}`;
  edge.style.clipPath = polygon(rough([[0, 44], [0, 14], [3400, 10], [3400, 44]], 4));
  return { screen, layer };
}

/** A cut card taped down, centred at (x, y): its own icon on its school's paper (plan U11). */
export function taped(parent: Element, mark: CutMark, x: number, y: number, tilt: number): HTMLDivElement {
  const node = at(el('', parent), x, y, 0, 0);
  const scrap = paper(node, -28, -35, 56, 70, { lift: 5, jag: 1, rotate: tilt });
  markIcon(scrap.face, mark, 28, 36, 16, 2);
  tape(node, 0, -34, 36, tilt * 2 - 0.1);
  return node;
}

/** The BOSS: three layers of paper turning against each other, wearing the cut cards. */
export function bossFigure(parent: Element, x: number, y: number, r: number, cuts: readonly CutMark[]): HTMLDivElement {
  const node = at(el('', parent), x, y, 0, 0);
  const body = el('breathe', node);
  shape(body, 'boss', 0, 0, r, ENEMY.boss_layers[0]!, 16).classList.add('turn');
  shape(body, 'boss', 0, 0, r * 0.68, ENEMY.boss_layers[1]!, 6, 0.45).classList.add('turn', 'back');
  shape(body, 'boss', 0, 0, r * 0.38, ENEMY.boss_layers[2]!, 5, 0.2).classList.add('turn');
  cuts.forEach((mark, i) => { const s = scrapAt(i, r); taped(node, mark, s.x, s.y, s.tilt).style.scale = String(Math.min(1, 0.35 + r / 260)); });
  return node;
}

/** The big scissors. The blades turn around (0, 0); set --open to open them. */
export function scissors(parent: Element): HTMLDivElement {
  const node = el('scissors', parent);
  const blade = (k: number) => `<g class="blade" style="--k:${k}"><path d="M0 ${-5 * k}L150 ${2 * k}L154 ${6 * k}L0 ${11 * k}Z" fill="#C4C1B8"/><path d="M0 ${4 * k}L-36 ${-24 * k}" stroke="${INK}" stroke-width="11"/><circle cx="-57" cy="${-39 * k}" r="26" fill="none" stroke="${INK}" stroke-width="12"/></g>`;
  node.innerHTML = `<svg width="1" height="1" overflow="visible">${blade(-1)}${blade(1)}<circle r="7" fill="${INK}"/></svg>`;
  return node;
}

/** The cutting cursor: the extracted game-icons scissors turned 180° so the
 *  handles sit bottom-right and the tips point top-left like a normal pointer
 *  (plan U4 — same icon source as the map, never a hand-drawn duplicate). */
export function scissorsCursor(): string {
  const svg = encodeURIComponent(iconSvg(MISC_ICONS.scissors, 32, INK, 180));
  return `url("data:image/svg+xml;utf8,${svg}") 4 4`;
}
