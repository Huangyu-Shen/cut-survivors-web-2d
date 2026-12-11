// One atlas holding every piece the crowd layer draws: the nine ordinary enemies
// in their normal and hit-flash frames, the pickups and the enemy shots (Area D
// plan KTD1–KTD5). Painted once at startup with the hand-cut paper palette; a
// battle never builds a shape again.
import { Rectangle, Texture } from 'pixi.js';
import { BLUE, CARD, GOLD, INK, RED, SAGE, outline, regular, type Point } from '../../core';
import { ENEMY, type EnemyDef, type RenderLooks } from '../../content';
import { fill, piece, pieceHollow, place } from '../horde/paper';
import { crowdPaper, enemyShape } from '../looks';
import { PICKUP_DROPS, pickupPolys, type PickupDrop } from '../pickup-shapes';
import { atlasCells, flashFrames, planAtlas } from './layout';

/** The painted pieces, one texture each, all cut from the same canvas. */
export interface BatchAtlas {
  /** Atlas device pixels per logical pixel; particles scale by its inverse. */
  readonly scale: number;
  /** Frames per ordinary enemy kind, by fixed facing. */
  readonly crowd: ReadonlyMap<string, { readonly normal: readonly Texture[]; readonly flash: readonly Texture[] }>;
  /** The ground pickups: one xp shard, the gold spin frames, one card face per kind. */
  readonly loot: { readonly xp: Texture; readonly gold: readonly Texture[]; readonly heal: Texture; readonly magnet: Texture; readonly bomb: Texture };
  /** Enemy shot frames by facing. */
  readonly foeShots: readonly Texture[];
}

const TAU = Math.PI * 2;
const SIDE = 2048;
/** The hand-cut edge the crowd paper keeps from the art plan (KTD2). */
const CUT = 0.6;
const FOLD_ALPHA = 0.22;
const FOE_SHOT_RADIUS = 12;
const DROP_RIM = 3;

/** One cell's paint; its size comes from `atlasCells`, in the same order (plan U12). */
type Job = (c: CanvasRenderingContext2D) => void;

/** The lower half of a shape, drawn once as a translucent fold over the paper. */
function foldShape(points: readonly Point[]): Point[] {
  const half = points.filter(([, y]) => y > 0);
  return [points[0]!, ...half, [points[Math.floor(points.length / 2)]![0] * 0.4, 0]];
}

function fold(c: CanvasRenderingContext2D, points: readonly Point[], angle: number): void {
  c.globalAlpha = FOLD_ALPHA;
  fill(c, place(foldShape(points), angle), INK);
  c.globalAlpha = 1;
}

/** The crowd jobs: every kind's normal frames, then its flash frames. */
function crowdJobs(looks: RenderLooks, enemyDefs: readonly EnemyDef[]): Job[] {
  const { body_scale: bodyScale, lift, facings } = looks.crowd;
  const jobs: Job[] = [];
  for (const def of enemyDefs) {
    const shape = enemyShape(def.id, def.ai);
    const points = outline(shape, def.radius * bodyScale);
    const paper = crowdPaper(def.id);
    for (let i = 0; i < facings; i++) {
      const angle = (i / facings) * TAU;
      jobs.push(c => {
        piece(c, place(points, angle), paper, lift, CUT);
        fold(c, points, angle);
      });
    }
    // A flash frame carries no fold, so a 4-fold symmetric shape needs a quarter of the facings.
    for (let i = 0; i < flashFrames(shape, facings); i++) {
      const angle = (i / facings) * TAU;
      jobs.push(c => piece(c, place(points, angle), CARD, 0, 0.5));
    }
  }
  return jobs;
}

/** The paper each drop is cut from (plan U12). */
const DROP_PAPER: Readonly<Record<PickupDrop, string>> = { heal: SAGE, magnet: BLUE, bomb: RED };

/** The pickup jobs: the xp shard, the coin's spin frames, then the three icon-cut drops. */
function pickupJobs(looks: RenderLooks): Job[] {
  const { gold_frames: goldFrames } = looks.pickups;
  const jobs: Job[] = [c => {
    piece(c, regular(8, 8), BLUE, 3, 0.5);
    piece(c, regular(4, 3), CARD, 0, 0.2);
  }];
  for (let i = 0; i < goldFrames; i++) {
    const spin = 0.35 + Math.abs(Math.cos((i / goldFrames) * TAU)) * 0.65;
    jobs.push(c => {
      c.scale(spin, 1);
      piece(c, regular(4, 13), GOLD, 4, 0.6);
      piece(c, regular(4, 4), INK, 0, 0.2);
    });
  }
  // Each drop is its icon's silhouette on its own paper — no shared base plate.
  for (const drop of PICKUP_DROPS) {
    const color = DROP_PAPER[drop];
    // A dark rim under the paper keeps the drop readable on top of coins and shards.
    jobs.push(c => {
      const polys = pickupPolys(drop);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        pieceHollow(c, polys.map(poly => place(poly, 0, 1, Math.cos(a) * DROP_RIM, Math.sin(a) * DROP_RIM)), INK, 0, 0.7);
      }
      pieceHollow(c, polys, color, 5, 0.7);
    });
  }
  return jobs;
}

/** The enemy shot jobs: a pale-edged magenta diamond with a black-violet core, one per facing. */
function foeShotJobs(looks: RenderLooks): Job[] {
  const points = outline('diamond', FOE_SHOT_RADIUS);
  return Array.from({ length: looks.crowd.facings }, (_, i): Job => c => {
    const angle = (i / looks.crowd.facings) * TAU;
    piece(c, place(outline('diamond', FOE_SHOT_RADIUS * 1.3), angle), ENEMY.shot_edge, 4, 1.2);
    piece(c, place(points, angle), ENEMY.shot_body, 0, 0.4);
    piece(c, place(outline('diamond', FOE_SHOT_RADIUS * 0.45), angle), ENEMY.shot_core, 0, 0.2);
  });
}

/**
 * Paints the batch atlas for device pixels per logical pixel `scale`.
 *
 * @example
 * const atlas = paintBatchAtlas(2, RENDER_LOOKS, ENEMIES);
 */
export function paintBatchAtlas(scale: number, looks: RenderLooks, enemyDefs: readonly EnemyDef[]): BatchAtlas {
  const jobs = [...crowdJobs(looks, enemyDefs), ...pickupJobs(looks), ...foeShotJobs(looks)];
  const cells = atlasCells(looks, enemyDefs);
  if (jobs.length !== cells.length) throw new Error(`the batch atlas: ${jobs.length} paints for ${cells.length} cells`);
  const plan = planAtlas(cells, scale, SIDE);
  if (!plan.fits) throw new Error('the batch atlas is full: shrink the pieces or raise the sheet side');
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const c = canvas.getContext('2d')!;
  plan.placements.forEach((at, i) => {
    c.save();
    c.beginPath();
    c.rect(at.x, at.y, at.width, at.height);
    c.clip();
    c.translate(at.x + at.width / 2, at.y + at.height / 2);
    c.scale(scale, scale);
    jobs[i]!(c);
    c.restore();
  });
  const whole = Texture.from(canvas);
  const textures = plan.placements.map(at => new Texture({ source: whole.source, frame: new Rectangle(at.x, at.y, at.width, at.height) }));
  let next = 0;
  const take = (count: number): Texture[] => textures.slice(next, (next += count));
  const crowd = new Map<string, { normal: readonly Texture[]; flash: readonly Texture[] }>();
  const facings = looks.crowd.facings;
  for (const def of enemyDefs) {
    crowd.set(def.id, {
      normal: take(facings),
      flash: take(flashFrames(enemyShape(def.id, def.ai), facings)),
    });
  }
  const xp = take(1)[0]!;
  const gold = take(looks.pickups.gold_frames);
  const heal = take(1)[0]!, magnet = take(1)[0]!, bomb = take(1)[0]!;
  const foeShots = take(facings);
  return { scale, crowd, loot: { xp, gold, heal, magnet, bomb }, foeShots };
}
