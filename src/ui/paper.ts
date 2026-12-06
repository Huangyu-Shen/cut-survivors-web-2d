// Cut paper in the DOM, ported from art/art-direction.html, style B (the approved
// look). Every panel of the interface is made here, so edges, shadows and grain
// stay the same everywhere. Sizes are in the 1600×900 logical stage.
export const INK = '#201B17', PAPER = '#EDE6D6', CARD = '#FBF7EC', MID = '#7D7264', RED = '#D8381F', WINE = '#8F2230', ORANGE = '#EF7D16', BLUE = '#2447A6', GOLD = '#E3A81B', SAGE = '#9DB59A', TABLE = '#2B241E';

export type Point = readonly [number, number];

const TAU = Math.PI * 2;
/** A fixed value from 0 to 1 for n, so an edge is cut the same way every time. */
export const hash = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** The outline with long edges broken into slightly uneven cuts of up to jag. */
export function rough(points: readonly Point[], jag = 1.4): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(length / 22));
    for (let k = 0; k < n; k++) {
      const t = k / n, h = i * 31 + k * 7 + Math.round(length / 3) * 13;
      out.push([p[0] + (q[0] - p[0]) * t + (hash(h) - 0.5) * 2 * jag, p[1] + (q[1] - p[1]) * t + (hash(h + 1) - 0.5) * 2 * jag]);
    }
  });
  return out;
}

export const polygon = (points: readonly Point[]): string => `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

const regular = (n: number, r: number, a = -Math.PI / 2): Point[] => Array.from({ length: n }, (_, i): Point => [Math.cos(a + (TAU * i) / n) * r, Math.sin(a + (TAU * i) / n) * r]);
const star = (n: number, R: number, r: number, a = -Math.PI / 2): Point[] => Array.from({ length: n * 2 }, (_, i): Point => { const q = i % 2 ? r : R, t = a + (Math.PI * i) / n; return [Math.cos(t) * q, Math.sin(t) * q]; });

/** The paper shapes cards, enemies and the BOSS are cut in, radius about 1. */
export const SHAPES = {
  tri: [[1.35, 0], [-0.75, -0.95], [-0.75, 0.95]],
  dart: [[1.6, 0], [-0.9, -0.95], [-0.25, 0], [-0.9, 0.95]],
  diamond: [[1.55, 0], [0, -0.75], [-1.55, 0], [0, 0.75]],
  hex: regular(6, 1.1, 0),
  star: star(4, 1.35, 0.5, 0),
  plus: [[-0.38, -1], [0.38, -1], [0.38, -0.38], [1, -0.38], [1, 0.38], [0.38, 0.38], [0.38, 1], [-0.38, 1], [-0.38, 0.38], [-1, 0.38], [-1, -0.38], [-0.38, -0.38]],
  arrow: [[1.2, 0], [0, -1], [0, -0.4], [-1, -0.4], [-1, 0.4], [0, 0.4], [0, 1]],
  pent: regular(5, 1.1),
  boss: star(7, 1.12, 0.76),
  hero: [[1.35, -0.35], [0.45, 0], [1.35, 0.35], [0.35, 1.2], [-1, 0.85], [-1.15, 0], [-1, -0.85], [0.35, -1.2]],
} satisfies Record<string, readonly (readonly number[])[]>;
export type ShapeName = keyof typeof SHAPES;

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
  box.style.filter = `drop-shadow(${lift * 0.75}px ${lift}px 0 rgba(55,38,18,.20))${lift > 4 ? ` drop-shadow(0 ${lift * 0.3}px ${lift * 0.5}px rgba(55,38,18,.12))` : ''}`;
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
export function sheet(stage: Element): { screen: HTMLDivElement; layer: HTMLDivElement } {
  const screen = el('screen', stage), layer = el('in', screen);
  screen.style.background = `${grain()}, ${TABLE}`;
  screen.style.clipPath = polygon(rough([[0, 0], [3400, 0], [3400, 2250], [0, 2250]], 5));
  return { screen, layer };
}

export interface Scrap { x: number; y: number; tilt: number }
/** Where the i-th cut card sits on a BOSS of radius r, from its centre. */
export function scrapAt(i: number, r: number): Scrap {
  const a = -2.5 + i * 1.9 + Math.floor(i / 5) * 0.5, far = r * (i % 2 ? 0.66 : 0.8);
  return { x: Math.cos(a) * far, y: Math.sin(a) * far, tilt: (hash(i + 7) - 0.5) * 0.5 };
}

/** A cut card taped down, centred at (x, y). */
export function taped(parent: Element, name: ShapeName, x: number, y: number, tilt: number): HTMLDivElement {
  const node = at(el('', parent), x, y, 0, 0);
  const scrap = paper(node, -28, -35, 56, 70, { lift: 5, jag: 1, rotate: tilt });
  shape(scrap.face, name, 28, 36, 16, BLUE, 2);
  tape(node, 0, -34, 36, tilt * 2 - 0.1);
  return node;
}

/** The BOSS: three layers of paper turning against each other, wearing the cut cards. */
export function bossFigure(parent: Element, x: number, y: number, r: number, cuts: readonly ShapeName[]): HTMLDivElement {
  const node = at(el('', parent), x, y, 0, 0);
  const body = el('breathe', node);
  shape(body, 'boss', 0, 0, r, WINE, 16).classList.add('turn');
  shape(body, 'boss', 0, 0, r * 0.68, RED, 6, 0.45).classList.add('turn', 'back');
  shape(body, 'boss', 0, 0, r * 0.38, INK, 5, 0.2).classList.add('turn');
  cuts.forEach((name, i) => { const s = scrapAt(i, r); taped(node, name, s.x, s.y, s.tilt).style.scale = String(Math.min(1, 0.35 + r / 260)); });
  return node;
}

/** The big scissors. The blades turn around (0, 0); set --open to open them. */
export function scissors(parent: Element): HTMLDivElement {
  const node = el('scissors', parent);
  const blade = (k: number) => `<g class="blade" style="--k:${k}"><path d="M0 ${-5 * k}L150 ${2 * k}L154 ${6 * k}L0 ${11 * k}Z" fill="#C4C1B8"/><path d="M0 ${4 * k}L-36 ${-24 * k}" stroke="${INK}" stroke-width="11"/><circle cx="-57" cy="${-39 * k}" r="26" fill="none" stroke="${INK}" stroke-width="12"/></g>`;
  node.innerHTML = `<svg width="1" height="1" overflow="visible">${blade(-1)}${blade(1)}<circle r="7" fill="${INK}"/></svg>`;
  return node;
}
