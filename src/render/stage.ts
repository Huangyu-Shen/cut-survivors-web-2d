// The battle canvas and its camera. The 1600×900 logical view follows the hero
// over an unbounded table; the DOM UI layer scales itself independently.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ORANGE, RED, SAGE, WINE, outline, type ShapeName } from '../core';
import { isAttachment, type PickupKind as RunPickupKind, type Run } from '../game';
import {
  createFxStage, cut, dispatchEvents, drawEliteBar, makeBlades, makeBoss, makeElite, makeHero, makeMerchant, makePickup, makePortal, makeSummon, orbitRing,
  type AuraLook, type Boss, type EliteLook, type FxStage, type Hero, type PickupKind, type Thing,
} from './fx';
import { HEAVY_KINDS, enemyShape, summonShape } from './looks';
import { actionWarnings, enemyWarnings, pullFlows, warningShapes } from './warnings';

/** Which app-level screen is up. */
export type Screen = 'title' | 'stance' | 'play' | 'choice' | 'shop' | 'pause' | 'damage' | 'settlement';

/** The actors inside the actors layer, bottom to top (plan U13: summons sit above pickups, below elites). */
export const ACTOR_ORDER = ['pickupLayer', 'summonLayer', 'merchant', 'portal', 'eliteLayer', 'bossSlot', 'eliteBars', 'hero'] as const;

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
  /** Applies the player's screen-feedback preferences (plan U6/KTD6). */
  configure(options: { screenShake: boolean; damageNumbers: boolean }): void;
  /** Read-only effect counts for the end-to-end checks. */
  stats(): { numbers: number; trauma: number };
}

/** How each kind of ground pickup is drawn. */
const PICKUP_LOOK: Readonly<Record<RunPickupKind, PickupKind>> = { xp: 'xp', gold: 'gold', heal: 'heal', magnet: 'magnet', bomb: 'nuke' };
/** The elite figure each elite class is cut as. */
const ELITE_LOOK: Readonly<Record<'hunter' | 'warden', EliteLook>> = { hunter: 'dart', warden: 'hex' };
const BOSS_FALLBACK_RADIUS = 78, ENEMY_FALLBACK_RADIUS = 30;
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
  // The actors layer, bottom to top: pickups, summons, merchant, portal, elites, the BOSS, the hero.
  const pickupLayer = new Container(), summonLayer = new Container(), eliteLayer = new Container(), bossSlot = new Container(), eliteBars = new Graphics();
  const merchant = makeMerchant();
  merchant.view.visible = false;
  const portal = makePortal();
  portal.view.visible = false;
  const actors: Record<(typeof ACTOR_ORDER)[number], Container> = {
    pickupLayer, summonLayer, merchant: merchant.view, portal: portal.view, eliteLayer, bossSlot, eliteBars, hero: hero.view,
  };
  for (const name of ACTOR_ORDER) fx.layers.actors.addChild(actors[name]);
  const blades = makeBlades(8);
  blades.view.visible = false;
  fx.layers.strikes.addChild(blades.view);
  const pickupPools = new Map<PickupKind, Thing[]>(), pickupUsed = new Map<PickupKind, number>();
  const summonPools = new Map<string, ReturnType<typeof makeSummon>[]>(), summonUsed = new Map<string, number>();
  const elitePools = new Map<string, ReturnType<typeof makeElite>[]>(), eliteUsed = new Map<string, number>();
  const radii = new Map<string, number>();
  // The BOSS figure is built when its fight starts, sized and shaped by its own def id.
  let boss = null as Boss | null, bossRadius = 0, bossKind = '', hazardDt = 0, taped = 0;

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
      const shape = enemyShape(kind, ai), node = new Container();
      node.addChild(cut(outline(shape, radius * 1.15), paper(kind), 0, 0.6));
      if (HEAVY_KINDS.has(kind)) node.addChild(cut(outline(shape, radius * 0.5), '#201B17', 0, 0.4));
      const shade = cut(outline(shape, radius * 1.15), '#372612', 0, 0.6);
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
      fx.layers.crowd.addChild(shadow, body);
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
    hero.update({ vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0, debuffs: state.debuffs.map(d => d.kind) }, 0);
    merchant.view.visible = state.merchant.phase === 'present';
    merchant.view.position.set(state.merchant.x, state.merchant.y);
    portal.view.visible = state.boss.portal !== null;
    if (state.boss.portal) portal.view.position.set(state.boss.portal.x, state.boss.portal.y);
    used.clear();
    eliteUsed.clear();
    eliteBars.clear();
    let bossSeen = false;
    const defs = new Map(state.enemyDefs.map(d => [d.id, d])), auras: AuraLook[] = [];
    for (const e of state.enemies.enemies) {
      // Attachment hit-boxes are drawn as their red summon figure, never as crowd paper (KTD9).
      if (isAttachment(e)) continue;
      if (e.ai === 'ward' && e.hp > 0) {
        const reach = defs.get(e.kind)?.auraRadius;
        if (reach) auras.push({ x: e.x, y: e.y, radius: reach });
      }
      if (e.boss) {
        bossSeen = true;
        if (!boss || bossRadius !== e.radius || bossKind !== e.kind) {
          boss?.view.destroy({ children: true });
          boss = makeBoss(e.radius, e.kind);
          bossRadius = e.radius;
          bossKind = e.kind;
          bossSlot.addChild(boss.view);
          taped = 0;
        }
        // Each card the player has cut gets taped on the BOSS, the newest slapping on.
        for (; taped < cuts.length; taped++) boss.learn(cuts[taped]!, false);
        boss.view.visible = true;
        boss.view.position.set(e.x, e.y);
        if (e.flash > 0) boss.hit();
        continue;
      }
      if (!radii.has(e.kind)) radii.set(e.kind, e.radius);
      if (e.elite !== undefined) {
        const look = ELITE_LOOK[e.elite], key = `${look}:${Math.round(e.radius)}`, index = eliteUsed.get(key) ?? 0;
        eliteUsed.set(key, index + 1);
        const pool = elitePools.get(key) ?? [];
        elitePools.set(key, pool);
        let figure = pool[index];
        if (!figure) { figure = makeElite(look, e.radius); eliteLayer.addChild(figure.view); pool.push(figure); }
        figure.view.visible = true;
        figure.view.position.set(e.x, e.y);
        figure.face(Math.atan2(p.y - e.y, p.x - e.x));
        if (e.flash > 0) figure.hit();
        drawEliteBar(eliteBars, e.x, e.y, e.radius, e.hp / (e.maxHp ?? e.hp));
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
    for (const [key, pool] of elitePools) for (let i = eliteUsed.get(key) ?? 0; i < pool.length; i++) pool[i]!.view.visible = false;
    // Friendly summons are sage, BOSS-cut ones are red; each keeps its kind's paper shape.
    summonUsed.clear();
    for (const summon of state.summons) {
      const key = `${summon.kind}:${summon.fromCut === true ? 'cut' : 'ally'}`, pool = summonPools.get(key) ?? [], index = summonUsed.get(key) ?? 0;
      summonPools.set(key, pool);
      summonUsed.set(key, index + 1);
      let thing = pool[index];
      if (!thing) {
        thing = makeSummon(summonShape(summon.kind), summon.fromCut === true ? RED : SAGE);
        summonLayer.addChild(thing.view);
        pool.push(thing);
      }
      thing.view.visible = true;
      thing.view.position.set(summon.x, summon.y - (summon.hopZ ?? 0));
      thing.face(summon.facing);
    }
    for (const [key, pool] of summonPools) for (let i = summonUsed.get(key) ?? 0; i < pool.length; i++) pool[i]!.view.visible = false;
    fx.zones.draw(state.zones, auras, hazardDt);
    fx.flight.draw(state.bullets);
    const ring = orbitRing(state.cardStates);
    blades.view.visible = ring !== null;
    if (ring) {
      blades.view.position.set(p.x, p.y);
      blades.update(Math.min(8, ring.count), ring.radius, 0, ring.angle);
    }
    pickupUsed.clear();
    for (const pick of state.pickups) {
      const kind = PICKUP_LOOK[pick.kind], pool = pickupPools.get(kind) ?? [], index = pickupUsed.get(kind) ?? 0;
      pickupPools.set(kind, pool);
      pickupUsed.set(kind, index + 1);
      let thing = pool[index];
      if (!thing) { thing = makePickup(kind); pickupLayer.addChild(thing.view); pool.push(thing); }
      thing.view.visible = true;
      thing.view.position.set(pick.x, pick.y);
    }
    for (const [kind, pool] of pickupPools) for (let i = pickupUsed.get(kind) ?? 0; i < pool.length; i++) pool[i]!.view.visible = false;
    fx.pulls.draw(pullFlows(state.boss.warnings), hazardDt);
    fx.hazards.draw([...warningShapes(state.boss.warnings), ...enemyWarnings(state), ...actionWarnings(state.boss.actives)], hazardDt);
    shotTexture ??= fx.bake(cut(outline('diamond', 12), RED, 0, 0.4));
    state.enemyShots.forEach((s, i) => {
      let sprite = shotPool[i];
      if (!sprite) { sprite = new Sprite(shotTexture!); sprite.anchor.set(0.5); fx.layers.warnings.addChild(sprite); shotPool.push(sprite); }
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
    // Projectile shots are drawn in flight from run.bullets; only area shots need their own look.
    for (const shot of state.pendingShots) {
      if (shot.speed === 0 && shot.range > 0) fx.attacks.pulse(shot.x, shot.y, shot.range);
    }
    const elites = state.enemies.enemies.filter(e => e.hp > 0 && (e.elite !== undefined || e.boss === true));
    dispatchEvents(state.events, state.killEvents, fx, {
      hero: p,
      elites,
      radiusOf: (kind, big) => (big ? bossRadius || BOSS_FALLBACK_RADIUS : radii.get(kind) ?? ENEMY_FALLBACK_RADIUS),
      colorOf: kind => (kind ? paper(kind) : RED),
    });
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
      if (!frozen) {
        merchant.update(dt); portal.update(dt); boss?.update(dt);
        for (const pool of summonPools.values()) for (const thing of pool) if (thing.view.visible) thing.update(dt);
        for (const pool of pickupPools.values()) for (const thing of pool) if (thing.view.visible) thing.update(dt);
        for (const pool of elitePools.values()) for (const figure of pool) if (figure.view.visible) figure.update(dt);
      }
      hero.update({ vx: frozen ? 0 : p.vx, vy: frozen ? 0 : p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0, debuffs: state.debuffs.map(d => d.kind) }, frozen ? 0 : dt);
    },
    render() { fx.render(); },
    start() { fx.start(); },
    configure(options) {
      fx.camera.configure({ shake: options.screenShake });
      fx.numbers.configure({ enabled: options.damageNumbers });
    },
    stats() { return { numbers: fx.numbers.showing(), trauma: fx.camera.trauma() }; },
  };
}
