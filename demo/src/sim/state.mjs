import { createRng } from './rng.mjs';
import { createClock, resetLayerClock } from './clock.mjs';
import { createPauseManager } from './pause.mjs';
import { getCharacterCatalog } from './characters.mjs';
import { createPlayer } from './player.mjs';

/**
 * Create a complete run state ready at Layer 1 with the chosen character.
 */
export function createRunState({ seed = 1, characterId = 'swordmaster', constants, charactersData, layersData }) {
  const charMap = getCharacterCatalog(charactersData);
  const charDef = charMap.get(characterId) || charMap.get('swordmaster');
  const layer1 = layersData.layers[0];
  const rng = createRng(seed);
  const clock = createClock();
  const pauseManager = createPauseManager();
  const player = createPlayer(charDef, constants);

  return {
    seed,
    rng,
    clock,
    pauseManager,
    phase: 'RUN',
    characterId: charDef.id,
    characterNameZh: charDef.nameZh,
    layerIndex: 1,
    totalLayers: layersData.layers.length,
    layerNameZh: layer1.nameZh,
    player,
    gold: 0,
    debt: 0,
    cutsLeft: Math.min(constants.maxCutChargesStored, layer1.cutChargesGranted),
    cutsHistory: [],
    cutCardIds: new Set(),
    frenzyActive: false,
    frenzyTriggeredThisLayer: false,
    frenzyLayersTriggered: [],
    layerTimesSec: [],
    reviveUsed: false,
    killsTotal: 0,
    pickupsCount: { heal: 0, magnet: 0, nuke: 0 },
    bountyEarnedTotal: 0,
    lastDeathSummary: null,
    mutualKill: false,
    pendingModalQueue: [],
    cardPool: [],
    ownedCards: new Map(),
    passiveTriggersState: new Map(),
    activeWeaponsCooldowns: new Map(),
    enemies: [],
    enemyProjectiles: [],
    friendlyProjectiles: [],
    summons: [],
    zones: [],
    xpOrbs: [],
    goldPickups: [],
    itemPickups: [],
    boss: null,
    merchant: null,
    portal: null,
    hitSparksQueue: [],
    fxEventsQueue: [],
  };
}

/**
 * Append the elapsed time and frenzy status of the current layer to run.layerTimesSec.
 */
export function recordLayerTime(run) {
  run.layerTimesSec.push({
    layerIndex: run.layerIndex,
    elapsedSec: run.clock.layerT,
    frenzied: run.frenzyTriggeredThisLayer,
  });
}

/**
 * Advance run state into BOSS_ACTIVE on the current layer, cancelling active frenzy.
 */
export function enterBossPhase(run) {
  run.phase = 'BOSS_ACTIVE';
  run.frenzyActive = false;
}

/**
 * Advance run state to the next layer and record elapsed layer time and carryovers.
 */
export function advanceToNextLayer(run, layerDef, constants) {
  // #12 Clear all pause reasons before transitioning to avoid stale pauses.
  run.pauseManager.clearAll();
  recordLayerTime(run);

  run.layerIndex += 1;
  run.layerNameZh = layerDef.nameZh;
  run.phase = 'RUN';
  run.frenzyActive = false;
  run.frenzyTriggeredThisLayer = false;
  run.cutsLeft = Math.min(constants.maxCutChargesStored, run.cutsLeft + layerDef.cutChargesGranted);
  resetLayerClock(run.clock);
}
