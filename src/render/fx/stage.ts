// A canvas with the effects laid out in the battle's drawing order (plan U14):
// table, ground, pickups and crowd, warnings, BOSS, portal and hero, thrown
// paper, then the red edge. The effects sample page runs on it, and the battle
// renderer follows the same order.
import { Application, Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import { table } from '../horde/paper';
import { makeAttacks, type Attacks } from './attacks';
import { makeBursts, type Bursts } from './bursts';
import { makeCamera, type Camera } from './camera';
import { makeHazards, type Hazards } from './hazards';

export interface FxStage {
  /** Moves with the camera; game objects use world coordinates. */
  field: Container;
  /** The repeating paper table, fixed to the screen and scrolled by the camera. */
  ground: TilingSprite;
  /** Put ground, pickups and crowd here, below the warnings. */
  below: Container;
  /** Put the BOSS, portal and hero here, above the warnings. */
  above: Container;
  hazards: Hazards;
  bursts: Bursts;
  attacks: Attacks;
  camera: Camera;
  /** Calls run on every frame with the seconds passed, before drawing. */
  onFrame(run: (seconds: number) => void): void;
  /** Paints a display object once into a texture, so a crowd can share it as sprites. */
  bake(node: Container): Texture;
  /** Draws the current scene immediately. */
  render(): void;
  /** Starts Pixi's ticker after manual stepping is finished. */
  start(): void;
}

export async function createFxStage(canvas: HTMLCanvasElement, width = 1600, height = 900): Promise<FxStage> {
  const fitted = () => Math.min(innerWidth / width, innerHeight / height);
  const app = new Application();
  await app.init({ canvas, width, height, resolution: fitted() * devicePixelRatio, background: '#EDE6D6', antialias: true, preference: 'webgl', autoStart: false });
  function fit(): void {
    const k = fitted();
    app.renderer.resize(width, height, k * devicePixelRatio);
    Object.assign(canvas.style, { display: 'block', width: `${width * k}px`, height: `${height * k}px`, margin: `${Math.max(0, (innerHeight - height * k) / 2)}px auto 0` });
  }
  addEventListener('resize', fit);
  fit();
  const paper = document.createElement('canvas');
  paper.width = width + 80;
  paper.height = height + 80;
  table(paper.getContext('2d')!, paper.width, paper.height);
  const groundTexture = Texture.from(paper);
  groundTexture.source.addressMode = 'repeat';
  const ground = new TilingSprite({ texture: groundTexture, width, height });
  ground.position.set(0, 0);
  const world = new Container(), below = new Container(), above = new Container();
  const field = new Container();
  const hazards = makeHazards(), bursts = makeBursts(), attacks = makeAttacks(), camera = makeCamera(width, height);
  // Camera shake moves the whole world; field moves game objects by -hero.
  field.addChild(below, attacks.view, hazards.view, above, bursts.view);
  world.addChild(field);
  app.stage.addChild(ground, world, camera.frame);
  return {
    field, ground, below, above, hazards, bursts, attacks, camera,
    onFrame(run) {
      app.ticker.add(ticker => {
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        run(dt);
        bursts.update(dt);
        attacks.update(dt);
        camera.update(world, dt);
      });
    },
    bake(node) { return app.renderer.generateTexture({ target: node, resolution: 2, antialias: true }); },
    render() { app.render(); },
    start() { app.ticker.start(); },
  };
}
