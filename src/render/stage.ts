// The battle canvas and its camera. The 1600×900 logical view follows the hero
// over an unbounded table; the DOM UI layer scales itself independently.
import { Sprite, Texture, type Container } from 'pixi.js';
import { ORANGE, RED, WINE, outline, type ShapeName } from '../core';
import type { Run } from '../game';
import { createFxStage, cut, makeBoss, makeHero, makeMerchant, makePortal, type Boss, type FxStage, type Hero } from './fx';
import { enemyWarnings, warningShapes } from './warnings';

/** Which app-level screen is up. */
export type Screen = 'title' | 'stance' | 'play' | 'choice' | 'shop' | 'pause' | 'settlement';

/** The drawn battle and the frame loop PixiJS runs for it. */
export interface Stage {
  /** Runs on every frame, before it is drawn, with seconds since the last one. */
  onFrame(run: (seconds: number) => void): void;
  /** Positions the camera, hero, enemies and anything else from the authoritative run state. */
  show(screen: Screen, state: Run, cuts?: readonly ShapeName[]): void;
  /** Starts the one-off looks for what the latest step did: attacks, kills, level-ups, hits. */
  fire(state: Run): void;
  /** Advances the hero's paper animation by real frame seconds. */
  animate(dt: number, state: Run): void;
  /** Draws now, outside the loop. */
  render(): void;
  /** Starts the frame loop. */
  start(): void;
}

/** One enemy look per behaviour; unknown names fall back to the first. */
const LOOK: Readonly<Record<string, ShapeName>> = { chase: 'tri', ranged: 'diamond', charge: 'dart', ward: 'hex', bomb: 'star' };
const FALLBACK: ShapeName = 'tri';
const WARM = [RED, ORANGE, WINE] as const;

/** Enemy paper comes from the approved palette, chosen by kind so each kind keeps its colour. */
function paper(kind: string): string {
  return WARM[[...kind].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % WARM.length]!;
}

/** The table colour the paper texture is drawn in; a floor's own paper tints it from there. */
const BASE_PAPER = 0xede6d6;

/** A tint that turns the base paper into `paper` (both '#rrggbb'). */
function paperTint(paper: string): number {
  const to = parseInt(paper.slice(1), 16);
  const channel = (shift: number): number => Math.min(255, Math.round((((to >> shift) & 255) / ((BASE_PAPER >> shift) & 255)) * 255));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Sets up the canvas at 1600×900. The frame loop stays stopped until start().
 * Title, stance and pause screens are DOM UI; this draws the battle table.
 */
export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const W = 1600, H = 900;
  const fx: FxStage = await createFxStage(canvas, W, H);
  const hero: Hero = makeHero();
  fx.above.addChild(hero.view);
  const merchant = makeMerchant();
  merchant.view.visible = false;
  fx.below.addChild(merchant.view);
  const portal = makePortal();
  portal.view.visible = false;
  fx.below.addChild(portal.view);
  // The BOSS figure is built when its fight starts, sized to the BOSS's own radius.
  let boss = null as Boss | null, bossRadius = 0, hazardDt = 0, taped = 0;

  // Enemy paper pieces are reused: one pool per kind of sprite pairs (shadow, body), laid out in order every frame.
  // Each kind is painted once into a texture, so a thousand of them cost sprites, not vector shapes.
  interface Piece { shadow: Sprite; body: Sprite }
  const pools = new Map<string, Piece[]>();
  const looks = new Map<string, { body: Texture; shadow: Texture; lift: number }>();
  const used = new Map<string, number>();
  // Shots enemies fired: a pool of sprites sharing one baked shape.
  const shotPool: Sprite[] = [];
  let shotTexture: Texture | null = null;
  let lastHp = -1, lastLevel = 0;

  function look(kind: string, ai: string | undefined, radius: number): { body: Texture; shadow: Texture; lift: number } {
    let made = looks.get(kind);
    if (!made) {
      const node = cut(outline(LOOK[ai ?? ''] ?? FALLBACK, radius * 1.15), paper(kind), 0, 0.6);
      const shade = cut(outline(LOOK[ai ?? ''] ?? FALLBACK, radius * 1.15), '#372612', 0, 0.6);
      made = { body: fx.bake(node), shadow: fx.bake(shade), lift: 4 };
      looks.set(kind, made);
    }
    return made;
  }

  function piece(kind: string, ai: string | undefined, radius: number): Piece {
    const pool = pools.get(kind) ?? [];
    pools.set(kind, pool);
    const index = used.get(kind) ?? 0;
    used.set(kind, index + 1);
    let node = pool[index];
    if (!node) {
      const made = look(kind, ai, radius);
      const shadow = new Sprite(made.shadow), body = new Sprite(made.body);
      shadow.anchor.set(0.5); body.anchor.set(0.5);
      shadow.alpha = 0.24;
      fx.below.addChild(shadow, body);
      node = { shadow, body };
      pool.push(node);
    }
    return node;
  }

  function show(_screen: Screen, state: Run, cuts: readonly ShapeName[] = []): void {
    const p = state.player;
    fx.field.position.set(W / 2 - p.x, H / 2 - p.y);
    fx.ground.tilePosition.set(-p.x, -p.y);
    fx.ground.tint = paperTint(state.layers[state.layerIndex]!.paper);
    hero.view.position.set(p.x, p.y);
    hero.update({ vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0 }, 0);
    merchant.view.visible = state.merchant.phase === 'present';
    merchant.view.position.set(state.merchant.x, state.merchant.y);
    portal.view.visible = state.boss.portal !== null;
    if (state.boss.portal) portal.view.position.set(state.boss.portal.x, state.boss.portal.y);
    used.clear();
    let bossSeen = false;
    for (const e of state.enemies.enemies) {
      if (e.boss) {
        bossSeen = true;
        if (!boss || bossRadius !== e.radius) {
          boss?.view.destroy({ children: true });
          boss = makeBoss(e.radius);
          bossRadius = e.radius;
          fx.above.addChild(boss.view);
          taped = 0;
        }
        // Each card the player has cut gets taped on the BOSS, the newest slapping on.
        for (; taped < cuts.length; taped++) boss.learn(cuts[taped]!, false);
        boss.view.visible = true;
        boss.view.position.set(e.x, e.y);
        if (e.flash > 0) boss.hit();
        continue;
      }
      const node = piece(e.kind, e.ai, e.radius), look4 = looks.get(e.kind)!;
      const heading = Math.atan2(p.y - e.y, p.x - e.x);
      node.shadow.visible = node.body.visible = true;
      node.body.position.set(e.x, e.y);
      node.shadow.position.set(e.x + look4.lift * 0.75, e.y + look4.lift);
      node.body.alpha = e.flash > 0 ? 0.55 : 1;
      node.body.rotation = node.shadow.rotation = heading;
    }
    if (!bossSeen && boss) boss.view.visible = false;
    fx.hazards.draw([...warningShapes(state.boss.warnings), ...enemyWarnings(state)], hazardDt);
    shotTexture ??= fx.bake(cut(outline('diamond', 12), RED, 0, 0.4));
    state.enemyShots.forEach((s, i) => {
      let sprite = shotPool[i];
      if (!sprite) { sprite = new Sprite(shotTexture!); sprite.anchor.set(0.5); fx.above.addChild(sprite); shotPool.push(sprite); }
      sprite.visible = true;
      sprite.position.set(s.x, s.y);
      sprite.rotation = Math.atan2(s.dy, s.dx);
    });
    for (let i = state.enemyShots.length; i < shotPool.length; i++) shotPool[i]!.visible = false;
    hazardDt = 0;
    for (const [kind, pool] of pools) {
      for (let i = used.get(kind) ?? 0; i < pool.length; i++) pool[i]!.shadow.visible = pool[i]!.body.visible = false;
    }
  }

  function fire(state: Run): void {
    const p = state.player;
    if (lastHp < 0) { lastHp = p.hp; lastLevel = state.level; }
    for (const shot of state.pendingShots) {
      if (shot.speed === 0 && shot.range > 0) fx.attacks.pulse(shot.x, shot.y, shot.range);
      else fx.attacks.beam(shot.x, shot.y, Math.atan2(shot.dy, shot.dx), shot.range > 0 ? shot.range : 120, 10);
    }
    for (const kill of state.killEvents) {
      const big = kill.kind === state.boss.defs[0]?.id;
      fx.bursts.shred(kill.x, kill.y, paper(kill.kind), big ? 60 : 6);
      if (big) fx.camera.shake?.(1);
    }
    if (p.hp < lastHp) fx.camera.hurt();
    if (state.level > lastLevel) fx.bursts.levelUp(p.x, p.y);
    lastHp = p.hp;
    lastLevel = state.level;
  }

  return {
    onFrame(run) { fx.onFrame(run); },
    show,
    fire,
    animate(dt, state) {
      const p = state.player, frozen = state.clock.paused || state.phase === 'settlement';
      hazardDt += dt;
      if (!frozen) { merchant.update(dt); portal.update(dt); boss?.update(dt); }
      hero.update({ vx: frozen ? 0 : p.vx, vy: frozen ? 0 : p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0 }, frozen ? 0 : dt);
    },
    render() { fx.render(); },
    start() { fx.start(); },
  };
}
