// The battle screen: the whole field, drawn at the window's real pixels. Reads
// the battle and its events and never changes the battle.
import { Application, Container, Sprite, Texture, type WebGLRenderer } from 'pixi.js';
import { ELITE, type Bullets, type Horde } from '../../game';
import { FACINGS, paintAtlas } from './atlas';
import { makeEffects, type EffectLimits } from './effects';
import { sheet, type Sheet } from './particles';
import { piece, ring, table } from './paper';

const TAU = Math.PI * 2;
const ZONE = 128; // the painted warning zone's radius

/** The drawn battle. The caller runs the frame loop. */
export interface HordeStage {
  /** Brings the picture up to the battle, moving effects on by dt seconds. Reads the events; the caller clears them. */
  draw(horde: Horde, dt: number): void;
  /** Hands the picture to the graphics card. */
  render(): void;
  /** The graphics card the browser draws with, as it names it. */
  readonly gpu: string;
  /** The canvas in device pixels. */
  size(): { width: number; height: number };
  /** How many scraps and damage numbers are showing. */
  showing(): { scraps: number; numbers: number };
}

/** A direction as one of the fixed facings. */
function facing(dx: number, dy: number): number {
  return (Math.round((Math.atan2(dy, dx) / TAU) * FACINGS) + FACINGS) % FACINGS;
}

/** A canvas of width by height logical pixels painted at scale. */
function painted(width: number, height: number, scale: number, paint: (c: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  paint(c);
  return Texture.from(canvas);
}

function zone(c: CanvasRenderingContext2D): void {
  const outline = ring(8, ZONE - 3, Math.PI / 8);
  c.translate(ZONE, ZONE);
  c.beginPath(); outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  c.fillStyle = 'rgba(216,56,31,.22)'; c.fill();
  c.setLineDash([14, 9]); c.lineWidth = 4; c.strokeStyle = '#D8381F'; c.stroke();
}

/**
 * Sets up the canvas for a battle, filling the window.
 *
 * @example
 * const stage = await createHordeStage(canvas, horde, { scraps: 600, numbers: 60 });
 * stage.draw(horde, dt);
 * stage.render();
 */
export async function createHordeStage(canvas: HTMLCanvasElement, horde: Horde, limits: EffectLimits): Promise<HordeStage> {
  const { width: W, height: H } = horde.tuning.field;
  const fitted = (): number => Math.min(innerWidth / W, innerHeight / H);
  const scale = fitted() * devicePixelRatio;
  const app = new Application();
  await app.init({ canvas, width: W, height: H, resolution: scale, background: '#EDE6D6', antialias: false, autoStart: false, preference: 'webgl' });
  function fit(): void {
    const k = fitted();
    app.renderer.resize(W, H, k * devicePixelRatio);
    canvas.style.width = `${W * k}px`; canvas.style.height = `${H * k}px`;
    canvas.style.marginTop = `${Math.max(0, (innerHeight - H * k) / 2)}px`;
  }
  addEventListener('resize', fit); fit();

  const atlas = paintAtlas(scale);
  const paper = new Sprite(painted(W, H, scale, c => table(c, W, H)));
  paper.scale.set(1 / scale);
  const zoneTexture = painted(ZONE * 2, ZONE * 2, scale, zone);
  const zones = Array.from({ length: horde.counts.warnings }, () => {
    const s = new Sprite(zoneTexture);
    s.anchor.set(0.5); s.scale.set(horde.tuning.warning.radius / ZONE / scale);
    return s;
  });
  const warnings = new Container();
  if (zones.length) warnings.addChild(...zones);

  const xp = sheet(horde.counts.xp, atlas.xp[0]!, scale);
  const enemies = sheet(horde.enemies.pool.capacity, atlas.normals[0]![0]!, scale);
  const elites = sheet(horde.counts.elites, atlas.elite, scale);
  const heroShots = sheet(horde.counts.shots, atlas.heroShots[0]!, scale);
  const foeShots = sheet(horde.counts.foeShots, atlas.foeShots[0]!, scale);
  const effects = makeEffects(atlas, limits, scale);
  const hero = new Sprite(atlas.hero);
  hero.anchor.set(0.5); hero.scale.set(1 / scale);
  // Bottom to top: what the player must react to stays above the crowd.
  app.stage.addChild(paper, xp.view, enemies.view, effects.scraps.view, warnings, heroShots.view, foeShots.view, elites.view, hero, effects.numbers.view);

  function crowd(h: Horde): void {
    const e = h.enemies;
    let elite = 0;
    for (let i = 0; i < e.pool.capacity; i++) {
      if (!e.pool.alive[i] || e.kind[i] === ELITE) {
        enemies.park(i);
        if (e.pool.alive[i] && elite < elites.all.length) {
          const p = elites.all[elite++]!;
          p.x = e.x[i]!; p.y = e.y[i]!; p.texture = e.flash[i]! > 0 ? atlas.eliteFlash : atlas.elite;
        }
        continue;
      }
      const p = enemies.all[i]!, kind = e.kind[i]!;
      p.x = e.x[i]!; p.y = e.y[i]!;
      p.texture = (e.flash[i]! > 0 ? atlas.flashes : atlas.normals)[kind]![facing(h.hero.x - p.x, h.hero.y - p.y)]!;
    }
    while (elite < elites.all.length) elites.park(elite++);
  }

  function bullets(from: Bullets, to: Sheet, textures: readonly Texture[]): void {
    for (let i = 0; i < to.all.length; i++) {
      if (!from.pool.alive[i]) { to.park(i); continue; }
      const p = to.all[i]!;
      p.x = from.x[i]!; p.y = from.y[i]!; p.texture = textures[facing(from.vx[i]!, from.vy[i]!)]!;
    }
  }

  function pickups(h: Horde): void {
    const from = h.xp, one = h.tuning.xp.value;
    for (let i = 0; i < xp.all.length; i++) {
      if (!from.pool.alive[i]) { xp.park(i); continue; }
      const p = xp.all[i]!;
      p.x = from.x[i]!; p.y = from.y[i]!; p.texture = atlas.xp[from.value[i]! <= one ? 0 : from.value[i]! <= one * 8 ? 1 : 2]!;
    }
  }

  const gl = (app.renderer as WebGLRenderer).gl;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  return {
    gpu,
    draw(h, dt) {
      pickups(h);
      crowd(h);
      bullets(h.shots, heroShots, atlas.heroShots);
      bullets(h.foeShots, foeShots, atlas.foeShots);
      zones.forEach((s, i) => s.position.set(h.warnings.x[i]!, h.warnings.y[i]!));
      hero.position.set(h.hero.x, h.hero.y);
      effects.update(h, dt);
    },
    render() { app.render(); },
    size: () => ({ width: canvas.width, height: canvas.height }),
    showing: () => effects.showing(),
  };
}
