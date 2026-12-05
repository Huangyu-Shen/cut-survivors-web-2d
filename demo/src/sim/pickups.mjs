import { grantXp } from './upgrade.mjs';
import { addGoldWithDebt } from './economy.mjs';
import { settleKilledEnemy } from './enemy-settle.mjs';
import { setEnemies } from './attributes.mjs';

/**
 * Spawn an XP orb while enforcing xpOrbPoolCap by merging oldest orbs preserving exact XP total.
 */
export function spawnXpOrb(run, x, y, value, constants = { xpOrbPoolCap: 600, xpOrbMergeCount: 100 }) {
  if (!(value > 0)) return;
  run.xpOrbs.push({ x, y, value, magnetized: false });

  const cap = constants.xpOrbPoolCap ?? 600;
  if (run.xpOrbs.length > cap) {
    const mergeN = Math.min(run.xpOrbs.length, constants.xpOrbMergeCount ?? 100);
    const oldest = run.xpOrbs.splice(0, mergeN);
    let mergedValue = 0;
    let lastX = x;
    let lastY = y;
    for (const orb of oldest) {
      mergedValue += orb.value;
      lastX = orb.x;
      lastY = orb.y;
    }
    run.xpOrbs.unshift({ x: lastX, y: lastY, value: mergedValue, merged: true, magnetized: false });
  }
}

/**
 * Spawn a coin pickup at world coordinates.
 */
export function spawnGoldDrop(run, x, y, value, constants) {
  const minVal = constants?.goldDenomMin ?? 2;
  const maxVal = constants?.goldDenomMax ?? 6;
  const clamped = Math.max(minVal, Math.min(maxVal, Math.round(value)));
  run.goldPickups.push({ x, y, value: clamped, magnetized: false });
}

/**
 * Roll non-expiring item drop probabilities (heal, magnet, nuke) on enemy kill.
 */
export function maybeSpawnItemDrop(run, x, y, constants, stats = null) {
  const rates = constants.itemDropRates || { heal: 0.015, magnet: 0.005, nuke: 0.004 };
  const luckScale = 1 + (stats?.luckPct ?? 0);
  const roll = run.rng.next();
  const nukeRate = (rates.nuke ?? 0) * luckScale;
  const magnetRate = (rates.magnet ?? 0) * luckScale;
  const healRate = (rates.heal ?? 0) * luckScale;
  if (roll < nukeRate) {
    spawnItemPickup(run, x, y, 'nuke');
  } else if (roll < nukeRate + magnetRate) {
    spawnItemPickup(run, x, y, 'magnet');
  } else if (roll < nukeRate + magnetRate + healRate) {
    spawnItemPickup(run, x, y, 'heal');
  }
}

/**
 * Spawn a permanent, non-expiring ground item ('heal' | 'magnet' | 'nuke').
 */
export function spawnItemPickup(run, x, y, kind) {
  run.itemPickups.push({ x, y, kind });
}

/**
 * Trigger a screen-clearing nuke: kills normal enemies, deals 50% spawn HP to elites, ignores BOSS, pauses spawner 3s.
 * Uses shared settleKilledEnemy for normal kills so XP, gold, item drops, and splits are consistent (#3).
 */
export function applyNukeBlast(run, constants, stats = null) {
  const elitePct = constants.nukeEliteHpPct ?? 0.5;
  const remaining = [];
  const nextEnemies = [];
  for (const e of run.enemies) {
    if (e.isElite) {
      e.hp = Math.max(0, e.hp - Math.round(e.maxHp * elitePct));
      if (e.hp > 0) {
        remaining.push(e);
        continue;
      }
      // Elite died from nuke damage — splits skipped (nuke kills don't propagate splits per original design)
      settleKilledEnemy({ run, e, constants, nextEnemies, stats, spawnEnemyFromDef: null, spawnXpOrb, spawnGoldDrop, maybeSpawnItemDrop });
    } else {
      e.hp = 0;
      settleKilledEnemy({ run, e, constants, nextEnemies, stats, spawnEnemyFromDef: null, spawnXpOrb, spawnGoldDrop, maybeSpawnItemDrop });
    }
  }
  setEnemies(run, remaining.concat(nextEnemies));
  if (run.spawnerState) {
    run.spawnerState.pauseSpawnUntil = Math.max(
      run.spawnerState.pauseSpawnUntil ?? 0,
      run.clock.t + (constants.nukeRespawnPauseSec ?? 3.0)
    );
  }
}

function stepMagnetizedCollection(items, px, py, pickupR, flySpeed, collectR, dt, onCollect) {
  const pickupSq = pickupR * pickupR;
  const collectSq = collectR * collectR;
  const remaining = [];
  for (const item of items) {
    const dx = px - item.x;
    const dy = py - item.y;
    const distSq = dx * dx + dy * dy;

    if (!item.magnetized) {
      if (distSq <= collectSq) {
        onCollect(item);
        continue;
      }
      if (distSq <= pickupSq) {
        item.magnetized = true;
      } else {
        remaining.push(item);
        continue;
      }
    }

    const dist = Math.sqrt(distSq);
    if (dist <= collectR) {
      onCollect(item);
      continue;
    }
    const stepDist = flySpeed * dt;
    if (dist - stepDist <= collectR) {
      onCollect(item);
      continue;
    }
    if (dist > 1) {
      item.x += (dx / dist) * stepDist;
      item.y += (dy / dist) * stepDist;
    }
    remaining.push(item);
  }
  return remaining;
}

/**
 * Magnetize and collect XP orbs, gold coins, and permanent items around the player.
 */
export function stepPickups(run, dt, stats, constants) {
  const px = run.player.x;
  const py = run.player.y;
  const pickupR = stats.pickupRadius ?? (constants.pickupBaseRadius ?? 90);
  const flySpeed = constants.pickupFlySpeed ?? 520;
  const collectR = constants.pickupCollectRadius ?? 14;
  const itemR = constants.itemPickupRadius ?? 34;

  run.xpOrbs = stepMagnetizedCollection(run.xpOrbs, px, py, pickupR, flySpeed, collectR, dt, (orb) => {
    grantXp(run, orb.value, constants, stats.growthPct ?? 0);
  });

  run.goldPickups = stepMagnetizedCollection(run.goldPickups, px, py, pickupR, flySpeed, collectR, dt, (g) => {
    addGoldWithDebt(run, g.value, { stats });
  });

  const remItems = [];
  for (const item of run.itemPickups) {
    const dist = Math.hypot(px - item.x, py - item.y);
    if (dist <= itemR) {
      if (item.kind === 'heal') {
        if (run.player.hp >= stats.effectiveMaxHp) {
          remItems.push(item);
          continue;
        }
        const healAmt = Math.max(constants.healItemAmount ?? 30, Math.round(stats.effectiveMaxHp * (constants.healItemMaxPct ?? 0.25)));
        run.player.hp = Math.min(stats.effectiveMaxHp, run.player.hp + healAmt);
        run.pickupsCount.heal += 1;
      } else if (item.kind === 'magnet') {
        for (const o of run.xpOrbs) o.magnetized = true;
        for (const g of run.goldPickups) g.magnetized = true;
        run.pickupsCount.magnet += 1;
      } else if (item.kind === 'nuke') {
        applyNukeBlast(run, constants, stats);
        run.pickupsCount.nuke += 1;
      }
      continue;
    }
    remItems.push(item);
  }
  run.itemPickups = remItems;
}

/**
 * Vacuum all remaining ground XP orbs and gold pickups on layer completion.
 */
export function vacuumAllGroundPickups(run, stats, constants) {
  let xpSum = 0;
  for (const orb of run.xpOrbs) xpSum += orb.value;
  run.xpOrbs = [];
  if (xpSum > 0) {
    grantXp(run, xpSum, constants, stats.growthPct ?? 0);
  }

  let goldSum = 0;
  for (const g of run.goldPickups) goldSum += g.value;
  run.goldPickups = [];
  if (goldSum > 0) {
    addGoldWithDebt(run, goldSum, { stats });
  }
}
