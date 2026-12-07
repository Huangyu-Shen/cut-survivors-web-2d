// 召唤物运行时（U6）：部署、单位 AI、接触受击与清理。
// 单位 AI 只把 Shot 推入 run.pendingShots，由 stepRun 的 Consume 阶段统一 launch 结算，
// 严格遵守"生成 → 移动 → 产出 → 结算伤害 → 清理"五阶段顺序。
// 所有上限/默认值来自注入的 run.summonTuning，伤害走 shotDamage / launch，不另写扣血。
import type { Row } from '../../content';
import { shotDamage, type Shot } from '../cards';
import { nearestEnemy } from '../enemies/runtime';
import type { SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';

/** 卡牌 behaviour 通过 CardWorld.summon 发来的部署请求。 */
export interface SummonRequest {
  cardId: string;
  source: number;
  x: number;
  y: number;
  facing: number;
}

/** 按 source+cardId 找到当前卡行；单位 AI 每步读取最新等级的 fireRate/range 等。 */
function rowFor(run: Run, s: SummonInstance): Row | null {
  const state = run.cardStates.find(cs => cs.source === s.source && cs.card.id === s.cardId);
  return state ? state.card.levels[state.level]! : null;
}

/**
 * 部署一只召唤物。总数/同类上限、默认血量与半径来自 tuning；
 * 伤害在生成时按 shotDamage 快照（含 summonDamage/共振/被动），寿命含 durationBonus。
 * 字段满或找不到卡行时返回 false。
 */
export function spawnSummon(run: Run, req: SummonRequest): boolean {
  const tuning = run.summonTuning;
  if (!tuning) return false;
  if (run.summons.length >= tuning.maxTotal) return false;
  const state = run.cardStates.find(cs => cs.source === req.source && cs.card.id === req.cardId);
  if (!state) return false;
  const kind = req.cardId;
  const sameKind = run.summons.filter(s => s.kind === kind).length;
  if (sameKind >= tuning.maxPerKind) return false;
  const row = state.card.levels[state.level]!;
  const bonus = run.bonuses;
  const critBase = run.bulletTuning?.critBase ?? 1;
  const dup = run.cardStates.filter(cs => cs.card.school === state.card.school).length;
  const stacks = Math.min(bonus.maxStacks, Math.max(0, dup - 1));
  const damage = shotDamage(row.damage!, 'summon', bonus, stacks, false, critBase);
  const maxTime = row.duration! * (1 + bonus.durationBonus);
  const id = run.summons.reduce((m, s) => Math.max(m, s.id), 0) + 1;
  // 同类单位绕英雄散开，避免完全重叠。
  const angle = req.facing + sameKind * (Math.PI * 2 / Math.max(1, tuning.maxPerKind));
  run.summons.push({
    id, kind, cardId: req.cardId, source: req.source,
    x: req.x + Math.cos(angle) * tuning.defaultRadius,
    y: req.y + Math.sin(angle) * tuning.defaultRadius,
    facing: req.facing,
    hp: tuning.defaultHp, maxHp: tuning.defaultHp, radius: tuning.defaultRadius,
    timeLeft: maxTime, maxTime, cooldownLeft: 0, damage,
  });
  return true;
}

/** 把一发召唤物射击推入 pendingShots，结算暴击与弹速被动（伤害已在生成时快照）。 */
function emit(run: Run, s: SummonInstance, shot: Shot): void {
  const bonus = run.bonuses;
  const critBase = run.bulletTuning?.critBase ?? 1;
  const crit = bonus.critChance > 0 && run.rng() < bonus.critChance;
  run.pendingShots.push({
    ...shot,
    damage: s.damage * (crit ? critBase + bonus.critFactor : 1),
    speed: shot.speed * (1 + bonus.projSpeed),
    crit,
  });
}

/** 朝目标发射 count 发扇形弹（spread 为相邻弹夹角，与 projectile 默认一致）。 */
function fireFan(run: Run, s: SummonInstance, row: Row, target: { x: number; y: number }, count: number, bulletSpeed: number, spread: number): void {
  const aim = Math.atan2(target.y - s.y, target.x - s.x);
  s.facing = aim;
  const gap = count > 1 ? spread : 0;
  const range = row.range ?? run.summonTuning!.defaultRange;
  for (let i = 0; i < count; i++) {
    const a = aim + (i - (count - 1) / 2) * gap;
    emit(run, s, { x: s.x, y: s.y, dx: Math.cos(a), dy: Math.sin(a), speed: bulletSpeed, range, damage: s.damage, pierce: 1, homing: false, source: s.source });
  }
}

/** 朝目标移动一步（速度来自 tuning 或卡行）。 */
function chase(run: Run, s: SummonInstance, target: { x: number; y: number }, speed: number, dt: number): void {
  const dx = target.x - s.x, dy = target.y - s.y, d = Math.hypot(dx, dy) || 1;
  s.x += (dx / d) * speed * dt;
  s.y += (dy / d) * speed * dt;
  s.facing = Math.atan2(dy, dx);
}

/**
 * Produce 阶段：推进每只召唤物的寿命/冷却，按种类执行 AI 并产出射击。
 * 在 stepRunCards 之后调用，射击进入同一份 pendingShots 供 Consume 结算。
 */
export function stepSummons(run: Run, dt: number): void {
  const tuning = run.summonTuning;
  if (!tuning) return;
  const spread = run.bulletTuning?.spread ?? 0;
  for (const s of run.summons) {
    s.timeLeft -= dt;
    s.cooldownLeft = Math.max(0, s.cooldownLeft - dt);
    if (s.timeLeft <= 0 || s.hp <= 0) continue;
    const row = rowFor(run, s);
    if (!row) continue;
    const range = row.range ?? tuning.defaultRange;
    switch (s.kind) {
      case 'w_drone': {
        const target = nearestEnemy(run.enemies, s, range);
        if (!target) break;
        chase(run, s, target, row.moveSpeed ?? tuning.defaultMoveSpeed, dt);
        if (s.cooldownLeft <= 0) {
          s.cooldownLeft = row.fireRate!;
          fireFan(run, s, row, target, row.bulletCount ?? 1, tuning.defaultBulletSpeed, spread);
        }
        break;
      }
      case 'w_turret': {
        const target = nearestEnemy(run.enemies, s, range);
        if (target && s.cooldownLeft <= 0) {
          s.cooldownLeft = row.fireRate!;
          fireFan(run, s, row, target, 1, row.bulletSpeed ?? tuning.defaultBulletSpeed, spread);
        }
        break;
      }
      case 's_mistletoe': {
        if (s.cooldownLeft <= 0 && nearestEnemy(run.enemies, s, range)) {
          s.cooldownLeft = row.fireRate!;
          emit(run, s, { x: s.x, y: s.y, dx: 0, dy: 0, speed: 0, range, damage: s.damage, pierce: 1, homing: false, source: s.source });
        }
        break;
      }
      case 's_boar': {
        const target = nearestEnemy(run.enemies, s, range);
        if (!target) break;
        chase(run, s, target, row.moveSpeed ?? tuning.defaultMoveSpeed, dt);
        if (s.cooldownLeft <= 0) {
          s.cooldownLeft = row.fireRate!;
          emit(run, s, { x: target.x, y: target.y, dx: 0, dy: 0, speed: 0, range: tuning.meleeReach, damage: s.damage, pierce: 1, homing: false, source: s.source, slow: row.slowPercent, slowFor: row.slowDuration });
        }
        break;
      }
      case 's_cerberus': {
        const target = nearestEnemy(run.enemies, s, range);
        if (target && s.cooldownLeft <= 0) {
          s.cooldownLeft = row.fireRate!;
          fireFan(run, s, row, target, row.headCount ?? 1, tuning.defaultBulletSpeed, spread);
        }
        break;
      }
      default:
        break; // 近战/冲锋/特殊召唤物 AI 在后续批次填充
    }
  }
}

/** Consume 阶段：与召唤物重叠的敌人按最高 damage×dt 对召唤物造成接触伤害。 */
export function applySummonContactDamage(run: Run, dt: number): void {
  for (const s of run.summons) {
    if (s.hp <= 0) continue;
    let maxDamage = 0;
    for (const e of run.enemies.enemies) {
      if (e.hp <= 0) continue;
      const r = e.radius + s.radius;
      if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 <= r * r) maxDamage = Math.max(maxDamage, e.damage);
    }
    if (maxDamage > 0) s.hp -= maxDamage * dt;
  }
}

/** Cleanup 阶段：移除寿命到期或血量归零的召唤物。 */
export function cleanupSummons(run: Run): void {
  for (let i = run.summons.length - 1; i >= 0; i--) {
    const s = run.summons[i]!;
    if (s.timeLeft <= 0 || s.hp <= 0) run.summons.splice(i, 1);
  }
}