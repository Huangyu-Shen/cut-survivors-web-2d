// A summon on the table (Area D plan KTD10/KTD16): `figurePose` turns the state of a
// SummonInstance into numbers (pure, no canvas), and a figure only applies them to
// sprites baked once per kind and side. Nothing here reads a card id; the tags on
// the parts say what moves (see the tag list at the top of figures.ts).
import { Container, Sprite } from 'pixi.js';
import { SUMMON_LOOKS, SUMMON_TUNING, type SummonLooks } from '../../content';
import type { SummonInstance } from '../../game';
import { figureFor, type Camp } from './figures';
import type { BakedFigure, SummonBaker } from './index';

/** What figurePose reads of a summon: the instance fields that decide how it looks. */
export type PoseInput = Pick<SummonInstance, 'id' | 'kind' | 'facing' | 'cooldownLeft' | 'timeLeft' | 'maxTime'>
  & Partial<Pick<SummonInstance, 'speed' | 'phase' | 'hopZ' | 'splitDone' | 'row'>>;

/** What a figure remembers between frames: the last cooldown and when the latest kick began. */
export interface FigureMemory {
  cooldownLeft: number;
  kickAt: number;
}

/** How one tagged part moves: figure units, radians, a scale and an opacity share. */
export interface PartPose {
  dx: number;
  dy: number;
  rotation: number;
  scale: number;
  alpha: number;
  visible: boolean;
}

/** A summon's look this frame. Lengths in `dx`/`dy` are figure units; `lift`, `bob` and `shakeX` are logical pixels. */
export interface Pose {
  /** Whole-figure scale: 1, or the split share for a firefly child. */
  size: number;
  /** Pixels the body is raised off the ground (a hop); the ground shadow stays put. */
  lift: number;
  /** Pixels the body floats up and down while it moves. */
  bob: number;
  /** Pixels the body shakes sideways while a charger winds up. */
  shakeX: number;
  /** Radians the body sways from its facing while it waddles. */
  sway: number;
  /** Body stretch along and across the facing. */
  stretchX: number;
  stretchY: number;
  /** Ground shadow size and opacity shares; they fall as the body rises. */
  shadowScale: number;
  shadowAlpha: number;
  /** How many heads to draw on a figure with head parts. */
  heads: number;
  /** Warning flashes per second, 0 while the summon is not about to go. */
  alarmHz: number;
  /** Animation of the parts that carry a tag, by tag; an untagged or unlisted part stays as drawn. */
  tags: Readonly<Record<string, PartPose>>;
  /** The memory to hand back next frame. */
  next: FigureMemory;
}

const NEUTRAL: PartPose = { dx: 0, dy: 0, rotation: 0, scale: 1, alpha: 1, visible: true };
const tagPose = (over: Partial<PartPose>): PartPose => ({ ...NEUTRAL, ...over });
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** A memory for a summon seen for the first time, so its first cooldown does not read as a kick. */
export function freshMemory(summon: Pick<SummonInstance, 'cooldownLeft'>): FigureMemory {
  return { cooldownLeft: summon.cooldownLeft, kickAt: Number.NEGATIVE_INFINITY };
}

/**
 * The pose of a summon at time `t`. `memory` is the previous frame's: a cooldown that went
 * up since then means the summon just fired, swung or landed, which starts a kick that
 * lasts `kick_seconds`. A figure that is still (`speed` of 0 or none) does not float.
 */
export function figurePose(
  summon: PoseInput, memory: FigureMemory, t: number, looks: SummonLooks = SUMMON_LOOKS, splitShare: number = SUMMON_TUNING.splitChildShare,
): Pose {
  const s = looks.states, row = summon.row ?? {};
  const next: FigureMemory = { cooldownLeft: summon.cooldownLeft, kickAt: summon.cooldownLeft > memory.cooldownLeft ? t : memory.kickAt };
  const progress = (t - next.kickAt) / s.kick_seconds, kick = progress >= 0 && progress < 1 ? Math.sin(Math.PI * progress) : 0;
  const moving = (summon.speed ?? 0) > 0, gait = figureFor(summon.kind).gait;
  const hopHeight = row.hopHeight ?? 0, hopZ = summon.hopZ ?? 0;
  const air = hopZ > 0 ? (hopHeight > 0 ? clamp01(hopZ / hopHeight) : 1) : 0;
  const charging = summon.phase === 'charge';
  const chargeInterval = row.chargeInterval ?? 0;
  const windup = !charging && chargeInterval > 0 && summon.cooldownLeft > 0 && summon.cooldownLeft / chargeInterval < s.windup_share;
  const alarmShare = summon.maxTime > 0 ? summon.timeLeft / summon.maxTime : 1;
  const alarmed = alarmShare < s.imp_alarm_share;
  const urgency = alarmed ? 1 - alarmShare / s.imp_alarm_share : 0;
  const alarmHz = alarmed ? s.imp_flash_hz_min + (s.imp_flash_hz_max - s.imp_flash_hz_min) * urgency : 0;
  const second = alarmed && Math.floor(t * alarmHz * 2) % 2 === 1;
  const spin = t * s.spin_hz * TAU, flap = (1 + Math.abs(Math.cos(t * s.flap_hz * Math.PI))) / 2;
  const pulse = (1 + Math.sin(t * s.glow_hz * TAU + summon.id)) / 2, flicker = (1 + Math.sin(t * s.spark_hz * TAU + summon.id)) / 2;
  const child = summon.splitDone === true;
  const rotorFirst = Math.floor(t * s.rotor_hz) % 2 === 0;
  const hops = hopHeight > 0;

  let stretchX = 1, stretchY = 1;
  if (charging) { stretchX = s.charge_lean; stretchY = 1 / Math.sqrt(s.charge_lean); }
  else if (windup) { stretchY = s.windup_squat; stretchX = 1 / s.windup_squat; }
  else if (air > 0) { stretchX = 1 + s.hop_stretch * air; stretchY = 1 / stretchX; }
  else if (hops && kick > 0) { stretchX = 1 + s.land_squash * kick; stretchY = 1 - s.land_squash * kick; }

  const tags: Record<string, PartPose> = {
    rotor_a: tagPose({ visible: rotorFirst }), rotor_b: tagPose({ visible: !rotorFirst }),
    barrel: tagPose({ dx: -s.kick_reach * kick }), beak: tagPose({ dx: s.kick_reach * kick }),
    wing: tagPose({ scale: flap }), wing_r: tagPose({ scale: flap, visible: !child }),
    glow: tagPose({ scale: (1 + pulse) / 2, alpha: (1 + pulse) / 2, visible: !child }),
    petal: tagPose({ scale: 1 + s.petal_open * kick }),
    spark: tagPose({ scale: (1 + flicker) / 2 }),
    alarm_a: tagPose({ visible: alarmed && !second }), alarm_b: tagPose({ visible: second }),
    trail1: tagPose({ visible: charging, alpha: s.charge_trail }),
    trail2: tagPose({ visible: charging, alpha: s.charge_trail / 2 }),
    trail3: tagPose({ visible: charging, alpha: s.charge_trail / 3 }),
    ear_l: tagPose({ rotation: -s.ear_press_rad * air }), ear_r: tagPose({ rotation: s.ear_press_rad * air }),
    ring: tagPose({ rotation: spin, scale: 1 + s.ring_burst * kick }),
    blade: tagPose({ rotation: s.swing_rad * kick }), halo: tagPose({ rotation: spin }),
    flame: tagPose({ visible: kick > 0, alpha: kick }),
  };
  const heads = Math.min(s.max_heads, Math.max(1, Math.round(row.headCount ?? s.default_heads)));
  const shadowScale = 1 - (1 - s.hop_shadow_min) * air;
  return {
    size: child ? splitShare : 1, lift: hopZ,
    bob: moving && gait === 'bob' ? Math.sin(t * s.bob_hz * TAU + summon.id) * s.bob_amp : 0,
    shakeX: windup ? Math.sin(t * s.shake_hz * TAU) * s.windup_shake : 0,
    sway: moving && gait === 'waddle' ? Math.sin(t * s.waddle_hz * TAU + summon.id) * s.waddle_rad : 0,
    stretchX, stretchY, shadowScale, shadowAlpha: shadowScale, heads, alarmHz, tags, next,
  };
}

/** One summon figure on the table: a container of sprites that `update` poses. */
export interface Figure {
  view: Container;
  /** Poses the sprites for this summon at time `t` (seconds that only advance while the game runs). */
  update(summon: SummonInstance, t: number): void;
}

/** The figures in use this frame, pooled by `${kind}:${camp}`. */
export interface FigurePool {
  /** Starts a frame: every figure becomes free. */
  begin(): void;
  /** The next free figure for this summon, made on first need; it is shown and added to the layer. */
  acquire(summon: SummonInstance): Figure;
  /** Ends a frame: the figures nobody acquired are hidden. */
  end(): void;
  /** Figures acquired in the latest frame, by side. */
  drawn(): { ally: number; enemy: number };
}

interface Piece {
  sprite: Sprite;
  part: BakedFigure['parts'][number];
  head: number;
}

function makeFigure(baked: BakedFigure, looks: SummonLooks, seed: SummonInstance): Figure {
  const view = new Container(), pieces: Piece[] = [];
  const px = looks.states.unit * (looks.figures[baked.kind]?.scale ?? 1);
  for (const part of baked.parts) {
    for (let head = 0; head < (part.repeat === 'heads' ? looks.states.max_heads : 1); head++) {
      const sprite = new Sprite(part.texture);
      sprite.anchor.set(part.anchor[0], part.anchor[1]);
      view.addChild(sprite);
      pieces.push({ sprite, part, head });
    }
  }
  let memory = freshMemory(seed), owner = seed.id;
  return {
    view,
    update(summon, t) {
      // A pooled figure handed to another summon starts from that summon's own cooldown, so it never reads as a kick.
      if (summon.id !== owner) { owner = summon.id; memory = freshMemory(summon); }
      const pose = figurePose(summon, memory, t, looks);
      memory = pose.next;
      const turn = summon.facing + pose.sway;
      for (const { sprite, part, head } of pieces) {
        const tag = (part.tag === undefined ? undefined : pose.tags[part.tag]) ?? NEUTRAL;
        sprite.visible = tag.visible && (part.repeat !== 'heads' || head < pose.heads);
        if (!sprite.visible) continue;
        sprite.alpha = part.alpha * tag.alpha;
        const ground = part.layer === 'shadow' || part.follow === 'fixed';
        if (ground) {
          const share = part.layer === 'shadow' ? pose.shadowScale : 1;
          sprite.position.set(part.at[0] * pose.size, part.at[1] * pose.size);
          sprite.scale.set(share * pose.size * tag.scale);
          sprite.rotation = tag.rotation;
          if (part.layer === 'shadow') sprite.alpha = part.alpha * pose.shadowAlpha;
          continue;
        }
        const upright = part.follow === 'upright', around = part.repeat === 'heads' ? (TAU * head) / pose.heads : 0;
        const sx = upright ? pose.size : pose.stretchX * pose.size, sy = upright ? pose.size : pose.stretchY * pose.size;
        const lx = part.at[0] * sx + tag.dx * px, ly = part.at[1] * sy + tag.dy * px;
        const cos = Math.cos(around), sin = Math.sin(around), rx = lx * cos - ly * sin, ry = lx * sin + ly * cos;
        const lean = upright ? 0 : turn, c = Math.cos(lean), n = Math.sin(lean);
        sprite.position.set(rx * c - ry * n + pose.shakeX, rx * n + ry * c + pose.bob - pose.lift);
        sprite.scale.set(sx * tag.scale, sy * tag.scale);
        sprite.rotation = lean + around + tag.rotation;
      }
    },
  };
}

/** The side a summon fights on: a BOSS- or elite-cut one is the enemy's red paper. */
export function campOf(summon: Pick<SummonInstance, 'fromCut'>): Camp {
  return summon.fromCut === true ? 'enemy' : 'ally';
}

/** A pool whose figures are added to `layer`; textures come from `baker`, numbers from `looks`. */
export function makeFigurePool(baker: SummonBaker, layer: Container, looks: SummonLooks = SUMMON_LOOKS): FigurePool {
  const pools = new Map<string, Figure[]>(), used = new Map<string, number>(), sides = { ally: 0, enemy: 0 };
  return {
    begin() { used.clear(); sides.ally = 0; sides.enemy = 0; },
    drawn: () => ({ ...sides }),
    acquire(summon) {
      const camp = campOf(summon), key = `${summon.kind}:${camp}`, pool = pools.get(key) ?? [], index = used.get(key) ?? 0;
      pools.set(key, pool);
      used.set(key, index + 1);
      sides[camp]++;
      let figure = pool[index];
      if (!figure) {
        figure = makeFigure(baker.figure(summon.kind, camp), looks, summon);
        layer.addChild(figure.view);
        pool.push(figure);
      }
      figure.view.visible = true;
      return figure;
    },
    end() {
      for (const [key, pool] of pools) for (let i = used.get(key) ?? 0; i < pool.length; i++) pool[i]!.view.visible = false;
    },
  };
}
