// A canvas with the effects laid out in the battle's drawing order (plan R16,
// see layers.ts): table, ground and zones, crowd, friendly blades and attacks,
// warnings and enemy shots, pickups/merchant/portal/elites/BOSS/hero, thrown paper,
// damage numbers, then the red edge. The effects sample page runs on it, and the
// battle renderer follows the same order.
import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { star } from '../../core';
import { RENDER_LOOKS } from '../../content';
import { table } from '../horde/paper';
import { makeAttacks, type Attacks } from './attacks';
import { makeBudget, type Budget } from './budget';
import { makeBursts, type Bursts } from './bursts';
import { makeCamera, type Camera } from './camera';
import { makeFlight, type Flight } from './flight';
import { makeHazards, type Hazards } from './hazards';
import { makeLayers, type Layers } from './layers';
import { makeMarks, type Marks } from './marks';
import { makeNumbers, type Numbers } from './numbers';
import { makePulls, type Pulls } from './pull';
import { makeTrails, type Trails } from './trails';
import { makeZones, type Zones } from './zones';

export interface FxStage {
  /** Moves with the camera; game objects use world coordinates. */
  field: Container;
  /** The repeating paper table, fixed to the screen and scrolled by the camera. */
  ground: TilingSprite;
  /** The seven layers in drawing order; everything drawn goes into one of them. */
  layers: Layers;
  /** The crowd's layer, below the warnings (same as layers.crowd). */
  below: Container;
  /** Pickups, portal, merchant, elites, BOSS and hero, above the warnings (same as layers.actors). */
  above: Container;
  hazards: Hazards;
  zones: Zones;
  pulls: Pulls;
  flight: Flight;
  /** The flight trails' fixed particle pool (Area F U15). */
  trails: Trails;
  /** The verdict marks above the crowd (Area F U18). */
  marks: Marks;
  numbers: Numbers;
  /** Thrown paper above the hero: enemy impacts and the big moments. */
  bursts: Bursts;
  /** Thrown paper the player causes, below the hero (KTD1). */
  scraps: Bursts;
  attacks: Attacks;
  /** The room the player's large effects share. */
  budget: Budget;
  camera: Camera;
  /** Calls run on every frame with the seconds passed, before drawing. */
  onFrame(run: (seconds: number) => void): void;
  /** Paints a display object once into a texture, so a crowd can share it as sprites. */
  bake(node: Container): Texture;
  /** Device pixels per logical pixel right now, so a baked atlas can match the screen. */
  resolution(): number;
  /** The graphics card and driver the WebGL context draws with, for the stress evidence. */
  gpu(): string;
  /** Ages every effect by dt: the ticker does it each frame; tool pages that step by hand call it. */
  tick(dt: number): void;
  /** Draws the current scene immediately. */
  render(): void;
  /** While idle (a modal screen is up) the frame loop advances the game but draws nothing. */
  setIdle(idle: boolean): void;
  /** How many frames reached the screen since startup, for the end-to-end checks. */
  renderCount(): number;
  /** Starts Pixi's ticker after manual stepping is finished. */
  start(): void;
}

/** Which effect goes into which layer, bottom to top inside each. */
export const EFFECT_PLACEMENT = {
  zones: ['zones'],
  strikes: ['trails', 'flight', 'attacks', 'marks', 'scraps'],
  warnings: ['hazards', 'pulls'],
  bursts: ['bursts'],
  numbers: ['numbers'],
} as const;

export async function createFxStage(canvas: HTMLCanvasElement, width = 1600, height = 900, { reducedMotion = false } = {}): Promise<FxStage> {
  const fitted = () => Math.min(innerWidth / width, innerHeight / height);
  const app = new Application();
  await app.init({ canvas, width, height, resolution: fitted() * devicePixelRatio, background: '#EDE6D6', antialias: true, preference: 'webgl', autoStart: false });
  // The ticker must not render on its own: the frame callback below owns one
  // draw per frame, and a modal screen idles that draw (Area F U2/KTD3).
  app.ticker.remove(app.render, app);
  let idle = false, renders = 0;
  function fit(): void {
    const k = fitted();
    app.renderer.resize(width, height, k * devicePixelRatio);
    Object.assign(canvas.style, { display: 'block', width: `${width * k}px`, height: `${height * k}px`, margin: `${Math.max(0, (innerHeight - height * k) / 2)}px auto 0` });
  }
  // A resized screen repaints at once, even while a modal screen idles the loop.
  addEventListener('resize', () => { fit(); app.render(); renders++; });
  fit();
  const paper = document.createElement('canvas');
  paper.width = width + 80;
  paper.height = height + 80;
  table(paper.getContext('2d')!, paper.width, paper.height);
  const groundTexture = Texture.from(paper);
  groundTexture.source.addressMode = 'repeat';
  const ground = new TilingSprite({ texture: groundTexture, width, height });
  ground.position.set(0, 0);
  const world = new Container();
  const field = new Container();
  const layers = makeLayers(), below = layers.crowd, above = layers.actors;
  const sizes = RENDER_LOOKS.effects;
  const hazards = makeHazards(), camera = makeCamera(width, height);
  const bursts = makeBursts({ pieces: sizes.burst_pieces, waves: sizes.wave_capacity });
  const budget = makeBudget(sizes.budget, reducedMotion);
  const scraps = makeBursts({ pieces: sizes.scrap_pieces, waves: sizes.wave_capacity, budget });
  const attacks = makeAttacks({ capacity: sizes.attack_capacity, budget });
  const zones = makeZones(), pulls = makePulls(), numbers = makeNumbers(sizes.number_capacity);
  // Camera shake moves the whole world; field moves game objects by -hero.
  const bake = (node: Container): Texture => app.renderer.generateTexture({ target: node, resolution: 2, antialias: true });
  const flight = makeFlight(bake);
  // A small white paper chip, tinted per card; every trail particle shares it.
  const chip = new Graphics().poly(star(6, 6, 4, 0.4).flat()).fill(0xffffff);
  const trails = makeTrails(bake(chip));
  const marks = makeMarks(bake);
  const placed = { zones, trails, flight, attacks, marks, scraps, hazards, pulls, bursts, numbers };
  for (const [layer, names] of Object.entries(EFFECT_PLACEMENT) as [keyof typeof EFFECT_PLACEMENT, readonly (keyof typeof placed)[]][]) {
    layers[layer].addChild(...names.map(name => placed[name].view));
  }
  field.addChild(layers.root);
  world.addChild(field);
  app.stage.addChild(ground, world, camera.frame);
  function tick(dt: number): void {
    budget.frame();
    trails.update(dt);
    bursts.update(dt);
    scraps.update(dt);
    attacks.update(dt);
    numbers.update(dt);
  }
  return {
    tick,
    field, ground, layers, below, above, hazards, zones, pulls, flight, trails, marks, numbers, bursts, scraps, attacks, budget, camera,
    onFrame(run) {
      app.ticker.add(ticker => {
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        run(dt);
        if (idle) return;
        tick(dt);
        camera.update(world, dt);
        app.render();
        renders++;
      });
    },
    bake,
    resolution: () => app.renderer.resolution,
    gpu() {
      const gl = (app.renderer as unknown as { gl?: WebGL2RenderingContext }).gl;
      if (!gl) return 'unknown';
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return `${vendor} / ${renderer}`;
    },
    render() { app.render(); renders++; },
    setIdle(value) { idle = value; },
    renderCount: () => renders,
    start() { app.ticker.start(); },
  };
}
