// Elite state machines (3:00 Hunter & 5:00 Warden), rage mini-elites, and 0.3x inherited cut-card scheduling (U3).
import type { EnemyDef } from '../../content';
import type { BossMove } from '../boss/boss1';
import { cutMoves } from '../boss/cutmoves';
import { levelCorrection } from '../boss/boss1';
import { EVT_BOSS_WARN, EVT_HAZARD_IMPACT } from '../combat/events';
import type { HazardShapeData } from '../combat/hazard';
import { queueHeroHit } from '../combat/hero';
import { eliteCutMoves } from '../cut/cut';
import { rageMultipliers } from '../layers/spawner';
import { effectiveLevel } from '../loot/pickups';
import { currentLayer, layerTime, type Run } from '../world/run';
import { focusOf } from '../summons/focus';
import type { EnemyInstance } from './runtime';

function findEliteDef(defs: readonly EnemyDef[], kind: 'hunter' | 'warden'): EnemyDef | undefined {
  return defs.find(d => d.eliteKind === kind);
}

/** Scales every geometry parameter of a HazardShapeData uniformly by `scale`. */
export function scaleHazard(h: HazardShapeData, scale: number): HazardShapeData {
  switch (h.shape) {
    case 'circle':
      return { shape: 'circle', cx: h.cx, cy: h.cy, radius: h.radius * scale };
    case 'ring':
      return { shape: 'ring', cx: h.cx, cy: h.cy, innerRadius: h.innerRadius * scale, outerRadius: h.outerRadius * scale };
    case 'line':
      return {
        shape: 'line',
        x1: h.x1, y1: h.y1,
        x2: h.x1 + (h.x2 - h.x1) * scale,
        y2: h.y1 + (h.y2 - h.y1) * scale,
        halfWidth: h.halfWidth * scale,
      };
    case 'cone':
      return { shape: 'cone', cx: h.cx, cy: h.cy, angle: h.angle, halfAngle: h.halfAngle, radius: h.radius * scale };
    case 'swordRing':
      return {
        shape: 'swordRing',
        cx: h.cx, cy: h.cy,
        innerRadius: h.innerRadius * scale,
        outerRadius: h.outerRadius * scale,
        gaps: h.gaps, gapWidth: h.gapWidth, gapOffset: h.gapOffset,
      };
  }
}

function buildScaledEliteMoves(run: Run, fallbackDamage: number): BossMove[] {
  if (!run.boss.tuning || !run.cutTuning || run.boss.cards.length === 0) return [];
  const scale = run.cutTuning.eliteMoveScale;
  const recent = eliteCutMoves(run);
  if (recent.length === 0) return [];
  return cutMoves(recent, run.boss.cards, run.boss.tuning).map(m => ({
    id: `elite:${m.id}`,
    warning: m.warning,
    cooldown: m.cooldown,
    damage: (m.damage ?? fallbackDamage) * scale,
    hazards: (cx, cy, rng, target) => m.hazards(cx, cy, rng, target).map(h => scaleHazard(h, scale)),
  }));
}

/** Spawns an authored Hunter or Warden elite at `(x, y)` using levelCorrection and 0.3x sealed cut moves. */
export function spawnElite(
  run: Run,
  kind: 'hunter' | 'warden',
  x: number,
  y: number,
  hpFactor = 1,
): EnemyInstance | null {
  const def = findEliteDef(run.enemyDefs, kind);
  if (!def) return null;
  const layerIdx = run.layerIndex;
  const baseHp = def.hpByLayer?.[layerIdx] ?? def.hp;
  const armor = def.armorByLayer?.[layerIdx] ?? def.armor ?? 0;
  const damage = def.damageByLayer?.[layerIdx] ?? def.damage;
  const refLevel = def.refLevelByLayer?.[layerIdx] ?? 1;
  const effLv = effectiveLevel(run);
  const mult = run.bossScaling ? levelCorrection(effLv, refLevel, run.bossScaling) : 1;
  const hp = Math.round(baseHp * mult * hpFactor);
  const elite: EnemyInstance = {
    kind: def.id,
    elite: kind,
    x,
    y,
    hp,
    maxHp: hp,
    radius: def.radius,
    speed: def.speed,
    damage,
    armor,
    flash: 0,
    windup: 0,
    chargeTimer: 0,
    ai: def.ai,
    immuneToExecute: true,
    wardActive: false,
    wardTimer: kind === 'warden' ? (def.wardCooldown ?? 0) : 0,
    huntCooldown: kind === 'hunter' ? (def.huntCooldown ?? 0) : 0,
    eliteMoves: buildScaledEliteMoves(run, damage),
    cutWait: def.cutFirstDelay ?? 0,
    cutNext: 0,
    cutSpawnTime: layerTime(run),
    cutHasCast: false,
  };
  run.enemies.enemies.push(elite);
  return elite;
}

function edgePos(run: Run): { x: number; y: number } {
  const margin = run.fieldTuning?.spawnMargin ?? 0;
  const hw = run.fieldW / 2 + margin, hh = run.fieldH / 2 + margin;
  const angle = run.rng() * Math.PI * 2;
  return {
    x: run.player.x + Math.cos(angle) * hw,
    y: run.player.y + Math.sin(angle) * hh,
  };
}

/** Spawn phase: triggers scheduled 3:00/5:00 elites and 90s rage mini-elites unless in/past BOSS fight. */
export function stepElitesSpawn(run: Run, _dt: number): void {
  const rt = run.enemies;
  if (run.phase !== 'field' || rt.elitesCancelled) return;
  const layer = currentLayer(run), t = layerTime(run);
  if (layer.elites) {
    for (let i = 0; i < layer.elites.length; i++) {
      const slot = layer.elites[i]!;
      if (t >= slot.at && !rt.elitesSpawned.has(i)) {
        rt.elitesSpawned.add(i);
        const pos = edgePos(run);
        spawnElite(run, slot.kind, pos.x, pos.y);
      }
    }
  }
  const interval = layer.rage.miniEliteInterval;
  if (interval && interval > 0) {
    const lastPt = layer.curve[layer.curve.length - 1]!;
    const rage = rageMultipliers(layer, t);
    if (t > lastPt[0] && rage.targetCount >= layer.rage.targetCap) {
      const stepsToCap = Math.ceil((layer.rage.targetCap - lastPt[1]) / layer.rage.targetIncrement);
      const tAtCap = lastPt[0] + stepsToCap * layer.rage.targetInterval;
      const elapsedInCap = Math.max(0, t - tAtCap);
      const due = Math.floor(elapsedInCap / interval);
      while (rt.rageMiniElitesSpawned < due) {
        rt.rageMiniElitesSpawned += 1;
        const kind: 'hunter' | 'warden' = rt.rageMiniElitesSpawned % 2 === 1 ? 'hunter' : 'warden';
        const pos = edgePos(run);
        spawnElite(run, kind, pos.x, pos.y);
      }
    }
  }
}

/** Move phase: ticks Hunter dash cycle and Warden non-stacking ward aura cycle. */
export function stepElitesMove(run: Run, dt: number): void {
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0 || !e.elite) continue;
    const def = findEliteDef(run.enemyDefs, e.elite);
    if (!def) continue;
    e.flash = Math.max(0, e.flash - dt);
    let speed = e.speed;
    if (e.slowLeft && e.slowLeft > 0) {
      e.slowLeft -= dt;
      speed *= 1 - (e.slowBy ?? 0);
    }
    // Elites obey the same taunt as normal enemies: focusOf exempts only BOSSes and bombers (KTD8).
    const focus = focusOf(run, e);
    const dx = focus.x - e.x, dy = focus.y - e.y, d = Math.hypot(dx, dy);

    if (e.elite === 'hunter') {
      if (e.phase === 'windup') {
        e.windup -= dt;
        if (e.windup <= 0) {
          e.phase = 'dash';
          e.chargeTimer = (def.chargeDistance ?? 0) / Math.max(1, def.chargeSpeed ?? 1);
        }
        continue;
      }
      if (e.phase === 'dash') {
        const rush = def.chargeSpeed ?? speed;
        e.x += (e.dirX ?? 0) * rush * dt;
        e.y += (e.dirY ?? 0) * rush * dt;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          e.phase = 'recover';
          e.windup = def.chargeRecover ?? 0;
        }
        continue;
      }
      if (e.phase === 'recover') {
        e.windup -= dt;
        if (e.windup <= 0) {
          e.phase = 'idle';
          e.huntCooldown = def.huntCooldown ?? 0;
        }
        continue;
      }
      e.huntCooldown = Math.max(0, (e.huntCooldown ?? 0) - dt);
      if (d > 0.01) {
        e.x += (dx / d) * speed * dt;
        e.y += (dy / d) * speed * dt;
      }
      if (e.huntCooldown <= 0 && d > 0.01 && d <= (def.chargeTrigger ?? Infinity)) {
        e.phase = 'windup';
        e.windup = def.chargeWindup ?? 0;
        e.dirX = dx / d;
        e.dirY = dy / d;
      }
      continue;
    }

    // Warden elite: periodic ward aura ring (`wardActive`) slowing movement slightly while deployed.
    e.wardTimer = Math.max(0, (e.wardTimer ?? 0) - dt);
    if (e.wardTimer <= 0) {
      e.wardActive = !e.wardActive;
      e.wardTimer = e.wardActive ? (def.wardDuration ?? 0) : (def.wardCooldown ?? 0);
    }
    const moveSpeed = e.wardActive ? speed * (def.wardMoveFactor ?? 1) : speed;
    if (d > 0.01) {
      e.x += (dx / d) * moveSpeed * dt;
      e.y += (dy / d) * moveSpeed * dt;
    }
  }
}

/** Produce phase: schedules at most one active cut-card warning per field with a 15s first-cast guarantee. */
export function stepElitesProduce(run: Run, dt: number): void {
  const rt = run.enemies;
  if (rt.eliteWarnings.length > 0) return;
  const t = layerTime(run);
  for (const e of rt.enemies) {
    if (e.hp <= 0 || !e.elite || !e.eliteMoves || e.eliteMoves.length === 0) continue;
    // Leave clean escape space while hunter is mid-windup or mid-dash.
    if (e.elite === 'hunter' && (e.phase === 'windup' || e.phase === 'dash')) continue;
    const def = findEliteDef(run.enemyDefs, e.elite);
    const guarantee = def?.cutGuaranteeWindow ?? Infinity;
    const margin = def?.cutCastMargin ?? 0;
    const overdue = !e.cutHasCast && (t - (e.cutSpawnTime ?? t)) >= guarantee - margin;
    e.cutWait = Math.max(0, (e.cutWait ?? 0) - dt);
    if (e.cutWait > 0 && !overdue) continue;
    const idx = (e.cutNext ?? 0) % e.eliteMoves.length;
    const move = e.eliteMoves[idx]!;
    e.cutNext = idx + 1;
    e.cutHasCast = true;
    e.cutWait = def?.cutCastInterval ?? move.cooldown;
    rt.eliteWarnings.push({
      owner: e,
      move,
      hazards: move.hazards(e.x, e.y, run.rng, run.player),
      t: 0,
    });
    run.events.push(EVT_BOSS_WARN, e.x, e.y, 0);
    return;
  }
}

/** Consume phase: ticks elite cut warnings and queues hero hit when expired. */
export function stepElitesConsume(run: Run, dt: number): void {
  const warnings = run.enemies.eliteWarnings;
  for (let i = warnings.length - 1; i >= 0; i--) {
    const w = warnings[i]!;
    w.t += dt;
    if (w.owner.hp <= 0) {
      warnings.splice(i, 1);
      continue;
    }
    if (w.t < w.move.warning) continue;
    warnings.splice(i, 1);
    if (w.hazards.some(h => h && insideCheck(h, run.player.x, run.player.y))) {
      const dmg = w.move.damage ?? w.owner.damage;
      queueHeroHit(run, dmg, 'elite_hazard', 0, w.move.id);
      run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
    }
  }
}

import { isInside as insideCheck } from '../combat/hazard';
