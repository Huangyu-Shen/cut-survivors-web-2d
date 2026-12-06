// Every piece the battle shows, painted once at startup onto one canvas, so all
// particles share one texture.
import { Rectangle, Texture } from 'pixi.js';
import { fill, piece, place, ring, type Point } from './paper';

/** Fixed facings of the pieces that point somewhere. */
export const FACINGS = 16;

const TAU = Math.PI * 2;
const SIDE = 2048;

const INK = '#201B17', PAPER = '#FBF7EC', RED = '#D8381F', WINE = '#8F2230', BLUE = '#2447A6';
/** Normal enemies by kind: pointed, dart, diamond, hexagon. */
export const KIND_COLORS = ['#C4705C', '#C4705C', '#CF9255', '#8E5058'] as const;

const SHAPES: readonly Point[][] = [
  [[18.9, 0], [-10.5, -13.3], [-10.5, 13.3]],
  [[19.2, 0], [-10.8, -11.4], [-3, 0], [-10.8, 11.4]],
  [[20.2, 0], [0, -9.8], [-20.2, 0], [0, 9.8]],
  ring(6, 23, 0),
];
const NORMAL_SCALE = 0.62;
const HERO: readonly Point[] = [[1.35, -0.35], [0.45, 0], [1.35, 0.35], [0.35, 1.2], [-1, 0.85], [-1.15, 0], [-1, -0.85], [0.35, -1.2]];
const FOE_SHOT: readonly Point[] = [[18, 0], [-6, -10], [-13, -3], [-7, 0], [-13, 3], [-6, 10]];
const HERO_SHOT: readonly Point[] = [[27, 0], [-22, -4], [-18, 1], [-22, 4]];

/** The painted pieces, one texture each, all cut from the same canvas. */
export interface Atlas {
  /** normals[kind][facing], and the same cut in white for a hit. */
  normals: Texture[][];
  flashes: Texture[][];
  elite: Texture;
  eliteFlash: Texture;
  hero: Texture;
  heroShots: Texture[];
  foeShots: Texture[];
  /** Experience pieces from small to large. */
  xp: Texture[];
  /** A scrap in each normal kind's colour. */
  scraps: Texture[];
  /** digits[0] in ink for critical hits, digits[1] in red for hits on elites; each 0 to 9. */
  digits: Texture[][];
}

/**
 * Paints the atlas for a canvas drawn at scale device pixels to a logical pixel.
 *
 * @example
 * const atlas = paintAtlas(1.6);
 */
export function paintAtlas(scale: number): Atlas {
  const canvas = document.createElement('canvas');
  canvas.width = SIDE; canvas.height = SIDE;
  const c = canvas.getContext('2d')!;
  const cells: Rectangle[] = [];
  let left = 0, top = 0, shelf = 0;
  /** Paints one cell of width by height logical pixels, drawn around its centre. */
  function cell(width: number, height: number, paint: () => void): number {
    const w = Math.ceil(width * scale), h = Math.ceil(height * scale);
    if (left + w > SIDE) { left = 0; top += shelf + 2; shelf = 0; }
    if (top + h > SIDE) throw new Error('the horde atlas is full: make the pieces smaller or add a second canvas');
    c.save();
    c.beginPath(); c.rect(left, top, w, h); c.clip();
    c.translate(left + w / 2, top + h / 2); c.scale(scale, scale);
    paint();
    c.restore();
    cells.push(new Rectangle(left, top, w, h));
    left += w + 2; shelf = Math.max(shelf, h);
    return cells.length - 1;
  }
  const turned = (paint: (angle: number) => void, side: number): number[] =>
    Array.from({ length: FACINGS }, (_, i) => cell(side, side, () => paint((i / FACINGS) * TAU)));

  const enemy = (kind: number, white: boolean) => (angle: number): void => {
    const shape = SHAPES[kind]!;
    piece(c, place(shape, angle, NORMAL_SCALE), white ? PAPER : KIND_COLORS[kind]!, 3, 0.5);
    if (white) return;
    const fold: Point[] = [shape[0]!, ...shape.filter(p => p[1] > 0), [shape[Math.floor(shape.length / 2)]![0] * 0.4, 0]];
    fill(c, place(fold, angle, NORMAL_SCALE), 'rgba(40,8,0,.22)');
  };
  const normals = SHAPES.map((_, kind) => turned(enemy(kind, false), 40));
  const flashes = SHAPES.map((_, kind) => turned(enemy(kind, true), 40));
  const elite = (white: boolean): number => cell(128, 128, () => {
    piece(c, ring(6, 40, 0), white ? PAPER : WINE, 9, 1.2);
    c.lineWidth = 3; c.strokeStyle = BLUE;
    c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.stroke();
    piece(c, ring(3, 14), white ? WINE : PAPER, 1, 0.5);
  });
  const eliteCell = elite(false), eliteFlashCell = elite(true);
  const hero = cell(110, 110, () => {
    fill(c, ring(16, 44), 'rgba(251,247,236,.85)');
    piece(c, place(HERO, -0.35, 27), PAPER, 10, 0.6);
    piece(c, place(HERO, -0.35, 21), INK, 2, 0.5);
  });
  const heroShots = turned(angle => piece(c, place(HERO_SHOT, angle, 0.6), INK, 4, 0.3), 44);
  const foeShots = turned(angle => {
    fill(c, place(FOE_SHOT, angle, 1.15), PAPER);
    piece(c, place(FOE_SHOT, angle, 0.76), RED, 5, 0.3);
  }, 52);
  const xp = [0.62, 0.85, 1.15].map(size => cell(30, 30, () => {
    piece(c, place([[-4, -10], [4, -8], [3, 10], [-4, 8]], 0.3, size), BLUE, 2, 0.4);
  }));
  const scraps = KIND_COLORS.map(color => cell(14, 14, () => piece(c, ring(3, 5), color, 1, 0.4)));
  const digits = [INK, RED].map(color => Array.from({ length: 10 }, (_, n) => cell(14, 22, () => {
    c.font = '900 19px Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = PAPER; c.strokeText(String(n), 0, 0);
    c.fillStyle = color; c.fillText(String(n), 0, 0);
  })));

  const whole = Texture.from(canvas);
  const textures = cells.map(frame => new Texture({ source: whole.source, frame }));
  const at = (i: number): Texture => textures[i]!;
  return {
    normals: normals.map(row => row.map(at)),
    flashes: flashes.map(row => row.map(at)),
    elite: at(eliteCell),
    eliteFlash: at(eliteFlashCell),
    hero: at(hero),
    heroShots: heroShots.map(at),
    foeShots: foeShots.map(at),
    xp: xp.map(at),
    scraps: scraps.map(at),
    digits: digits.map(row => row.map(at)),
  };
}
