import { spawnEnemyFromDef } from './enemies.mjs';

const ENEMY_POOL_MAX = 50;
const PROJ_POOL_MAX = 100;

/**
 * Acquire an enemy from the free pool or create a fresh one, applying full field reset.
 */
function poolAcquireEnemy(run, def, layerDef, spawnOpts) {
  const pool = run._enemyFree ?? [];
  if (pool.length > 0) {
    const e = pool.pop();
    // Full reset of all mutable instance fields.
    Object.assign(e, spawnEnemyFromDef(def, layerDef, spawnOpts));
    return e;
  }
  return spawnEnemyFromDef(def, layerDef, spawnOpts);
}

/**
 * Release a dead enemy back to the pool (bounded).
 */
function poolReleaseEnemy(run, e) {
  const pool = run._enemyFree;
  if (!pool) return;
  if (pool.length >= ENEMY_POOL_MAX) return;
  pool.push(e);
}

/**
 * Step layer timeline events (waves, elites, 7:00 frenzy) and offscreen enemy gap spawning.
 */
export function stepSpawner(run, _dt, layerDef, enemiesData, constants, stats = null) {
  if (run.phase !== 'RUN' && run.phase !== 'BOSS_ACTIVE') return;

  const lt = run.clock.layerT;
  const tl = layerDef.timeline ?? {};
  run.spawnerState = run.spawnerState ?? {
    layerIndex: run.layerIndex,
    wave1Fired: false,
    wave2Fired: false,
    elite1Fired: false,
    elite2Fired: false,
    nextGapSpawnAt: 0,
    pauseSpawnUntil: -1,
    seq: 1,
  };

  if (run.spawnerState.layerIndex !== run.layerIndex) {
    run.spawnerState = {
      layerIndex: run.layerIndex,
      wave1Fired: false,
      wave2Fired: false,
      elite1Fired: false,
      elite2Fired: false,
      nextGapSpawnAt: run.clock.t,
      pauseSpawnUntil: -1,
      seq: run.spawnerState.seq + 1,
    };
  }

  const ss = run.spawnerState;

  if (run.phase === 'RUN') {
    if (!ss.wave1Fired && lt >= (tl.wave1Sec ?? 120)) {
      ss.wave1Fired = true;
      spawnBurst(run, tl.wave1BurstCount ?? 10, layerDef, enemiesData, constants, ss);
    }
    if (!ss.elite1Fired && lt >= (tl.elite1Sec ?? 180)) {
      ss.elite1Fired = true;
      spawnElite(run, layerDef, enemiesData, constants, ss);
    }
    if (!ss.wave2Fired && lt >= (tl.wave2Sec ?? 240)) {
      ss.wave2Fired = true;
      spawnBurst(run, tl.wave2BurstCount ?? 14, layerDef, enemiesData, constants, ss);
    }
    if (!ss.elite2Fired && lt >= (tl.elite2Sec ?? 300)) {
      ss.elite2Fired = true;
      spawnElite(run, layerDef, enemiesData, constants, ss);
    }

    if (!run.frenzyTriggeredThisLayer && lt >= (tl.frenzySec ?? (constants.frenzyStartSec ?? 420))) {
      run.frenzyTriggeredThisLayer = true;
      run.frenzyActive = true;
      run.frenzyLayersTriggered.push(run.layerIndex);
    }
  }

  if (run.clock.t < ss.pauseSpawnUntil || run.clock.t < ss.nextGapSpawnAt) return;
  const cursePct = stats?.cursePct ?? 0;
  ss.nextGapSpawnAt = run.clock.t + 1.0 / (1 + cursePct * (constants.curseSpawnRateMult ?? 0.5));

  const effectiveLayerDef = cursePct > 0
    ? { ...layerDef, hpMult: (layerDef.hpMult ?? 1) * (1 + cursePct * (constants.curseEnemyHpMult ?? 0.4)) }
    : layerDef;

  if (run.phase === 'BOSS_ACTIVE') {
    const addsCap = constants.bossAddsCap ?? 8;
    if (run.enemies.length < addsCap && run.rng.next() < (constants.bossAddsRate ?? 0.45)) {
      const def = enemiesData.normalEnemies[0];
      const pos = offscreenPoint(run, constants);
      run.enemies.push(poolAcquireEnemy(run, def, effectiveLayerDef, { ...pos, idx: ss.seq++, isBossAdd: true }));
    }
    return;
  }

  const baseCount = layerDef.baseSpawnCount ?? 8;
  const frenzyGrowthMult = constants.frenzyGrowthMult ?? 1.8;
  const target = Math.min(
    run.frenzyActive ? (layerDef.frenzyHardCap ?? 120) : (layerDef.maxNormalTarget ?? 80),
    Math.round(baseCount + lt * (layerDef.growthRatePerSec ?? 0.05) * (run.frenzyActive ? frenzyGrowthMult : 1.0))
  );
  if (run.enemies.length >= target) return;

  const need = Math.min(layerDef.spawnBurstMax ?? 3, target - run.enemies.length);
  spawnBurst(run, need, effectiveLayerDef, enemiesData, constants, ss);
}

function offscreenPoint(run, constants) {
  const ang = run.rng.range(0, Math.PI * 2);
  const dist = (constants.cameraWidth ?? 1600) * 0.56 + (constants.offscreenSpawnMargin ?? 60);
  return {
    x: run.player.x + Math.cos(ang) * dist,
    y: run.player.y + Math.sin(ang) * dist,
  };
}

function pickWeightedEnemyDef(run, layerDef, enemiesData) {
  const lt = run.clock.layerT;
  let activeWeights = layerDef.spawnWeights?.[0]?.weights || { enemy_normal: 100 };
  for (const bracket of layerDef.spawnWeights || []) {
    if (lt >= bracket.startSec) {
      activeWeights = bracket.weights;
    }
  }

  const entries = Object.entries(activeWeights).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = run.rng.range(0, total);
  let chosenId = entries[0]?.[0] || 'enemy_normal';
  for (const [id, w] of entries) {
    roll -= w;
    if (roll <= 0) {
      chosenId = id;
      break;
    }
  }
  return enemiesData.normalEnemies.find((e) => e.id === chosenId) || enemiesData.normalEnemies[0];
}

function spawnBurst(run, count, layerDef, enemiesData, constants, ss) {
  for (let i = 0; i < count; i++) {
    const def = pickWeightedEnemyDef(run, layerDef, enemiesData);
    const pos = offscreenPoint(run, constants);
    run.enemies.push(poolAcquireEnemy(run, def, layerDef, { ...pos, idx: ss.seq++ }));
  }
}

function spawnElite(run, layerDef, enemiesData, constants, ss) {
  const pos = offscreenPoint(run, constants);
  const eliteCuts = run.cutsHistory.slice(-(constants.eliteMaxVersions ?? 2));
  run.enemies.push(
    spawnEnemyFromDef(enemiesData.elite, layerDef, {
      ...pos,
      idx: ss.seq++,
      isElite: true,
      eliteCuts,
      eliteScale: constants.eliteScale ?? 0.3,
    })
  );
}
