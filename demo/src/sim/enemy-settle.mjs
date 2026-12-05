// No imports — pure function with callbacks passed in to avoid circular module dependencies.

/** Effect events waiting for the renderer never exceed this many. */
export const FX_EVENT_CAP = 60;

/**
 * Queue a visual effect event ({kind: 'death' | 'blast', x, y, ...}). The renderer drains the queue.
 */
export function pushFxEvent(run, event) {
  if (run.fxEventsQueue && run.fxEventsQueue.length < FX_EVENT_CAP) run.fxEventsQueue.push(event);
}

/**
 * Consolidated enemy death settlement (#3): killsTotal++, spawnXpOrb, roll gold, item drop, split children.
 * Shared by both handleEnemyDeath and applyNukeBlast to keep kill-side effects consistent.
 * Callbacks are passed in so this function has no imports (avoids circular dep enemies↔pickups).
 */
export function settleKilledEnemy({ run, e, constants, nextEnemies, layerDef = null, stats = null, spawnEnemyFromDef, spawnXpOrb, spawnGoldDrop, maybeSpawnItemDrop }) {
  run.killsTotal += 1;
  pushFxEvent(run, { kind: 'death', x: e.x, y: e.y, shape: e.shape, colorRole: e.colorRole, look: e.look });
  if (!e.isBossAdd) {
    if (e.xp > 0) spawnXpOrb(run, e.x, e.y, e.xp, constants);
    if (run.rng.next() < (constants.goldDropChance ?? 0.65)) {
      if (e.gold > 0) spawnGoldDrop(run, e.x, e.y, e.gold, constants);
    }
    maybeSpawnItemDrop(run, e.x, e.y, constants, stats);
  }
  if (e.behavior === 'split_on_death' && !e.isSplitChild && e.splitChild) {
    const count = e.splitCount || 2;
    const baseDef = { hpMult: layerDef?.hpMult ?? 1, dmgMult: layerDef?.dmgMult ?? 1 };
    run.entitySeq = run.entitySeq || (run.spawnerState?.seq || 0) + run.enemies.length + 1;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      const child = spawnEnemyFromDef(
        { ...e.splitChild, id: `${e.defId}_shard`, behavior: 'chase', colorRole: 'enemyNormal' },
        baseDef,
        { x: e.x + Math.cos(ang) * 18, y: e.y + Math.sin(ang) * 18, idx: run.entitySeq++, isBossAdd: e.isBossAdd }
      );
      child.isSplitChild = true;
      nextEnemies.push(child);
    }
  }
}
