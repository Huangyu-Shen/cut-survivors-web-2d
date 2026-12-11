// The battle canvas and its camera. The 1600×900 logical view follows the hero
// over an unbounded table; the DOM UI layer scales itself independently.
// The ordinary crowd, the pickups and the enemy shots are batch particles drawn
// from one pre-baked atlas (Area D plan KTD1–KTD5); everything else keeps its
// own figure.
import { Container, Graphics } from 'pixi.js';
import { RED, type ShapeName } from '../core';
import { readAttackLooks, ENEMIES, ENEMY, LAYERS, PICKUP_TUNING, RENDER_LOOKS, type AttackLook, type CutMark } from '../content';
import { isAttachment, type Run } from '../game';
import {
  createFxStage, dispatchEvents, drawEliteBar, footprintSpread, isFullTurn, makeBlades, makeBoss, makeElite, makeHero,
  makeMerchant, makePortal, orbitRing,
  type AuraLook, type Boss, type BudgetStats, type EliteLook, type FxStage, type Hero, type MarkSpot,
} from './fx';
import { paintBatchAtlas, type BatchAtlas } from './batch/atlas';
import { makeBatch, type Batch, type BatchStats } from './batch/containers';
import { facingIndex } from './batch/facing';
import { makeInterpolator } from './interp';
import { crowdPaper } from './looks';
import { makeFigurePool } from './summons/figure';
import { makeSummonBaker } from './summons';
import { actionWarnings, enemyWarnings, pullFlows, warningShapes } from './warnings';

/** Which app-level screen is up. */
export type Screen = 'title' | 'stance' | 'play' | 'choice' | 'shop' | 'pause' | 'damage' | 'settlement';

/** The actors inside the actors layer, bottom to top (plan U13: summons sit above pickups, below elites; the hero has a layer of their own above everything). */
export const ACTOR_ORDER = ['pickupLayer', 'summonLayer', 'merchant', 'portal', 'eliteLayer', 'bossSlot', 'eliteBars'] as const;

/** The drawn battle and the frame loop PixiJS runs for it. */
export interface Stage {
  /** Runs on every frame, before it is drawn, with seconds since the last one. */
  onFrame(run: (seconds: number) => void): void;
  /**
   * Positions the camera, hero, enemies and anything else from the authoritative
   * run state. `alpha` is how far the game is between the last two fixed steps:
   * entities are drawn between their remembered and current spot.
   */
  show(screen: Screen, state: Run, cuts?: readonly CutMark[], alpha?: number): void;
  /** Remembers where every entity stands right before a simulation step moves it. */
  snapshot(state: Run): void;
  /** Starts the one-off looks for what the latest step did: attacks, kills, level-ups, hits. */
  fire(state: Run): void;
  /** Advances the hero's and the batch's paper animation by real frame seconds. */
  animate(dt: number, state: Run): void;
  /** Ages the effects when the frame loop is not running (tool pages stepping by hand). */
  tickEffects(dt: number): void;
  /** Draws now, outside the loop. */
  render(): void;
  /** While idle (a modal screen is up) the loop keeps stepping but stops repainting the battle. */
  setIdle(idle: boolean): void;
  /** Starts the frame loop. */
  start(): void;
  /** Applies the player's screen-feedback preferences (plan U6/KTD6). */
  configure(options: { screenShake: boolean; damageNumbers: boolean }): void;
  /** Read-only effect counts for the end-to-end checks. */
  stats(): {
    numbers: number; trauma: number; batch: BatchStats;
    summons: { ally: number; enemy: number };
    /** Paper trail particles alive this frame (Area F U15). */
    trails: number;
    /** Verdict marks drawn this frame (Area F U18). */
    marks: number;
    /** Effect graphics made since startup (the pools keep it at zero, R6) and the large effects' budget (R4). */
    effects: { created: number } & BudgetStats;
    draws: number; renders: number;
  };
  /** The graphics card and driver the battle is drawn with, for the stress evidence. */
  gpu(): string;
}

/** The elite figure each elite class is cut as. */
const ELITE_LOOK: Readonly<Record<'hunter' | 'warden', EliteLook>> = { hunter: 'dart', warden: 'hex' };
const BOSS_FALLBACK_RADIUS = 78, ENEMY_FALLBACK_RADIUS = 30;
const FACINGS = RENDER_LOOKS.crowd.facings;

/** The table colour the paper texture is drawn in; a floor's own paper tints it from there. */
const BASE_PAPER = 0xede6d6;

/** A tint that turns the base paper into `paper` (both '#rrggbb'). */
function paperTint(paper: string): number {
  const to = parseInt(paper.slice(1), 16);
  const channel = (shift: number): number => Math.min(255, Math.round((((to >> shift) & 255) / ((BASE_PAPER >> shift) & 255)) * 255));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** The crowd, loot and shot sheets' starting sizes, computed from content. */
function batchCaps(): { crowd: number; loot: number; foeShots: number } {
  const maxCap = Math.max(...LAYERS.map(layer => layer.rage.targetCap));
  const maxWave = Math.max(0, ...LAYERS.map(layer => Math.max(0, ...(layer.hordeWaves ?? []).map(wave => wave.count))));
  const maxShots = Math.max(0, ...LAYERS.map(layer => layer.maxEnemyShots ?? 0));
  return { crowd: maxCap + maxWave + RENDER_LOOKS.crowd.crowd_headroom, loot: PICKUP_TUNING.poolCapacity, foeShots: maxShots };
}

/**
 * Sets up the canvas at 1600×900. The frame loop stays stopped until start().
 * Title, stance and pause screens are DOM UI; this draws the battle table.
 */
export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const W = 1600, H = 900;
  // The player asked for less motion: large effects end sooner and trails are off.
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx: FxStage = await createFxStage(canvas, W, H, { reducedMotion: still });
  const hero: Hero = makeHero(RENDER_LOOKS.hero);
  // The actors layer, bottom to top: pickups, summons, merchant, portal, elites, the BOSS.
  const pickupLayer = new Container(), summonLayer = new Container(), eliteLayer = new Container(), bossSlot = new Container(), eliteBars = new Graphics();
  const merchant = makeMerchant();
  merchant.view.visible = false;
  const portal = makePortal();
  portal.view.visible = false;
  const actors: Record<(typeof ACTOR_ORDER)[number], Container> = {
    pickupLayer, summonLayer, merchant: merchant.view, portal: portal.view, eliteLayer, bossSlot, eliteBars,
  };
  for (const name of ACTOR_ORDER) fx.layers.actors.addChild(actors[name]);
  fx.layers.hero.addChild(hero.view);
  const blades = makeBlades(RENDER_LOOKS.effects.orbit_blades);
  blades.view.visible = false;
  fx.layers.strikes.addChild(blades.view);
  const summons = makeFigurePool(makeSummonBaker(fx.bake), summonLayer);
  const elitePools = new Map<string, ReturnType<typeof makeElite>[]>(), eliteUsed = new Map<string, number>();
  const radii = new Map<string, number>();
  // The BOSS figure is built when its fight starts, sized and shaped by its own def id.
  let boss = null as Boss | null, bossRadius = 0, bossKind = '', hazardDt = 0, taped = 0;
  // The crowd, pickups and enemy shots share one pre-baked atlas, drawn as particles.
  const atlasScale = Math.max(1, Math.min(fx.resolution(), RENDER_LOOKS.crowd.atlas_max_scale));
  const atlas: BatchAtlas = paintBatchAtlas(atlasScale, RENDER_LOOKS, ENEMIES.filter(def => def.eliteKind === undefined));
  const batch: Batch = makeBatch(atlas, batchCaps(), fx.layers, pickupLayer);
  let batchT = 0, flashed = 0;
  let lastHp = -1, lastLevel = 0;
  // Where every entity stood before the last fixed step, for the frame-to-frame
  // glide; a jump past render_looks.motion.snap_distance snaps instead.
  const interp = makeInterpolator(RENDER_LOOKS.motion.snap_distance);
  /** The card that owns each source slot this frame (held or sealed, U14/KTD13). */
  const owners = new Map<number, AttackLook>();
  const marked: MarkSpot[] = [];
  let draws = 0;

  function readOwners(state: Run): void {
    readAttackLooks(state.cardStates, owners);
  }
  const lookOf = (bullet: { source?: number }) => bullet.source === undefined ? undefined : owners.get(bullet.source);

  function snapshot(state: Run): void {
    const p = state.player;
    interp.remember(p, p.x, p.y);
    for (const e of state.enemies.enemies) interp.remember(e, e.x, e.y);
    for (const summon of state.summons) interp.remember(summon, summon.x, summon.y);
    for (const bullet of state.bullets) interp.remember(bullet, bullet.x, bullet.y);
    for (const shot of state.enemyShots) interp.remember(shot, shot.x, shot.y);
    for (const pick of state.pickups) interp.remember(pick, pick.x, pick.y);
    interp.remember(state.merchant, state.merchant.x, state.merchant.y);
  }

  function show(_screen: Screen, state: Run, cuts: readonly CutMark[] = [], alpha = 1): void {
    draws++;
    readOwners(state);
    marked.length = 0;
    const p = state.player;
    const [px, py] = interp.pos(p, p.x, p.y, alpha);
    fx.field.position.set(W / 2 - px, H / 2 - py);
    fx.ground.tilePosition.set(-px, -py);
    fx.ground.tint = paperTint(state.layers[state.layerIndex]!.paper);
    hero.view.position.set(px, py);
    hero.update({ vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0, debuffs: state.debuffs.map(d => d.kind) }, 0);
    merchant.view.visible = state.merchant.phase === 'present' || state.merchant.phase === 'arriving';
    {
      const [mx, my] = interp.pos(state.merchant, state.merchant.x, state.merchant.y, alpha);
      merchant.view.position.set(mx, my);
    }
    portal.view.visible = state.boss.portal !== null;
    if (state.boss.portal) portal.view.position.set(state.boss.portal.x, state.boss.portal.y);
    eliteUsed.clear();
    eliteBars.clear();
    let bossSeen = false;
    const defs = new Map(state.enemyDefs.map(d => [d.id, d])), auras: AuraLook[] = [];
    batch.ensureCrowd(state.enemies.enemies.length);
    let crowdN = 0;
    flashed = 0;
    for (const e of state.enemies.enemies) {
      // Attachment hit-boxes are drawn as their red summon figure, never as crowd paper (KTD9).
      if (isAttachment(e)) continue;
      const [ex, ey] = interp.pos(e, e.x, e.y, alpha);
      // Verdict marks ride above the enemy in the firing card's own paper colour.
      if (e.marks) {
        let stacks = 0, markColor = RED;
        for (const slot of Object.keys(e.marks)) {
          const count = e.marks[Number(slot)] ?? 0;
          if (count <= 0) continue;
          stacks += count;
          const look = owners.get(Number(slot));
          if (look) markColor = look.color;
        }
        if (stacks > 0) marked.push({ x: ex, y: ey, radius: e.radius, count: stacks, color: markColor });
      }
      if (e.ai === 'ward' && e.hp > 0) {
        const reach = defs.get(e.kind)?.auraRadius;
        if (reach) auras.push({ x: ex, y: ey, radius: reach });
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
        boss.view.position.set(ex, ey);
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
        figure.view.position.set(ex, ey);
        figure.face(Math.atan2(py - ey, px - ex));
        if (e.flash > 0) figure.hit();
        drawEliteBar(eliteBars, ex, ey, e.radius, e.hp / (e.maxHp ?? e.hp));
        continue;
      }
      const frames = atlas.crowd.get(e.kind);
      if (!frames) continue;
      const facing = facingIndex(px - ex, py - ey, FACINGS);
      const flash = e.flash > 0;
      const texture = flash ? frames.flash[facing % frames.flash.length]! : frames.normal[facing]!;
      const particle = batch.crowd.all[crowdN]!;
      if (particle.texture !== texture) particle.texture = texture;
      particle.x = ex;
      particle.y = ey;
      crowdN++;
      if (flash) flashed++;
    }
    batch.crowd.parkFrom(crowdN);
    if (!bossSeen && boss) boss.view.visible = false;
    for (const [key, pool] of elitePools) for (let i = eliteUsed.get(key) ?? 0; i < pool.length; i++) pool[i]!.view.visible = false;
    // Friendly summons are sage paper, BOSS-cut ones red with ink cuts; each kind keeps its own layered figure.
    summons.begin();
    for (const summon of state.summons) {
      const figure = summons.acquire(summon);
      const [sx, sy] = interp.pos(summon, summon.x, summon.y, alpha);
      figure.view.position.set(sx, sy);
      figure.update(summon, batchT);
    }
    summons.end();
    fx.zones.draw(state.zones, auras, hazardDt, source => source === undefined ? undefined : owners.get(source)?.color);
    fx.flight.draw(state.bullets, alpha, interp, lookOf, batchT);
    if (!still) {
      // One paper chip behind each flying attack, tinted with its card's paper.
      for (const b of state.bullets) {
        const look = lookOf(b);
        if (!look || look.trail === 'none' || b.speed <= 0) continue;
        const [bx, by] = interp.pos(b, b.x, b.y, alpha);
        fx.trails.emit(bx, by, look.color, look.trail, b.dx * b.speed, b.dy * b.speed);
      }
    }
    // The spots already carry the interpolated crowd position; the layer only draws them.
    fx.marks.draw(marked, batchT);
    const ring = orbitRing(state.cardStates);
    blades.view.visible = ring !== null;
    if (ring) {
      blades.view.position.set(px, py);
      blades.update(Math.min(RENDER_LOOKS.effects.orbit_blades, ring.count), ring.radius, 0, ring.angle, owners.get(ring.source)?.color);
    }
    batch.ensureLoot(state.pickups.length);
    const { bob_amp: bobAmp, bob_hz: bobHz, gold_spin_hz: spin, gold_frames: goldFrames } = RENDER_LOOKS.pickups;
    let lootN = 0, dropN = 0;
    for (const pick of state.pickups) {
      const texture = pick.kind === 'gold'
        ? atlas.loot.gold[Math.floor(batchT * spin + pick.id) % goldFrames]!
        : pick.kind === 'xp' ? atlas.loot.xp : atlas.loot[pick.kind];
      const drop = pick.kind !== 'gold' && pick.kind !== 'xp';
      if (drop) batch.ensureDrops(dropN + 1);
      const particle = drop ? batch.drops.all[dropN++]! : batch.loot.all[lootN++]!;
      if (particle.texture !== texture) particle.texture = texture;
      const [kx, ky] = interp.pos(pick, pick.x, pick.y, alpha);
      particle.x = kx;
      particle.y = ky + Math.sin(batchT * bobHz + pick.id) * bobAmp;
    }
    batch.loot.parkFrom(lootN);
    batch.drops.parkFrom(dropN);
    fx.pulls.draw(pullFlows(state.boss.warnings), hazardDt);
    fx.hazards.draw([...warningShapes(state.boss.warnings), ...enemyWarnings(state), ...actionWarnings(state.boss.actives)], hazardDt);
    batch.ensureFoeShots(state.enemyShots.length);
    state.enemyShots.forEach((s, i) => {
      const particle = batch.foeShots.all[i]!;
      const [sx, sy] = interp.pos(s, s.x, s.y, alpha);
      particle.x = sx;
      particle.y = sy;
      particle.texture = atlas.foeShots[facingIndex(s.dx, s.dy, FACINGS)]!;
    });
    batch.foeShots.parkFrom(state.enemyShots.length);
    hazardDt = 0;
  }

  function fire(state: Run): void {
    const p = state.player;
    if (lastHp < 0) { lastHp = p.hp; lastLevel = state.level; }
    readOwners(state);
    fx.budget.focus(p.x, p.y, W, H);
    // Projectile shots are drawn in flight from run.bullets; instant attacks draw
    // the footprint of the card's own look, so the picture matches the hit area.
    for (const shot of state.pendingShots) {
      if (shot.speed !== 0 || !(shot.range > 0)) continue;
      const look = owners.get(shot.source);
      const angle = Math.atan2(shot.dy, shot.dx);
      switch (look?.impact ?? 'pulse') {
        case 'slash': fx.attacks.slash(shot.x, shot.y, angle, shot.arc ?? Math.PI * 2, shot.range, look?.color); break;
        case 'fan': {
          // A fan row without an arc covers the whole circle: draw the real disc,
          // never a default wedge pointing right (Area F M3 review P1-1).
          const spread = footprintSpread(shot.arc);
          if (isFullTurn(spread)) fx.attacks.pulse(shot.x, shot.y, shot.range, look?.color);
          else fx.attacks.fan(shot.x, shot.y, angle, spread, shot.range, look?.color);
          break;
        }
        case 'ring': fx.attacks.ring(shot.x, shot.y, shot.range, look?.color); break;
        case 'strike': fx.attacks.strike(shot.x, shot.y, shot.range, look?.color); break;
        case 'blast': fx.attacks.blast(shot.x, shot.y, shot.range, look?.color); break;
        default: fx.attacks.pulse(shot.x, shot.y, shot.range, look?.color); break;
      }
    }
    const elites = state.enemies.enemies.filter(e => e.hp > 0 && (e.elite !== undefined || e.boss === true));
    dispatchEvents(state.events, state.killEvents, fx, {
      hero: p,
      elites,
      radiusOf: (kind, big) => (big ? bossRadius || BOSS_FALLBACK_RADIUS : radii.get(kind) ?? ENEMY_FALLBACK_RADIUS),
      colorOf: kind => (kind ? crowdPaper(kind) : ENEMY.boss_layers[0]!),
      looks: RENDER_LOOKS.effects,
    });
    if (p.hp < lastHp) fx.camera.hurt();
    if (state.level > lastLevel) fx.bursts.levelUp(p.x, p.y);
    lastHp = p.hp;
    lastLevel = state.level;
  }

  return {
    onFrame(run) { fx.onFrame(run); },
    show,
    snapshot,
    fire,
    animate(dt, state) {
      const p = state.player, frozen = state.clock.paused || state.phase === 'settlement';
      hazardDt += dt;
      if (!frozen) {
        batchT += dt;
        merchant.update(dt); portal.update(dt); boss?.update(dt);
        for (const pool of elitePools.values()) for (const figure of pool) if (figure.view.visible) figure.update(dt);
      }
      hero.update({ vx: frozen ? 0 : p.vx, vy: frozen ? 0 : p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0, debuffs: state.debuffs.map(d => d.kind) }, frozen ? 0 : dt);
    },
    tickEffects(dt) { fx.tick(dt); },
    render() { fx.render(); },
    setIdle(idle) { fx.setIdle(idle); },
    start() { fx.start(); },
    configure(options) {
      fx.camera.configure({ shake: options.screenShake });
      fx.numbers.configure({ enabled: options.damageNumbers });
    },
    stats() {
      return {
        numbers: fx.numbers.showing(),
        trauma: fx.camera.trauma(),
        batch: { ...batch.counts(), flash: flashed, overflow: batch.overflow, leaks: batch.leaks() },
        summons: summons.drawn(),
        trails: fx.trails.count(),
        marks: fx.marks.count(),
        effects: { created: fx.attacks.created() + fx.bursts.created() + fx.scraps.created() + fx.numbers.created(), ...fx.budget.stats() },
        draws,
        renders: fx.renderCount(),
      };
    },
    gpu: () => fx.gpu(),
  };
}
