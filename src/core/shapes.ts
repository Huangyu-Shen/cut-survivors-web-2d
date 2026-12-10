// The cut-paper look in numbers: the colours, the shapes and how an edge is cut.
// The interface and the battle both draw from here, after
// art/art-direction.html, style B.

/** A point as [x, y]. */
export type Point = readonly [number, number];

/** The colours of style B. */
export const INK = '#201B17', PAPER = '#EDE6D6', CARD = '#FBF7EC', MID = '#7D7264', RED = '#D8381F', WINE = '#8F2230', ORANGE = '#EF7D16', BLUE = '#2447A6', GOLD = '#E3A81B', SAGE = '#9DB59A', TABLE = '#2B241E';

/** The enemy family (plan U10/KTD12): low-saturation dark silhouette papers and
 *  the high-contrast magenta/plum warnings, so the whole warm-bright spectrum
 *  stays free for player skills. Five new papers, the plan's ceiling. */
export const CHARCOAL = '#3E3E48', INK_VIOLET = '#2B2244', DEEP_INDIGO = '#27305C', PLUM = '#5C2A55', MAGENTA = '#C23A8B', SLATE = '#3F5D6B';

const TAU = Math.PI * 2;

/** A fixed value from 0 to 1 for n, so an edge is cut the same way every time. */
export function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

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

/** A regular polygon of n corners and radius r, its first corner at angle a. */
export function regular(n: number, r: number, a = -Math.PI / 2): Point[] {
  return Array.from({ length: n }, (_, i): Point => [Math.cos(a + (TAU * i) / n) * r, Math.sin(a + (TAU * i) / n) * r]);
}

/** A star of n points with outer radius R and inner radius r. */
export function star(n: number, R: number, r: number, a = -Math.PI / 2): Point[] {
  return Array.from({ length: n * 2 }, (_, i): Point => {
    const q = i % 2 ? r : R, t = a + (Math.PI * i) / n;
    return [Math.cos(t) * q, Math.sin(t) * q];
  });
}

/** The paper shapes cards, the hero and the BOSS are cut in, radius about 1. */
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

/** The name of one of the paper shapes. */
export type ShapeName = keyof typeof SHAPES;

/** The outline of a named shape at radius r. */
export function outline(name: ShapeName, r: number): Point[] {
  return SHAPES[name].map(([x, y]): Point => [x! * r, y! * r]);
}

/** A place on a BOSS for a cut card, from its centre, and how it is tilted. */
export interface Scrap { x: number; y: number; tilt: number }

/** Where the i-th cut card sits on a BOSS of radius r. */
export function scrapAt(i: number, r: number): Scrap {
  const a = -2.5 + i * 1.9 + Math.floor(i / 5) * 0.5, far = r * (i % 2 ? 0.66 : 0.8);
  return { x: Math.cos(a) * far, y: Math.sin(a) * far, tilt: (hash(i + 7) - 0.5) * 0.5 };
}
