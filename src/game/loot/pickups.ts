// Ground pickups pool (xp/gold/heal/magnet/bomb) and BOSS effective-level calculation (U2, KTD6).
import { EVT_EXPLOSION, EVT_LEVEL_UP, EVT_PICKUP } from '../combat/events';
import type { PickupInstance, PickupKind } from '../world/contracts';
import { addXp, grantGold, layerTime, xpFor, type Run } from '../world/run';
import { isAttachment } from '../enemies/runtime';

/** Piecewise-linear lookup over `[[t, v]]` key points with end clamping: the XP
 *  face value over floor time, the kill-gold chance multiplier over run time. */
export function curveValue(curve: readonly (readonly [number, number])[], t: number): number {
  if (curve.length === 0) return 0;
  if (t <= curve[0]![0]) return curve[0]![1];
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i]!, [t0, v0] = curve[i - 1]!;
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return curve[curve.length - 1]![1];
}

function grantXpValue(run: Run, rawFace: number): number {
  const gained = Math.round(rawFace * (1 + run.bonuses.xpBonus) * 100) / 100;
  const ups = addXp(run, gained);
  if (ups > 0) {
    run.telemetry.levelUps += ups;
    run.events.push(EVT_LEVEL_UP, run.player.x, run.player.y, run.level);
  }
  return ups;
}

function nearestPickupIndex(pickups: readonly PickupInstance[], kind: PickupKind, x: number, y: number): number {
  let bestIdx = -1;
  let bestD2 = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i]!;
    if (p.kind !== kind) continue;
    const dx = p.x - x, dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
  }
  return bestIdx;
}

function coalesceOldestPair(pickups: PickupInstance[], kind: PickupKind): boolean {
  let first = -1;
  for (let i = 0; i < pickups.length; i++) {
    if (pickups[i]!.kind !== kind) continue;
    if (first < 0) { first = i; continue; }
    pickups[first]!.value += pickups[i]!.value;
    pickups.splice(i, 1);
    return true;
  }
  return false;
}

/**
 * Spawns one ground pickup into `run.pickups`. Enforces `pickupTuning.poolCapacity`
 * losslessly by merging XP orbs when full so total ground XP never drops.
 */
export function spawnPickup(run: Run, kind: PickupKind, x: number, y: number, value: number): PickupInstance {
  const cap = run.pickupTuning?.poolCapacity ?? Number.POSITIVE_INFINITY;
  if (run.pickups.length < cap) {
    const pickup: PickupInstance = { id: run.nextPickupId++, kind, x, y, value };
    run.pickups.push(pickup);
    return pickup;
  }
  if (kind === 'xp') {
    const idx = nearestPickupIndex(run.pickups, 'xp', x, y);
    if (idx >= 0) {
      const target = run.pickups[idx]!;
      target.value += value;
      return target;
    }
    if (coalesceOldestPair(run.pickups, 'gold')) {
      const pickup: PickupInstance = { id: run.nextPickupId++, kind, x, y, value };
      run.pickups.push(pickup);
      return pickup;
    }
  }
  if (kind === 'gold') {
    const idx = nearestPickupIndex(run.pickups, 'gold', x, y);
    if (idx >= 0) {
      const target = run.pickups[idx]!;
      target.value += value;
      return target;
    }
  }
  if (coalesceOldestPair(run.pickups, 'xp') || coalesceOldestPair(run.pickups, 'gold')) {
    const pickup: PickupInstance = { id: run.nextPickupId++, kind, x, y, value };
    run.pickups.push(pickup);
    return pickup;
  }
  const evict = run.pickups.find(p => p.kind !== 'xp');
  if (!evict) return { id: run.nextPickupId++, kind, x, y, value };
  evict.kind = kind;
  evict.x = x;
  evict.y = y;
  evict.value = value;
  evict.magnetized = false;
  return evict;
}

/** Current pickup magnet trigger radius for the hero, scaled by `p_magnet` (`rangeBonus`). */
export function pickupRadius(run: Run): number {
  const base = run.pickupTuning?.basePickupRadius ?? 0;
  return base * (1 + run.bonuses.rangeBonus);
}

/** Accrues the late-run gold budget at `loot.lateGoldPerMinute` from `loot.lateGoldStart`,
 *  capped at `loot.lateGoldBudgetCap` (KTD1). */
function accrueLateGold(run: Run): void {
  const loot = run.loot;
  if (!loot) return;
  const from = Math.max(run.lateGoldBudgetAt ?? 0, loot.lateGoldStart);
  run.lateGoldBudgetAt = run.t;
  if (run.t <= from) return;
  const gained = ((run.t - from) * loot.lateGoldPerMinute) / 60;
  run.lateGoldBudget = Math.min(loot.lateGoldBudgetCap, (run.lateGoldBudget ?? 0) + gained);
}

/** Drops one face-value gold from the late-run budget when it holds enough (KTD1). */
function realizeLateGold(run: Run, x: number, y: number): void {
  const loot = run.loot;
  if (!loot) return;
  const face = loot.goldAmount;
  if ((run.lateGoldBudget ?? 0) + 1e-9 < face) return;
  run.lateGoldBudget = (run.lateGoldBudget ?? 0) - face;
  spawnPickup(run, 'gold', x, y, face);
}

/** Spawns ground pickups for all kills recorded this step and advances `p_leftover` credits. */
export function spawnKillPickups(run: Run): void {
  const loot = run.loot;
  if (!loot) return;
  accrueLateGold(run);
  if (run.enemies.killsThisStep.length === 0) return;
  const face = curveValue(loot.xpTime, layerTime(run));
  const bonus = run.bonuses;
  const pt = run.pickupTuning;
  const late = run.t >= loot.lateGoldStart;
  for (const kill of run.enemies.killsThisStep) {
    const def = run.enemyDefs.find(d => d.id === kill.kind);
    const xpValue = Math.round(face * (def?.xpFactor ?? 1) * 100) / 100;
    if (xpValue > 0) spawnPickup(run, 'xp', kill.x, kill.y, xpValue);

    if (def?.goldAlways) {
      // 护卫的保底金在 300 秒后也从额度出；精英的原有掉落保持不变（KTD1/R22）。
      if (late && !kill.isElite) realizeLateGold(run, kill.x, kill.y);
      else spawnPickup(run, 'gold', kill.x, kill.y, loot.goldGuaranteed);
    } else if (late && !kill.isElite) {
      // 300 秒后小怪稳定掉金：非精英击杀时额度够 1 就掉 1 金（KTD1）。
      realizeLateGold(run, kill.x, kill.y);
    } else if (run.rng() < loot.goldChance * curveValue(loot.goldChanceByTime, run.t)) {
      spawnPickup(run, 'gold', kill.x, kill.y, loot.goldAmount);
    }

    if (pt) {
      if (kill.isElite) {
        const drops = def?.eliteDrops;
        if (drops && drops.length > 0) {
          const picked = drops[Math.floor(run.rng() * drops.length)]!;
          const val = picked === 'heal' ? pt.healFraction : picked === 'bomb' ? pt.bombEliteHpFraction : 1;
          spawnPickup(run, picked, kill.x, kill.y, val);
        }
      } else {
        if (run.rng() < pt.healDropChance) spawnPickup(run, 'heal', kill.x, kill.y, pt.healFraction);
        if (run.rng() < pt.magnetDropChance) spawnPickup(run, 'magnet', kill.x, kill.y, 1);
        if (run.rng() < pt.bombDropChance) spawnPickup(run, 'bomb', kill.x, kill.y, pt.bombEliteHpFraction);
      }
    }

    if (bonus.enemiesPerSummon > 0) {
      run.leftoverKills += 1;
      while (run.leftoverKills >= bonus.enemiesPerSummon) {
        run.leftoverKills -= bonus.enemiesPerSummon;
        run.summonCredits += bonus.summonCount;
      }
    }
  }
}

function applyBomb(run: Run, eliteHpFraction: number): void {
  const flash = run.combat?.enemyFlashSeconds ?? 0;
  const barrel = run.damageRecord.bomb;
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0 || e.boss || isAttachment(e)) continue; // attachments are not bomb trash (KTD9)
    let effective = 0;
    let overkill = 0;
    if (e.elite) {
      const dmg = Math.round((e.maxHp ?? e.hp) * eliteHpFraction);
      effective = Math.min(dmg, e.hp);
      overkill = Math.max(0, dmg - e.hp);
      e.hp = Math.max(0, e.hp - dmg);
      if (flash > 0) e.flash = flash;
    } else if (!e.immuneToExecute) {
      effective = e.hp;
      e.hp = 0;
    }
    // The result above is the old one; only the bookkeeping is new (plan U7/KTD7).
    if (effective > 0) {
      barrel.effective += effective;
      barrel.overkill += overkill;
      barrel.hits += 1;
      if (e.hp <= 0) barrel.kills += 1;
    }
  }
  run.events.push(EVT_EXPLOSION, run.player.x, run.player.y, 0);
}

function collectPickup(run: Run, p: PickupInstance): void {
  if (p.kind === 'xp') {
    grantXpValue(run, p.value);
  } else if (p.kind === 'gold') {
    // 地面拾取走统一入账函数：贪婪加成 + 小数结转（KTD2/R13）。
    grantGold(run, p.value);
  } else if (p.kind === 'heal') {
    const heal = Math.round(run.player.maxHp * p.value);
    run.player.hp = Math.min(run.player.maxHp, run.player.hp + heal);
  } else if (p.kind === 'magnet') {
    for (const other of run.pickups) {
      if (other.kind === 'xp' || other.kind === 'gold') other.magnetized = true;
    }
  } else if (p.kind === 'bomb') {
    applyBomb(run, p.value);
  }
  run.events.push(EVT_PICKUP, run.player.x, run.player.y, 0);
}

/** Pulls nearby or magnetized pickups toward the hero and collects arrived items (Move phase). */
export function stepPickups(run: Run, dt: number): void {
  const pt = run.pickupTuning;
  if (!pt || dt <= 0 || run.pickups.length === 0) return;
  const reach = pickupRadius(run);
  const reachSq = reach * reach;
  const stepMove = pt.magnetSpeed * dt;
  const collectRadius = Math.max(run.combat?.heroRadius ?? 0, stepMove);
  const collectSq = collectRadius * collectRadius;
  const hx = run.player.x, hy = run.player.y;
  for (let i = run.pickups.length - 1; i >= 0; i--) {
    const p = run.pickups[i]!;
    const dx = hx - p.x, dy = hy - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= collectSq) {
      run.pickups.splice(i, 1);
      collectPickup(run, p);
      continue;
    }
    if (!p.magnetized && d2 > reachSq) continue;
    p.magnetized = true;
    const dist = Math.sqrt(d2);
    if (dist <= stepMove) {
      run.pickups.splice(i, 1);
      collectPickup(run, p);
    } else {
      p.x += (dx / dist) * stepMove;
      p.y += (dy / dist) * stepMove;
    }
  }
}

/** Computes read-only effective level from current XP plus all uncollected ground XP orbs. */
export function effectiveLevel(run: Run): number {
  let totalXp = run.xp;
  for (const p of run.pickups) {
    if (p.kind === 'xp') totalXp += p.value;
  }
  let lv = run.level;
  while (lv < run.maxLevelCap && totalXp >= xpFor(run, lv + 1)) {
    lv += 1;
  }
  return lv;
}

/** Sweeps all uncollected XP orbs off the field when a BOSS encounter starts. */
export function collectGroundXpForBoss(run: Run): { orbsCollected: number; xpFace: number; levelUps: number } {
  let orbsCollected = 0;
  let totalFace = 0;
  for (let i = run.pickups.length - 1; i >= 0; i--) {
    const p = run.pickups[i]!;
    if (p.kind !== 'xp') continue;
    totalFace += p.value;
    orbsCollected += 1;
    run.pickups.splice(i, 1);
  }
  const levelUps = totalFace > 0 ? grantXpValue(run, totalFace) : 0;
  return { orbsCollected, xpFace: Math.round(totalFace * 100) / 100, levelUps };
}
