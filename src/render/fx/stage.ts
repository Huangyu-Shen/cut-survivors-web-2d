// A canvas with the effects laid out in the battle's drawing order (plan U14):
// table, ground, pickups and crowd, warnings, BOSS, portal and hero, thrown
// paper, then the red edge. The effects sample page runs on it, and the battle
// renderer follows the same order.
import { Application, Container, Sprite, Texture } from 'pixi.js';
import { table } from '../horde/paper';
import { makeAttacks, type Attacks } from './attacks';
import { makeBursts, type Bursts } from './bursts';
import { makeCamera, type Camera } from './camera';
import { makeHazards, type Hazards } from './hazards';

export interface FxStage {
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
}

export async function createFxStage(canvas: HTMLCanvasElement, width = 1600, height = 900): Promise<FxStage> {
  const fitted = () => Math.min(innerWidth / width, innerHeight / height);
  const app = new Application();
  await app.init({ canvas, width, height, resolution: fitted() * devicePixelRatio, background: '#EDE6D6', antialias: true, preference: 'webgl' });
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
  const ground = new Sprite(Texture.from(paper));
  ground.position.set(-40, -40);
  const world = new Container(), below = new Container(), above = new Container();
  const hazards = makeHazards(), bursts = makeBursts(), attacks = makeAttacks(), camera = makeCamera(width, height);
  world.addChild(ground, below, attacks.view, hazards.view, above, bursts.view);
  app.stage.addChild(world, camera.frame);
  return {
    below, above, hazards, bursts, attacks, camera,
    onFrame(run) {
      app.ticker.add(ticker => {
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        run(dt);
        bursts.update(dt);
        attacks.update(dt);
        camera.update(world, dt);
      });
    },
  };
}
