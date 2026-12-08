// Summon unit runtime (plan U10/U11, KTD7). Six data-driven archetypes share one engine:
// movement and phase timers run in Phase 2, every damage output becomes a Shot in Phase 3,
// incoming hits settle in Phase 4 through damageSummon. No if-check ever looks at a card id,
// and every gameplay number comes from the row snapshot or SummonTuning. Serves R7, R9, R14.
import type { SummonTuning } from '../../content';
import { shotDamage, type Bonuses } from '../cards/bonuses';
import type { Shot } from '../cards/behaviour';
import { nearestEnemy } from '../enemies/runtime';
import type { EnemyInstance } from '../enemies/runtime';
import type { SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';
import { classify } from './archetypes';
import { damageSummon } from './damage';

/** Damage a summon's shot deals after the summon template's passive scaling (no crit, no resonance). */
export function summonDamage(run: Run, base: number, bonus: Bonuses = run.bonuses): number {
  return shotDamage(base, 'summon', bonus, 0, false, run.bulletTuning?.critBase ?? 1);
}

/** Pushes an area shot (speed 0) that damages everything inside `range` of the summon.
 *  With `targets`, the shot settles exactly those enemies instead of querying the radius. */
function areaShot(run: Run, summon: SummonInstance, range: number, damage: number, slow?: number, slowFor?: number, targets?: readonly EnemyInstance[]): void {
  const shot: Shot = {
    x: summon.x, y: summon.y,
    dx: 0, dy: 0,
    speed: 0,
    range,
    damage: summonDamage(run, damage),
    pierce: 0,
    homing: false,
    source: summon.source,
    slow, slowFor,
  };
  if (targets) shot.targets = targets;
  run.pendingShots.push(shot);
}

/** Pushes one flying shot in direction (dx, dy). */
function flyingShot(run: Run, summon: SummonInstance, dx: number, dy: number, speed: number, range: number, damage: number): void {
  run.pendingShots.push({
    x: summon.x, y: summon.y,
    dx, dy,
    speed,
    range,
    damage: summonDamage(run, damage),
    pierce: 1,
    homing: false,
    source: summon.source,
  });
}

/** Walks toward a target, stopping `stopAt` px short, never overshooting. */
function walkToward(summon: SummonInstance, target: EnemyInstance | null, stopAt: number, dt: number): void {
  if (!target) return;
  // Stop one pixel inside the requested line so the unit lands strictly inside the firing
  // thresholds that use `< range` / `<= contact`, never exactly on the boundary (round-2 P1).
  const stop = stopAt > 0 ? Math.max(0, stopAt - 1) : 0;
  const dx = target.x - summon.x, dy = target.y - summon.y;
  const d = Math.hypot(dx, dy);
  if (d <= stop || d <= 0) return;
  const step = Math.min((summon.speed ?? 0) * dt, d - stop);
  summon.x += (dx / d) * step;
  summon.y += (dy / d) * step;
}

/** Points the unit at a target. */
function faceTarget(summon: SummonInstance, target: EnemyInstance | null): void {
  if (!target) return;
  const dx = target.x - summon.x, dy = target.y - summon.y;
  if (dx !== 0 || dy !== 0) summon.facing = Math.atan2(dy, dx);
}

/** Phase 2 per-archetype movement; archetypes without locomotion just turn toward a target. */
function stepSummonMove(run: Run, summon: SummonInstance, tuning: SummonTuning, dt: number): void {
  const row = summon.row!;
  const target = nearestEnemy(run.enemies, summon, tuning.seekRadius);
  switch (classify(row)) {
    case 'shooter':
      // Stop as soon as the target is inside firing range; a row without range closes in.
      walkToward(summon, target, row.range ?? 0, dt);
      faceTarget(summon, target);
      return;
    case 'pulse':
      faceTarget(summon, target);
      return;
    case 'melee': {
      const stop = target ? summon.radius + target.radius + tuning.meleeReach : 0;
      walkToward(summon, target, stop, dt);
      faceTarget(summon, target);
      return;
    }
    case 'charger': {
      if (summon.phase === 'charge') {
        summon.x += (summon.dirX ?? 0) * row.chargeSpeed! * dt;
        summon.y += (summon.dirY ?? 0) * row.chargeSpeed! * dt;
        summon.phaseLeft = (summon.phaseLeft ?? 0) - dt;
        if (summon.phaseLeft <= 0) {
          summon.phase = 'idle';
          summon.cooldownLeft = row.chargeInterval!;
          summon.hitIds = [];
        }
        return;
      }
      summon.cooldownLeft = Math.max(0, summon.cooldownLeft - dt);
      if (target) {
        faceTarget(summon, target);
        const dx = target.x - summon.x, dy = target.y - summon.y, d = Math.hypot(dx, dy);
        if (summon.cooldownLeft <= 0) {
          summon.phase = 'charge';
          summon.phaseLeft = tuning.chargeDuration;
          summon.dirX = d > 0 ? dx / d : Math.cos(summon.facing);
          summon.dirY = d > 0 ? dy / d : Math.sin(summon.facing);
          summon.hitIds = [];
        } else {
          walkToward(summon, target, 0, dt);
        }
      }
      return;
    }
    case 'hopper': {
      const air = row.hopInterval! * tuning.hopAirShare;
      if (summon.phase === 'hop') {
        summon.phaseLeft = (summon.phaseLeft ?? 0) - dt;
        const progress = 1 - Math.max(0, summon.phaseLeft) / air;
        summon.hopZ = Math.sin(Math.PI * progress) * row.hopHeight!;
        walkToward(summon, target, 0, dt);
        if (summon.phaseLeft <= 0) {
          summon.phase = 'idle';
          summon.hopZ = 0;
          // Idle time is the rest of the hop interval, so the hop cycle is exactly hopInterval.
          summon.cooldownLeft = Math.max(0, row.hopInterval! - air);
          summon.landed = true;
        }
        return;
      }
      summon.cooldownLeft = Math.max(0, summon.cooldownLeft - dt);
      faceTarget(summon, target);
      if (target && summon.cooldownLeft <= 0) {
        const dx = target.x - summon.x, dy = target.y - summon.y, d = Math.hypot(dx, dy);
        summon.phase = 'hop';
        summon.phaseLeft = air;
        summon.dirX = d > 0 ? dx / d : Math.cos(summon.facing);
        summon.dirY = d > 0 ? dy / d : Math.sin(summon.facing);
      }
      return;
    }
    case 'bomber':
      walkToward(summon, target, 0, dt);
      faceTarget(summon, target);
      return;
  }
}

/** Phase 3 per-archetype output; every branch only pushes shots, damage lands in Phase 4. */
function stepSummonProduce(run: Run, summon: SummonInstance, tuning: SummonTuning, dt: number): void {
  const row = summon.row!;
  switch (classify(row)) {
    case 'shooter': {
      summon.cooldownLeft = Math.max(0, summon.cooldownLeft - dt);
      const range = row.range ?? tuning.seekRadius;
      const target = nearestEnemy(run.enemies, summon, range);
      if (!target || summon.cooldownLeft > 0) return;
      summon.cooldownLeft = row.fireRate!;
      faceTarget(summon, target);
      const base = Math.atan2(target.y - summon.y, target.x - summon.x);
      const speed = row.bulletSpeed ?? tuning.defaultShotSpeed;
      const heads = row.headCount;
      if (heads !== undefined) {
        // Multi-headed row: one shot per head, evenly around the circle starting at the target.
        for (let i = 0; i < heads; i++) {
          const angle = base + (Math.PI * 2 * i) / heads;
          flyingShot(run, summon, Math.cos(angle), Math.sin(angle), speed, range, summon.damage);
        }
        return;
      }
      const count = row.bulletCount ?? 1;
      const spread = run.bulletTuning?.spread ?? 0;
      for (let i = 0; i < count; i++) {
        const angle = base + (i - (count - 1) / 2) * spread;
        flyingShot(run, summon, Math.cos(angle), Math.sin(angle), speed, range, summon.damage);
      }
      return;
    }
    case 'pulse': {
      summon.cooldownLeft = Math.max(0, summon.cooldownLeft - dt);
      const range = row.range!;
      const target = nearestEnemy(run.enemies, summon, range);
      if (!target || summon.cooldownLeft > 0) return;
      summon.cooldownLeft = row.fireRate!;
      faceTarget(summon, target);
      areaShot(run, summon, range, summon.damage, row.slowPercent, row.slowDuration);
      return;
    }
    case 'melee': {
      summon.cooldownLeft = Math.max(0, summon.cooldownLeft - dt);
      const target = nearestEnemy(run.enemies, summon, tuning.seekRadius);
      if (!target) return;
      const contact = summon.radius + target.radius + tuning.meleeReach;
      if (Math.hypot(target.x - summon.x, target.y - summon.y) > contact) return;
      if (summon.cooldownLeft > 0) return;
      summon.cooldownLeft = row.attackInterval!;
      faceTarget(summon, target);
      // The reach is measured against the target's own radius, so a BOSS is struck at the
      // distance the duck actually stopped at; a directed hit never misses through the grid.
      areaShot(run, summon, contact, summon.damage, undefined, undefined, [target]);
      return;
    }
    case 'charger': {
      if (summon.phase !== 'charge') return;
      // One targeted hit per enemy per rush: neighbours are never dragged into the blast,
      // so a crowded charge deals exactly one hit to each enemy the bull actually crossed.
      const hits = summon.hitIds ?? (summon.hitIds = []);
      for (const enemy of run.enemies.enemies) {
        if (enemy.hp <= 0 || hits.includes(enemy)) continue;
        if (Math.hypot(enemy.x - summon.x, enemy.y - summon.y) > summon.radius + enemy.radius) continue;
        hits.push(enemy);
        const contact = summon.radius + enemy.radius + tuning.meleeReach;
        areaShot(run, summon, contact, summon.damage, undefined, undefined, [enemy]);
      }
      return;
    }
    case 'hopper':
      if (!summon.landed) return;
      summon.landed = false;
      areaShot(run, summon, tuning.hopLandRadius, summon.damage);
      return;
    case 'bomber': {
      // Death by enemy damage never explodes: Produce only sees units that are still alive.
      if (summon.timeLeft > 0) {
        let touching = false;
        for (const enemy of run.enemies.enemies) {
          if (enemy.hp <= 0) continue;
          if (Math.hypot(enemy.x - summon.x, enemy.y - summon.y) <= summon.radius + enemy.radius) { touching = true; break; }
        }
        if (!touching) return;
      }
      areaShot(run, summon, row.explosionRadius!, summon.damage);
      summon.hp = 0;
      return;
    }
  }
}

/** Phase 2: lifetime, invulnerability and per-archetype movement for every summon. */
export function stepSummonsMove(run: Run, dt: number): void {
  const tuning = run.summonTuning;
  if (!tuning || run.summons.length === 0) return;
  for (const summon of run.summons) {
    // Hostile attachments run their own lifetime/AI and never use the friendly engine.
    if (summon.fromCut) continue;
    summon.timeLeft -= dt;
    summon.invulnLeft = Math.max(0, (summon.invulnLeft ?? 0) - dt);
    if (!summon.row) continue;
    stepSummonMove(run, summon, tuning, dt);
  }
}

/** Phase 3: every summon's damage output this step, pushed as Shots for Phase 4. */
export function stepSummonsProduce(run: Run, dt: number): void {
  const tuning = run.summonTuning;
  if (!tuning || run.summons.length === 0) return;
  for (const summon of run.summons) {
    // Enemy/BOSS-cut summons exist to be fought, never to attack other enemies.
    if (summon.hp <= 0 || !summon.row || summon.fromCut) continue;
    stepSummonProduce(run, summon, tuning, dt);
  }
}

/** Phase 4: settles the highest queued enemy hit on each summon, once per step. */
export function stepSummonsConsume(run: Run): void {
  const hits = run.summonHits;
  if (!hits || hits.length === 0) return;
  for (const hit of hits) {
    if (hit.summon.hp <= 0) continue;
    damageSummon(run, hit.summon, hit.raw);
  }
  hits.length = 0;
}
