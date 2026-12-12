// Live BOSS actions (M2): what happens after an own move's warning expires when the move is
// not a one-shot shape settlement. The whitelist is data (data/bosses.json `action`); every
// timing, speed and reach is a data param. Damage still flows through queueHeroHit only.
import type { BossDef } from '../../content';
import type { EnemyInstance } from '../enemies/runtime';
import type { HazardShapeData } from '../combat/hazard';
import { hazardContainsCircle } from './safety';
import { segmentDistance } from '../combat/hazard';
import { queueHeroHit } from '../combat/hero';
import { EVT_HAZARD_IMPACT, EVT_PULL } from '../combat/events';
import { enqueueEnemyShot } from '../enemies/ai';
import { enqueueSpawn } from '../combat/spawns';
import { currentLayer, type Run } from '../world/run';
import { moveDamageScale } from '../difficulty';
import type { ActiveWarning } from './fight';
import type { BossMove } from './boss1';
import { startDash } from './dash';

const TAU = Math.PI * 2;
/** Which paper figure a crossfire turret is drawn with. */
const TURRET_FIGURE = 'w_turret';
const EPS = 1e-9;

interface Point { x: number; y: number }

interface ActionBase {
  castId: string;
  casterId: number;
  moveId: string;
  /** The BOSS position captured when the warning began. */
  origin: Point;
  /** The hero position captured when the warning began. */
  target: Point;
  /** Exactly the warning geometry the player was shown. */
  hazards: HazardShapeData[];
  /** Layer-scaled damage of one hit. */
  damage: number;
  heroRadius: number;
}

/** A sword ring sweeping outward once; each ring can land at most one hit. */
export interface ExpandingRingAction extends ActionBase {
  kind: 'expandingRing';
  cx: number;
  cy: number;
  inner: number;
  outer: number;
  band: number;
  expand: number;
  gaps: number;
  gapWidth: number;
  gapOffset: number;
  elapsed: number;
  hit: boolean;
}

/** One line from the BOSS turning at a fixed rate; it can land at most one hit. */
export interface BeamAction extends ActionBase {
  kind: 'beam';
  start: number;
  /** Radians per second. */
  speed: number;
  duration: number;
  length: number;
  halfWidth: number;
  elapsed: number;
  hit: boolean;
}

/** Pre-shown legs judged one by one, or a second warning group judged after `rewarn`. */
export interface SequenceAction extends ActionBase {
  kind: 'sequence';
  mode: 'legs' | 'rewarn';
  legs: HazardShapeData[];
  groups: HazardShapeData[][];
  legInterval: number;
  rewarn: number;
  stage: number;
  nextAt: number;
  elapsed: number;
  /** Only the batch now warned claims ground for the safety check. */
  currentOnly?: boolean;
}

/** Two counter-rotating arm groups emitted from the core in volleys. */
export interface HelixAction extends ActionBase {
  kind: 'helix';
  baseA: number;
  baseB: number;
  arms: number;
  angleStep: number;
  interval: number;
  duration: number;
  speed: number;
  range: number;
  radius: number;
  elapsed: number;
  nextAt: number;
  volleys: number;
}

/** The one-shot critical entry: safe-zone preview, link/rearrange, then a fixed barrage. */
export interface RearrangeAction extends ActionBase {
  kind: 'rearrange';
  stage: 'link' | 'volley';
  stageLeft: number;
  link: number;
  rotateArc: number;
  centers: Point[];
  rotated: Point[];
  volleyWarning: number;
  volleyAngles: number[];
  volleySpeed: number;
  volleyRange: number;
  volleyRadius: number;
}

export type OwnAction = ExpandingRingAction | SequenceAction | HelixAction | RearrangeAction | BeamAction;

function num(move: BossMove, key: string): number {
  return move.params?.[key] ?? 0;
}

function hitHero(run: Run, damage: number, moveId: string): void {
  queueHeroHit(run, damage, 'boss_hazard', 0, moveId);
  run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(damage));
}

function linesOf(hazards: readonly HazardShapeData[]): Extract<HazardShapeData, { shape: 'line' }>[] {
  return hazards.filter((h): h is Extract<HazardShapeData, { shape: 'line' }> => h.shape === 'line');
}

function angleOf(h: Extract<HazardShapeData, { shape: 'line' }>): number {
  return Math.atan2(h.y2 - h.y1, h.x2 - h.x1);
}

function lengthOf(h: Extract<HazardShapeData, { shape: 'line' }>): number {
  return Math.hypot(h.x2 - h.x1, h.y2 - h.y1);
}

/** Before a warning is drawn: the critical sword-ring turns its gaps by gapStep every cast. */
export function prepareOwnWarning(move: BossMove, hazards: HazardShapeData[], castIndex: number): void {
  if (move.action !== 'expandingRing') return;
  const step = num(move, 'gapStep');
  if (step === 0) return;
  for (const h of hazards) if (h.shape === 'swordRing') h.gapOffset += step * castIndex;
}

function collapsePull(warning: ActiveWarning, move: BossMove): ActiveWarning['pull'] | undefined {
  const circle = warning.hazards.find(h => h.shape === 'circle');
  if (!circle || circle.shape !== 'circle') return undefined;
  return { cx: circle.cx, cy: circle.cy, radius: circle.radius, strength: num(move, 'pull') };
}

/** Warn phase: collapse announces its inward pull for the whole warning window. */
export function attachWarningEffects(run: Run, warning: ActiveWarning): void {
  if (warning.move.action !== 'collapse') return;
  const pull = collapsePull(warning, warning.move);
  if (!pull) return;
  warning.pull = pull;
  run.events.push(EVT_PULL, pull.cx, pull.cy, Math.round(pull.strength));
}

/** Settles one warned own move. All nine action names end here. */
export function settleOwnAction(run: Run, warning: ActiveWarning, caster: EnemyInstance, def: BossDef): void {
  const move = warning.move, action = move.action;
  if (action === undefined || action === 'shapes') return;
  const damage = (move.damage ?? def.hazardDamage) * moveDamageScale(run);
  const baseSettle = {
    castId: warning.castId,
    casterId: warning.casterId,
    moveId: move.id,
    // Every live action keeps firing from where its warning was announced, not from wherever
    // the chasing BOSS has walked to since (M2 review B5).
    origin: { x: warning.originX ?? caster.x, y: warning.originY ?? caster.y },
    target: { x: warning.targetX ?? run.player.x, y: warning.targetY ?? run.player.y },
    hazards: warning.hazards,
    damage,
    heroRadius: run.combat?.heroRadius ?? 0,
  };
  switch (action) {
    case 'expandingRing': {
      const ring = warning.hazards.find(h => h.shape === 'swordRing');
      if (!ring || ring.shape !== 'swordRing') return;
      // `shrink` closes the ring from the outside in; `count` rings follow `delay` apart, each gap turned by `twin`.
      const shrink = num(move, 'shrink') > 0, count = Math.max(1, Math.round(num(move, 'count')));
      for (let i = 0; i < count; i++) {
        (run.boss.actives ??= []).push({
          ...baseSettle,
          kind: 'expandingRing',
          cx: ring.cx, cy: ring.cy,
          inner: shrink ? ring.outerRadius : ring.innerRadius, outer: shrink ? ring.innerRadius : ring.outerRadius,
          band: num(move, 'band'), expand: num(move, 'expand'),
          gaps: ring.gaps, gapWidth: ring.gapWidth, gapOffset: ring.gapOffset + i * num(move, 'twin'),
          elapsed: -i * num(move, 'delay'), hit: false,
        });
      }
      return;
    }
    case 'beam': {
      const line = linesOf(warning.hazards)[0];
      if (!line) return;
      (run.boss.actives ??= []).push({
        ...baseSettle,
        kind: 'beam',
        start: angleOf(line), speed: num(move, 'speed'), duration: num(move, 'duration'),
        length: lengthOf(line), halfWidth: line.halfWidth, elapsed: 0, hit: false,
      });
      return;
    }
    case 'turrets': {
      // Destructible shooters; each lives until killed or `duration` runs out.
      for (const h of warning.hazards) {
        if (h.shape !== 'circle') continue;
        enqueueSpawn(run, {
          kind: 'summon', owner: 'boss', cardId: TURRET_FIGURE, source: 0,
          x: h.cx, y: h.cy, facing: Math.atan2(run.player.y - h.cy, run.player.x - h.cx),
          hp: num(move, 'hp'), radius: h.radius, maxTime: num(move, 'duration'),
          damage, speed: 0, armor: 0, row: {}, archetype: 'turret',
          fireRate: num(move, 'fireGap'), range: num(move, 'range'),
          castId: warning.castId, casterId: warning.casterId, ownMove: true,
        });
      }
      return;
    }
    case 'sequence': {
      const legInterval = move.params?.legInterval ?? 0;
      if (legInterval > 0) {
        (run.boss.actives ??= []).push({
          ...baseSettle,
          kind: 'sequence',
          mode: 'legs',
          legs: warning.hazards.slice(),
          groups: warning.groups ?? [warning.hazards.slice()],
          legInterval,
          rewarn: 0,
          stage: 0,
          nextAt: 0,
          elapsed: 0,
        });
        return;
      }
      const rewarn = move.params?.rewarn ?? 0;
      const currentOnly = (move.params?.currentOnly ?? 0) > 0;
      const groups = warning.groups ?? [warning.hazards.slice()];
      // The first cross lands with the warning; the second warns again for `rewarn` seconds.
      if (groups[0]!.some(h => hazardContainsCircle(h, run.player.x, run.player.y, baseSettle.heroRadius))) {
        hitHero(run, damage, move.id);
      }
      (run.boss.actives ??= []).push({
        ...baseSettle,
        kind: 'sequence',
        mode: 'rewarn',
        currentOnly,
        legs: [],
        groups,
        legInterval: 0,
        rewarn,
        stage: 1,
        nextAt: rewarn,
        elapsed: 0,
      });
      return;
    }
    case 'charge': {
      const path = linesOf(warning.hazards)[0];
      if (!path) return;
      startDash(run, {
        castId: warning.castId,
        casterId: warning.casterId,
        body: caster,
        dirX: path.x2 - path.x1,
        dirY: path.y2 - path.y1,
        distance: num(move, 'distance') || lengthOf(path),
        speed: num(move, 'speed'),
        halfWidth: Math.max(num(move, 'halfWidth'), caster.radius),
        damage,
        segments: warning.dashLeft ?? Math.max(1, Math.round(num(move, 'segments'))),
        warning: move.warning,
        move,
        pause: num(move, 'stop'),
        returnSpeed: num(move, 'returnSpeed'),
      });
      return;
    }
    case 'volley': {
      const speed = num(move, 'speed'), flight = num(move, 'flight');
      for (const line of linesOf(warning.hazards)) {
        const len = lengthOf(line) || 1;
        enqueueEnemyShot(run, {
          x: line.x1, y: line.y1,
          dx: (line.x2 - line.x1) / len, dy: (line.y2 - line.y1) / len,
          speed, range: speed * flight, radius: num(move, 'radius'),
          damage, castId: warning.castId, casterId: warning.casterId,
        });
      }
      return;
    }
    case 'zones': {
      const duration = num(move, 'duration'), tickInterval = num(move, 'tickInterval');
      for (const h of warning.hazards) {
        if (h.shape !== 'circle') continue;
        enqueueSpawn(run, {
          kind: 'zone', owner: 'boss', cardId: move.id, source: 0,
          x: h.cx, y: h.cy, radius: h.radius,
          damage, tickInterval, duration,
          castId: warning.castId, casterId: warning.casterId,
        });
      }
      return;
    }
    case 'helix': {
      const rays = linesOf(warning.hazards);
      const baseA = rays[0] ? angleOf(rays[0]) : 0;
      const baseB = rays[1] ? angleOf(rays[1]) : baseA + Math.PI / 2;
      (run.boss.actives ??= []).push({
        ...baseSettle,
        kind: 'helix',
        baseA, baseB,
        arms: Math.max(1, Math.round(num(move, 'arms'))),
        angleStep: num(move, 'angleStep'),
        interval: num(move, 'interval'),
        duration: num(move, 'duration'),
        speed: num(move, 'speed'),
        range: rays[0] ? lengthOf(rays[0]) : 0,
        radius: num(move, 'radius'),
        elapsed: 0,
        nextAt: 0,
        volleys: 0,
      });
      return;
    }
    case 'collapse': {
      const circle = warning.hazards.find(h => h.shape === 'circle');
      if (!circle || circle.shape !== 'circle') return;
      const d = Math.hypot(run.player.x - circle.cx, run.player.y - circle.cy);
      if (d <= num(move, 'burstRadius') + baseSettle.heroRadius) hitHero(run, damage, move.id);
      return;
    }
    case 'rearrange': {
      const centers = warning.hazards
        .filter((h): h is Extract<HazardShapeData, { shape: 'circle' }> => h.shape === 'circle')
        .map(h => ({ x: h.cx, y: h.cy }));
      const arc = num(move, 'rotate');
      const rotated = centers.map(p => {
        const dx = p.x - baseSettle.origin.x, dy = p.y - baseSettle.origin.y;
        const cs = Math.cos(arc), sn = Math.sin(arc);
        return { x: baseSettle.origin.x + dx * cs - dy * sn, y: baseSettle.origin.y + dx * sn + dy * cs };
      });
      const count = Math.max(1, Math.round(num(move, 'volleyCount')));
      const gap = num(move, 'volleyGap');
      const start = Math.atan2(baseSettle.target.y - baseSettle.origin.y, baseSettle.target.x - baseSettle.origin.x);
      const step = count > 1 ? (TAU - gap) / (count - 1) : 0;
      (run.boss.actives ??= []).push({
        ...baseSettle,
        kind: 'rearrange',
        stage: 'link',
        stageLeft: num(move, 'link'),
        link: num(move, 'link'),
        rotateArc: arc,
        centers,
        rotated,
        volleyWarning: num(move, 'volleyWarning'),
        volleyAngles: Array.from({ length: count }, (_, i) => start + i * step),
        volleySpeed: num(move, 'volleySpeed'),
        volleyRange: num(move, 'volleyRange'),
        volleyRadius: num(move, 'volleyRadius'),
      });
    }
  }
}

/** Produce phase: the helix emits its counter-rotating arm volleys through the request queue. */
export function stepOwnActionsProduce(run: Run, dt: number): void {
  const list = run.boss.actives;
  if (!list || list.length === 0) return;
  for (const a of list) {
    if (a.kind !== 'helix') continue;
    a.elapsed += dt;
    while (a.nextAt < a.duration - EPS && a.elapsed + EPS >= a.nextAt) {
      for (let group = 0; group < 2; group++) {
        const base = group === 0 ? a.baseA + a.volleys * a.angleStep : a.baseB - a.volleys * a.angleStep;
        for (let arm = 0; arm < a.arms; arm++) {
          const angle = base + (arm * TAU) / a.arms;
          enqueueEnemyShot(run, {
            x: a.origin.x, y: a.origin.y,
            dx: Math.cos(angle), dy: Math.sin(angle),
            speed: a.speed, range: a.range, radius: a.radius,
            damage: a.damage, castId: a.castId, casterId: a.casterId,
          });
        }
      }
      a.volleys += 1;
      a.nextAt += a.interval;
    }
  }
}

/** Where the beam points right now. */
export function beamAngle(a: BeamAction): number {
  return a.start + a.speed * Math.min(a.elapsed, a.duration);
}

function stepBeam(run: Run, a: BeamAction, dt: number): boolean {
  a.elapsed += dt;
  const angle = beamAngle(a);
  const reach = segmentDistance(run.player.x, run.player.y, a.origin.x, a.origin.y,
    a.origin.x + Math.cos(angle) * a.length, a.origin.y + Math.sin(angle) * a.length);
  if (!a.hit && reach <= a.halfWidth + a.heroRadius) {
    a.hit = true;
    hitHero(run, a.damage, a.moveId);
  }
  return a.elapsed < a.duration - EPS;
}

function stepExpandingRing(run: Run, a: ExpandingRingAction, dt: number): boolean {
  a.elapsed += dt;
  // A delayed second ring waits before it starts to move.
  if (a.elapsed < 0) return true;
  const p = Math.min(1, a.elapsed / Math.max(EPS, a.expand));
  const mid = a.inner + (a.outer - a.inner) * p;
  const back = mid - a.band / 2, front = mid + a.band / 2;
  const dx = run.player.x - a.cx, dy = run.player.y - a.cy, d = Math.hypot(dx, dy);
  if (!a.hit && d + a.heroRadius >= back && d - a.heroRadius <= front) {
    const theta = Math.atan2(dy, dx);
    const pad = d > a.heroRadius ? Math.asin(Math.min(1, a.heroRadius / d)) : Math.PI;
    let inGap = false;
    for (let i = 0; i < a.gaps; i++) {
      const centre = a.gapOffset + (TAU * i) / a.gaps;
      let delta = theta - centre;
      while (delta > Math.PI) delta -= TAU;
      while (delta < -Math.PI) delta += TAU;
      // The hero's body must fit inside the gap, not just their centre point.
      if (Math.abs(delta) + pad <= a.gapWidth / 2 + EPS) { inGap = true; break; }
    }
    if (!inGap) { a.hit = true; hitHero(run, a.damage, a.moveId); }
  }
  return a.elapsed < a.expand - EPS;
}

function stepSequence(run: Run, a: SequenceAction, dt: number): boolean {
  a.elapsed += dt;
  const count = a.mode === 'legs' ? a.legs.length : a.groups.length;
  while (a.stage < count && a.elapsed + EPS >= a.nextAt) {
    if (a.mode === 'legs') {
      if (hazardContainsCircle(a.legs[a.stage]!, run.player.x, run.player.y, a.heroRadius)) hitHero(run, a.damage, a.moveId);
      a.nextAt += a.legInterval;
    } else {
      if (a.groups[a.stage]!.some(h => hazardContainsCircle(h, run.player.x, run.player.y, a.heroRadius))) hitHero(run, a.damage, a.moveId);
      a.nextAt += a.rewarn;
    }
    a.stage += 1;
  }
  return a.stage < count;
}

function stepRearrange(run: Run, a: RearrangeAction, dt: number): boolean {
  a.stageLeft -= dt;
  if (a.stage === 'link') {
    if (a.stageLeft > EPS) return true;
    a.stage = 'volley';
    a.stageLeft += a.volleyWarning;
    return true;
  }
  if (a.stageLeft > EPS) return true;
  for (const angle of a.volleyAngles) {
    enqueueEnemyShot(run, {
      x: a.origin.x, y: a.origin.y,
      dx: Math.cos(angle), dy: Math.sin(angle),
      speed: a.volleySpeed, range: a.volleyRange, radius: a.volleyRadius,
      damage: a.damage, castId: a.castId, casterId: a.casterId,
    });
  }
  return false;
}

/** Consume phase: sweeps, sequential judgements and the entry's stage machine. */
export function stepOwnActionsConsume(run: Run, dt: number): void {
  const list = run.boss.actives;
  if (!list || list.length === 0) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i]!;
    let alive = true;
    switch (a.kind) {
      case 'expandingRing': alive = stepExpandingRing(run, a, dt); break;
      case 'beam': alive = stepBeam(run, a, dt); break;
      case 'sequence': alive = stepSequence(run, a, dt); break;
      case 'helix':
        // `elapsed` already advanced once in Produce; advancing it here again would run the
        // whole 1.2s helix at double speed (M2 review B1).
        alive = a.elapsed < a.duration - EPS;
        break;
      case 'rearrange': alive = stepRearrange(run, a, dt); break;
    }
    if (!alive) {
      list[i] = list[list.length - 1]!;
      list.pop();
    }
  }
}

/** True while an own action still owns the track (KTD3). */
export function ownActionActive(run: Run, castId: string): boolean {
  return (run.boss.actives ?? []).some(a => a.castId === castId);
}

/** Cleanup: drops every live action owned by `casterId`, or all of them. */
export function clearOwnActions(run: Run, casterId?: number): void {
  const list = run.boss.actives;
  if (!list) return;
  if (casterId === undefined) { list.length = 0; return; }
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]!.casterId !== casterId) continue;
    list[i] = list[list.length - 1]!;
    list.pop();
  }
}
