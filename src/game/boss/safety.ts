// Fairness guard for cut-card attacks: area budget and a reachable safe spot (KTD6/R15).
// Everything is conservative — overlapping shapes are summed, never discounted.
import type { CutCaps } from '../../content';
import { segmentDistance, type HazardShapeData } from '../combat/hazard';
import type { Run } from '../world/run';
import { heroMoveSpeed, heroPull } from '../combat/debuffs';

/** Area a hazard warns, in px². */
export function hazardArea(h: HazardShapeData): number {
  switch (h.shape) {
    case 'circle': return Math.PI * h.radius * h.radius;
    case 'ring': return Math.PI * (h.outerRadius * h.outerRadius - h.innerRadius * h.innerRadius);
    case 'line': return Math.hypot(h.x2 - h.x1, h.y2 - h.y1) * h.halfWidth * 2;
    case 'cone': return h.halfAngle * h.radius * h.radius;
    case 'swordRing': return Math.PI * (h.outerRadius * h.outerRadius - h.innerRadius * h.innerRadius);
  }
}

export function hazardsArea(list: readonly HazardShapeData[]): number {
  return list.reduce((sum, h) => sum + hazardArea(h), 0);
}

/** Whether a body of radius r at (x, y) touches the lethal part of a hazard. */
export function hazardContainsCircle(h: HazardShapeData, x: number, y: number, r: number): boolean {
  switch (h.shape) {
    case 'circle': return Math.hypot(x - h.cx, y - h.cy) <= h.radius + r;
    case 'ring': {
      const d = Math.hypot(x - h.cx, y - h.cy);
      return d >= Math.max(0, h.innerRadius - r) && d <= h.outerRadius + r;
    }
    case 'line': return segmentDistance(x, y, h.x1, h.y1, h.x2, h.y2) <= h.halfWidth + r;
    case 'cone': {
      const dx = x - h.cx, dy = y - h.cy, d = Math.hypot(dx, dy);
      if (d > h.radius + r) return false;
      const theta = Math.atan2(dy, dx);
      let delta = theta - h.angle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      // Widen by the body's angular half-size so a body grazing an edge is still unsafe.
      const pad = d > r ? Math.asin(r / d) : Math.PI;
      return Math.abs(delta) <= h.halfAngle + pad;
    }
    case 'swordRing': {
      // Conservative: the gaps are ignored, so a ring never claims a false safe spot.
      const d = Math.hypot(x - h.cx, y - h.cy);
      return d >= Math.max(0, h.innerRadius - r) && d <= h.outerRadius + r;
    }
  }
}

/** True when a body of radius r fits entirely inside one of the ring's gaps. */
function inRingGap(h: Extract<HazardShapeData, { shape: 'swordRing' }>, x: number, y: number, r: number): boolean {
  const dx = x - h.cx, dy = y - h.cy, d = Math.hypot(dx, dy);
  if (d <= r) return false;
  const theta = Math.atan2(dy, dx), pad = Math.asin(r / d);
  for (let i = 0; i < h.gaps; i++) {
    const centre = h.gapOffset + (Math.PI * 2 * i) / h.gaps;
    const delta = Math.atan2(Math.sin(theta - centre), Math.cos(theta - centre));
    if (Math.abs(delta) + pad <= h.gapWidth / 2) return true;
  }
  return false;
}

function isClear(list: readonly HazardShapeData[], x: number, y: number, r: number): boolean {
  // A ring's gap is safe ground: its warning draws the opening (KTD11).
  return list.every(h => (h.shape === 'swordRing' && inRingGap(h, x, y, r)) || !hazardContainsCircle(h, x, y, r));
}

/** Hunter charge corridors deny space before they hit (KTD10). The warden's ward circle
 *  deals no damage, so it may never veto a cut's reachable safe spot (M3 review B3). */
function eliteSpace(run: Run): HazardShapeData[] {
  const out: HazardShapeData[] = [];
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0 || !e.elite) continue;
    const def = run.enemyDefs.find(d => d.eliteKind === e.elite);
    if (!def) continue;
    if (e.elite === 'hunter' && (e.phase === 'windup' || e.phase === 'dash') && e.dirX !== undefined && e.dirY !== undefined) {
      const distance = def.chargeDistance ?? 0;
      const halfWidth = (def.chargeWidth ?? 0) / 2;
      if (distance > 0 && halfWidth > 0) {
        out.push({
          shape: 'line', x1: e.x, y1: e.y,
          x2: e.x + e.dirX * distance, y2: e.y + e.dirY * distance,
          halfWidth,
        });
      }
    }
  }
  return out;
}

/** Live own actions still claim their landing geometry (M2 transfer: ring/prism/verdict). */
function activeSpace(run: Run): HazardShapeData[] {
  const out: HazardShapeData[] = [];
  for (const a of run.boss.actives ?? []) {
    switch (a.kind) {
      case 'expandingRing':
        if (a.inner > a.outer) {
          // A closing ring only claims what is inside its current radius, and never its gap.
          const p = Math.max(0, Math.min(1, a.elapsed / Math.max(a.expand, 1e-9)));
          out.push({
            shape: 'swordRing', cx: a.cx, cy: a.cy, innerRadius: 0, outerRadius: a.inner + (a.outer - a.inner) * p + a.band,
            gaps: a.gaps, gapWidth: a.gapWidth, gapOffset: a.gapOffset,
          });
          break;
        }
        out.push({ shape: 'ring', cx: a.cx, cy: a.cy, innerRadius: Math.max(0, Math.min(a.inner, a.outer) - a.band), outerRadius: Math.max(a.inner, a.outer) + a.band });
        break;
      case 'sequence':
        if (a.mode === 'legs') out.push(...a.legs.slice(a.stage));
        else for (let i = a.stage; i < (a.currentOnly ? a.stage + 1 : a.groups.length); i++) out.push(...(a.groups[i] ?? []));
        break;
      case 'rearrange':
        // The three pairs link first, then fire along these spokes; reserve them the whole time.
        for (const angle of a.volleyAngles) {
          out.push({
            shape: 'line', x1: a.origin.x, y1: a.origin.y,
            x2: a.origin.x + Math.cos(angle) * a.volleyRange,
            y2: a.origin.y + Math.sin(angle) * a.volleyRange,
            halfWidth: a.volleyRadius,
          });
        }
        break;
      case 'beam': {
        // The arc it has still to sweep.
        const from = a.start + a.speed * a.elapsed, to = a.start + a.speed * a.duration;
        out.push({ shape: 'cone', cx: a.origin.x, cy: a.origin.y, angle: (from + to) / 2, halfAngle: Math.min(Math.PI, Math.abs(to - from) / 2), radius: a.length });
        break;
      }
      case 'helix':
        // Bullets are their own bodies; a static corridor would over-block the whole sweep.
        break;
    }
  }
  return out;
}

/** Unresolved warnings plus live harmful enemy zones: the only geometry the cut area
 *  budget counts (KTD6: "未结算预警 + 敌方区"). A resolved own action may own space for
 *  the safe-spot check, but its area must never starve the cut track forever. */
function warnedSpace(run: Run): HazardShapeData[] {
  const out: HazardShapeData[] = [];
  for (const w of run.boss.warnings) {
    if (w.lethal === false) continue;
    out.push(...w.hazards);
    // A sequence's later group is not drawn yet but will land, so it already rules out
    // any safe spot a cut might otherwise claim (M2 review B6).
    // Rotating batches (`currentOnly`) free the ground they have not reached, so they count one at a time.
    if (w.pending && !w.move.params?.currentOnly) out.push(...w.pending);
  }
  for (const w of run.enemies.eliteWarnings) if (w.lethal !== false) out.push(...w.hazards);
  for (const z of run.zones) if (z.fromEnemy && z.damage > 0) out.push({ shape: 'circle', cx: z.x, cy: z.y, radius: z.radius });
  return out;
}

/** All warned and persistent hostile harmful geometry currently on the field.
 *  Only geometry that actually damages the hero occupies the field; pure debuff/trigger/
 *  summon warnings never block a later cut (KTD6). */
export function existingHazards(run: Run): HazardShapeData[] {
  const out = warnedSpace(run);
  for (const d of run.boss.dashes ?? []) {
    out.push({ shape: 'line', x1: d.startX, y1: d.startY, x2: d.startX + d.dirX * d.distance, y2: d.startY + d.dirY * d.distance, halfWidth: Math.max(d.halfWidth, d.body.radius) });
  }
  out.push(...eliteSpace(run));
  out.push(...activeSpace(run));
  return out;
}

/**
 * Samples the hero's current spot and `samples` directions reachable during the warning.
 * At least one sample (accounting for the hero's radius) must be outside every hazard.
 * A live pull slows the escape, so the reachable ring shrinks by its strength (KTD6).
 */
export function hasSafeSpot(run: Run, existing: readonly HazardShapeData[], planned: readonly HazardShapeData[], warningSeconds: number, samples: number): boolean {
  const all = existing.concat(planned);
  const radius = run.combat?.heroRadius ?? 0;
  const px = run.player.x, py = run.player.y;
  const clear = (x: number, y: number): boolean => isClear(all, x, y, radius);
  if (clear(px, py)) return true;
  const pull = heroPull(run);
  const escapeSpeed = Math.max(0, heroMoveSpeed(run) - (pull ? pull.amount : 0));
  const reach = escapeSpeed * Math.max(0, warningSeconds);
  if (reach <= 0) return false;
  const n = Math.max(1, Math.floor(samples));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (clear(px + Math.cos(a) * reach, py + Math.sin(a) * reach)) return true;
  }
  return false;
}

/** True when a cut's warning itself is lethal, so it must always leave a reachable safe spot. */
export function isLethalCut(action: { kind: string; damage?: number; chip?: boolean }): boolean {
  if (action.kind === 'projectile' || action.kind === 'dash' || action.kind === 'burst' || action.kind === 'zone') return true;
  // A damaging debuff circle hurts on landing too (s_boar-style), so it is lethal; pure
  // debuff/trigger/summon warnings only reshape play and never block (KTD6).
  return action.kind === 'debuff' && !action.chip && (action.damage ?? 0) > 0;
}

/** True when a cut cast fits the area budget and — for lethal casts — leaves a reachable safe spot. */
export function canPlaceCut(run: Run, planned: readonly HazardShapeData[], warningSeconds: number, caps: CutCaps, lethal = true): boolean {
  if (planned.length === 0) return true;
  if (hazardsArea(warnedSpace(run)) + hazardsArea(planned) > caps.hazardArea) return false;
  if (!lethal) return true;
  return hasSafeSpot(run, existingHazards(run), planned, warningSeconds, caps.safeSamples);
}

/**
 * Lets a live warning follow the hero only while it still leaves him a way out beside every
 * other threat: `move` reshapes `hazards` in place, and an unfair result is put back.
 */
export function followIfFair(
  run: Run, hazards: HazardShapeData[], lethal: boolean, rest: number, samples: number, move: () => boolean,
): boolean {
  const others = lethal ? existingHazards(run).filter(h => !hazards.includes(h)) : [];
  const before = hazards.map(h => ({ ...h }));
  if (!move()) return false;
  if (!lethal || hasSafeSpot(run, others, hazards, rest, samples)) return true;
  hazards.splice(0, hazards.length, ...before);
  return false;
}
