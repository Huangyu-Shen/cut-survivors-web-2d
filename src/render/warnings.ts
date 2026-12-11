// Turns the rules' announced BOSS attacks into the shapes the table draws, so what is
// shown is the same area the rules then test (plan KTD4).
import { type Hazard } from '../core';
import { ENEMY } from '../content';
import type { ActiveWarning, HazardShapeData, OwnAction, Run } from '../game';
import type { PullFlow, Warning } from './fx';

const TAU = Math.PI * 2;
/** The verdict's three old→new pairs each keep a colour — enemy warning family (U10). */
const LINK_COLORS = [ENEMY.warning, ENEMY.zone, ENEMY.aura] as const;

function shapeOf(h: HazardShapeData): Hazard {
  switch (h.shape) {
    case 'circle': return { kind: 'circle', x: h.cx, y: h.cy, r: h.radius };
    case 'cone': return { kind: 'cone', x: h.cx, y: h.cy, angle: h.angle, spread: h.halfAngle * 2, r: h.radius };
    case 'line': {
      const dx = h.x2 - h.x1, dy = h.y2 - h.y1;
      return { kind: 'line', x: h.x1, y: h.y1, angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy), width: h.halfWidth * 2 };
    }
    case 'ring': return { kind: 'ring', x: h.cx, y: h.cy, r: (h.innerRadius + h.outerRadius) / 2, width: h.outerRadius - h.innerRadius, gaps: [] };
    case 'swordRing': return {
      kind: 'ring', x: h.cx, y: h.cy, r: (h.innerRadius + h.outerRadius) / 2, width: h.outerRadius - h.innerRadius,
      gaps: Array.from({ length: h.gaps }, (_, i): readonly [number, number] => [h.gapOffset + (TAU * i) / h.gaps, h.gapWidth]),
    };
  }
}

/** Every shape of every announced attack, with how far toward striking it is. */
export function warningShapes(warnings: readonly ActiveWarning[]): Warning[] {
  return warnings.flatMap(w => {
    const dash = w.move.cast?.action.kind === 'dash' || w.move.action === 'charge';
    const shapes: Warning[] = w.hazards.map(h => ({ shape: shapeOf(h), progress: Math.min(1, w.t / w.move.warning), dash }));
    // A beam also outlines everything it will sweep, so the turn direction reads before it fires.
    const beam = w.move.action === 'beam' ? w.hazards[0] : undefined;
    if (beam?.shape === 'line') {
      const turn = (w.move.params?.speed ?? 0) * (w.move.params?.duration ?? 0);
      shapes.push({
        shape: {
          kind: 'cone', x: beam.x1, y: beam.y1, angle: Math.atan2(beam.y2 - beam.y1, beam.x2 - beam.x1) + turn / 2,
          spread: Math.min(TAU, Math.abs(turn)), r: Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1),
        },
        progress: 0,
      });
    }
    return shapes;
  });
}

/**
 * The wind-ups of ordinary enemies, drawn as the area their attack will cover: a charger's
 * locked line, a bomber's blast circle, the path of a ranged enemy's coming shot.
 */
export function enemyWarnings(run: Run): Warning[] {
  const out: Warning[] = [];
  const defs = new Map(run.enemyDefs.map(d => [d.id, d]));
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0 || !e.phase || e.phase === 'idle') continue;
    const def = defs.get(e.kind);
    if (!def) continue;
    if (def.ai === 'charge' && e.phase === 'windup') {
      out.push({ shape: { kind: 'line', x: e.x, y: e.y, angle: Math.atan2(e.dirY!, e.dirX!), length: def.chargeDistance!, width: def.chargeWidth! }, progress: 1 - e.windup / def.chargeWindup!, dash: true });
    } else if (def.ai === 'bomb' && e.phase === 'fuse') {
      out.push({ shape: { kind: 'circle', x: e.x, y: e.y, r: def.blastRadius! }, progress: 1 - e.windup / def.fuse! });
    } else if (def.ai === 'ranged' && e.phase === 'windup') {
      const angle = Math.atan2(run.player.y - e.y, run.player.x - e.x);
      out.push({ shape: { kind: 'line', x: e.x, y: e.y, angle, length: Math.hypot(run.player.x - e.x, run.player.y - e.y), width: def.shotRadius! * 2 }, progress: 1 - e.windup / def.windup! });
    }
  }
  // Elite cut previews run through the same executor, so they draw the same shapes.
  for (const w of run.enemies.eliteWarnings) {
    const dash = w.move.cast?.action.kind === 'dash';
    for (const h of w.hazards) out.push({ shape: shapeOf(h), progress: Math.min(1, w.t / w.move.warning), dash });
  }
  return out;
}

/**
 * The BOSS's inward pulls that are announced right now: where the pull reaches and how far
 * its warning has run. The pull itself is the rules'; this is only what the player reads.
 */
export function pullFlows(warnings: readonly ActiveWarning[]): PullFlow[] {
  return warnings.flatMap(w => (w.pull ? [{ cx: w.pull.cx, cy: w.pull.cy, radius: w.pull.radius, strength: w.pull.strength, progress: Math.min(1, w.t / w.move.warning) }] : []));
}

/**
 * Live own-action geometry that outlives its warning: the sweeping sword ring, the legs still
 * due, the twice-warned second cross, and the entry's link lines and final barrage spokes.
 */
export function actionWarnings(actives: readonly OwnAction[]): Warning[] {
  const out: Warning[] = [];
  for (const a of actives) {
    switch (a.kind) {
      case 'expandingRing': {
        const p = Math.max(0, Math.min(1, a.elapsed / Math.max(a.expand, 1e-9)));
        const mid = a.inner + (a.outer - a.inner) * p;
        out.push({
          shape: {
            kind: 'ring', x: a.cx, y: a.cy, r: mid, width: a.band,
            gaps: Array.from({ length: a.gaps }, (_, i): readonly [number, number] => [a.gapOffset + (TAU * i) / a.gaps, a.gapWidth]),
          },
          progress: p,
        });
        break;
      }
      case 'sequence': {
        const due = a.mode === 'legs' ? a.legs.slice(a.stage) : (a.groups[a.stage] ?? []);
        // Each later group fills its own bar from zero.
        const progress = a.mode === 'legs' ? 1 : Math.max(0, Math.min(1, 1 - (a.nextAt - a.elapsed) / Math.max(a.rewarn, 1e-9)));
        for (const h of due) out.push({ shape: shapeOf(h), progress });
        break;
      }
      case 'rearrange': {
        if (a.stage === 'link') {
          for (let i = 0; i < a.centers.length; i++) {
            const from = a.centers[i]!, to = a.rotated[i]!;
            out.push({
              shape: { kind: 'line', x: from.x, y: from.y, angle: Math.atan2(to.y - from.y, to.x - from.x), length: Math.hypot(to.x - from.x, to.y - from.y), width: 4 },
              progress: 1 - a.stageLeft / Math.max(a.link, 1e-9),
              color: LINK_COLORS[i % LINK_COLORS.length]!,
            });
          }
        } else {
          for (const angle of a.volleyAngles) {
            out.push({
              shape: { kind: 'line', x: a.origin.x, y: a.origin.y, angle, length: a.volleyRange, width: a.volleyRadius * 2 },
              progress: 1 - a.stageLeft / Math.max(a.volleyWarning, 1e-9),
            });
          }
        }
        break;
      }
      case 'beam': {
        const angle = a.start + a.speed * Math.min(a.elapsed, a.duration);
        out.push({ shape: { kind: 'line', x: a.origin.x, y: a.origin.y, angle, length: a.length, width: a.halfWidth * 2 }, progress: 1 });
        break;
      }
      case 'helix':
        break;
    }
  }
  return out;
}
