import { isPlayerNearMerchant } from './merchant.mjs';
import { spawnLayerBoss } from './boss.mjs';

/**
 * Ensure the current layer's portal exists once spawned at 1100..2200px in a seeded random direction.
 */
export function ensurePortalSpawned(run, constants) {
  if (run.portal && run.portal.layerIndex === run.layerIndex) return run.portal;
  const ang = run.rng.range(0, Math.PI * 2);
  const dist = run.rng.range(constants.portalMinDist ?? 1100, constants.portalMaxDist ?? 2200);
  run.portal = {
    layerIndex: run.layerIndex,
    x: run.player.x + Math.cos(ang) * dist,
    y: run.player.y + Math.sin(ang) * dist,
  };
  return run.portal;
}

/**
 * Check whether the player stands inside portal summon proximity radius.
 */
export function isPlayerNearPortal(run, constants) {
  if (!run.portal || run.phase !== 'RUN') return false;
  const radius = constants.portalInteractRadius ?? 120;
  return Math.hypot(run.player.x - run.portal.x, run.player.y - run.portal.y) <= radius;
}

/**
 * Resolve interact action ('merchant' | 'portal' | 'auto'): Merchant wins over Portal on E overlap.
 */
export function resolveInteractAction({
  run,
  constants,
  enemiesData,
  layersData,
  actionType = 'auto',
}) {
  const nearMerchant = isPlayerNearMerchant(run, constants);
  const nearPortal = isPlayerNearPortal(run, constants);

  if (actionType === 'merchant' || (actionType === 'auto' && nearMerchant)) {
    if (!nearMerchant) return null;
    if (!run.pendingModalQueue.includes('merchant')) {
      run.pendingModalQueue.unshift('merchant');
    }
    return 'merchant';
  }

  if (actionType === 'portal' || (actionType === 'auto' && nearPortal)) {
    if (!nearPortal) return null;
    spawnLayerBoss(run, { enemiesData, layersData, constants });
    return 'portal';
  }

  return null;
}
