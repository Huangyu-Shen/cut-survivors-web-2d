// Elite state machines (3:00 Hunter & 5:00 Warden), rage mini-elites, and their warned attacks:
// the floor's weakened BOSS move plus 0.3x previews of the latest cut cards.
import type { EnemyDef } from '../../content';
import { levelCorrection } from '../boss/boss1';
import type { BossMove } from '../boss/boss1';
import { buildCutActions, cutHazards, retargetCut, warningDamage, type CastProfile, type CutCast } from '../boss/cutmoves';
import { ownMoves } from '../boss/moves';
import { casterDashBusy } from '../boss/dash';
import { resolveCutAction } from '../boss/cutexec';
import { canPlaceCut, followIfFair, hazardContainsCircle, isLethalCut } from '../boss/safety';
import { queueHeroHit } from '../combat/hero';
import { EVT_BOSS_WARN, EVT_HAZARD_IMPACT } from '../combat/events';
import { eliteCutMoves } from '../cut/cut';
import { rageMultipliers } from '../layers/spawner';
import { effectiveLevel } from '../loot/pickups';
import { currentLayer, layerTime, type Run } from '../world/run';
import { focusOf } from '../summons/focus';
import type { EnemyInstance } from './runtime';

function findEliteDef(defs: readonly EnemyDef[], kind: 'hunter' | 'warden'): EnemyDef | undefined {
  return defs.find(d => d.eliteKind === kind);
}

/** The shared executor forced onto a 0.3x preview: tighter caps, shorter charges, no payouts. */
function eliteProfile(run: Run): CastProfile | null {
  const t = run.cutTuning;
  if (!t) return null;
  return {
    scale: t.eliteMoveScale,
    maxShots: t.eliteMaxShots,
    maxZones: t.eliteMaxZones,
    maxSummons: t.eliteMaxSummons,
    maxDashDistance: t.eliteDashDistance,
    payouts: false,
  };
}

/** The floor's weakened attack first, then the latest cut cards. */
function buildEliteMoves(run: Run): (BossMove & { cast?: CutCast })[] {
  const floor = run.boss.defs.find(def => def.layer === currentLayer(run).id);
  const own = floor?.eliteMove ? ownMoves([floor.eliteMove]).map(move => ({ ...move, id: `elite:${move.id}` })) : [];
  return [...own, ...buildEliteCuts(run)];
}

function buildEliteCuts(run: Run): (BossMove & { cast: CutCast })[] {
  const profile = eliteProfile(run);
  if (!profile || !run.boss.tuning || run.boss.cards.length === 0) return [];
  const recent = eliteCutMoves(run);
  if (recent.length === 0) return [];
  return buildCutActions(recent, run.boss.cards, run.boss.tuning, profile, recent.length).map(cast => ({
    id: `elite:${cast.id}`,
    warning: cast.warning,
    cooldown: cast.cooldown,
    damage: warningDamage(cast.action),
    cast,
    hazards: (cx, cy, rng, target, bodyRadius) => cutHazards(cast, run.boss.tuning!, { x: cx, y: cy }, target, rng, bodyRadius),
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
  const casterId = run.nextCasterId ?? 0;
  run.nextCasterId = casterId + 1;
  const elite: EnemyInstance = {
    kind: def.id,
    elite: kind,
    casterId,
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
    eliteMoves: buildEliteMoves(run),
    cutCount: run.cards.sealed.length,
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
        const elite = spawnElite(run, slot.kind, pos.x, pos.y);
        if (elite) elite.reward = true;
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
    // A cut dash owns this body from its warning until the last step: the corridor was
    // drawn from the frozen origin, and the shared dash primitive moves the body itself.
    // Skipping the whole move block also keeps the hunter's hunt cycle from overlapping
    // the cut charge (KTD10/KTD11, M3 review B1/B2).
    if (e.casterId !== undefined && casterDashBusy(run, e.casterId)) continue;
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
  if (run.phase !== 'field') return;
  if (rt.eliteWarnings.length > 0) return;
  const tune = run.boss.tuning;
  if (!tune) return;
  const t = layerTime(run);
  for (const e of rt.enemies) {
    if (e.hp <= 0 || !e.elite) continue;
    // A card cut while this elite is alive joins its attacks.
    if (e.cutCount !== run.cards.sealed.length) {
      e.cutCount = run.cards.sealed.length;
      e.eliteMoves = buildEliteMoves(run);
    }
    if (!e.eliteMoves || e.eliteMoves.length === 0) continue;
    // Leave clean escape space while hunter is mid-windup or mid-dash, including its cut charge.
    if (e.elite === 'hunter' && (e.phase === 'windup' || e.phase === 'dash')) continue;
    if (e.casterId !== undefined && casterDashBusy(run, e.casterId)) continue;
    const def = findEliteDef(run.enemyDefs, e.elite);
    const guarantee = def?.cutGuaranteeWindow ?? Infinity;
    const margin = def?.cutCastMargin ?? 0;
    const overdue = !e.cutHasCast && (t - (e.cutSpawnTime ?? t)) >= guarantee - margin;
    e.cutWait = Math.max(0, (e.cutWait ?? 0) - dt);
    if (e.cutWait > 0 && !overdue) continue;
    const idx = (e.cutNext ?? 0) % e.eliteMoves.length;
    const move = e.eliteMoves[idx]!;
    // The drawn corridor includes the caster's body edge, exactly like the shared dash
    // hit test (KTD11); without it a hero 1px outside the line still takes the hit.
    const hazards = move.hazards(e.x, e.y, run.rng, run.player, e.radius);
    const lethal = move.cast ? isLethalCut(move.cast.action) : true;
    if (!canPlaceCut(run, hazards, move.warning, tune.caps, lethal)) {
      // A temporarily unplaceable card rotates to the next one instead of blocking every
      // card queued behind it (M3 review B3).
      e.cutNext = idx + 1;
      e.cutWait = tune.caps.retryDelay;
      continue;
    }
    e.cutNext = idx + 1;
    e.cutHasCast = true;
    e.cutWait = def?.cutCastInterval ?? move.cooldown;
    const casterId = e.casterId ?? 0;
    rt.eliteWarnings.push({
      owner: e,
      move,
      hazards,
      t: 0,
      // Two elites may preview the same card; the caster id keeps their casts (and the
      // purge/cleanup that keys off castId) apart (M3 review P2).
      castId: `elite:${casterId}:${move.cast?.id ?? move.id}`,
      casterId,
      originX: e.x,
      originY: e.y,
      targetX: run.player.x,
      targetY: run.player.y,
      lethal,
    });
    run.events.push(EVT_BOSS_WARN, e.x, e.y, 0);
    return;
  }
}

/** Consume phase: resolves elite cut warnings through the same executor the BOSS uses. */
export function stepElitesConsume(run: Run, dt: number): void {
  const warnings = run.enemies.eliteWarnings;
  for (let i = warnings.length - 1; i >= 0; i--) {
    const w = warnings[i]!;
    w.t += dt;
    if (w.owner.hp <= 0) {
      warnings.splice(i, 1);
      continue;
    }
    const cast = w.move.cast;
    if (cast && run.boss.tuning) {
      const to = { x: run.player.x, y: run.player.y };
      const tune = run.boss.tuning, rest = w.move.warning - w.t;
      const dodger = { speed: run.player.speed, radius: run.combat?.heroRadius ?? 0 };
      if (followIfFair(run, w.hazards, isLethalCut(cast.action), rest, tune.caps.safeSamples,
        () => retargetCut(cast, tune, w.hazards, { x: w.originX, y: w.originY }, { x: w.targetX, y: w.targetY }, to, rest, dodger, w.owner.radius))) {
        w.targetX = to.x;
        w.targetY = to.y;
      }
    }
    if (w.t < w.move.warning) continue;
    warnings.splice(i, 1);
    if (!cast) {
      if (w.hazards.some(h => hazardContainsCircle(h, run.player.x, run.player.y, run.combat?.heroRadius ?? 0))) {
        const dmg = (w.move.damage ?? 0) * currentLayer(run).damageMultiplier;
        queueHeroHit(run, dmg, 'boss_hazard', 0, w.castId);
        run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
      }
      continue;
    }
    resolveCutAction(run, cast, {
      castId: w.castId,
      casterId: w.casterId,
      caster: w.owner,
      origin: { x: w.originX, y: w.originY },
      target: { x: w.targetX, y: w.targetY },
      hazards: w.hazards,
    });
  }
}
