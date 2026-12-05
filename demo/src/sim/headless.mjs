import { createRunState } from './state.mjs';
import { createInputState } from './input.mjs';
import { getCharacterCatalog } from './characters.mjs';
import { buildRunCardPool, installCard } from './cards.mjs';
import { grantXp, rollLevelUpOffers, rollFreeWeaponOffers } from './upgrade.mjs';
import { executeCutCard } from './cut.mjs';
import { buyMerchantCard } from './merchant.mjs';
import { ensurePortalSpawned, resolveInteractAction } from './portal.mjs';
import { stepWorld } from './world.mjs';

/**
 * Deterministic headless 3-layer full-run driver for E2E verification without DOM rendering.
 */
export function runHeadlessThreeLayerSimulation({
  seed = 202612,
  characterId = 'swordmaster',
  data,
  cutsTarget = 4,
}) {
  const { constants, enemiesData, layersData, charactersData, cardsData } = data;
  const charMap = getCharacterCatalog(charactersData);
  const charDef = charMap.get(characterId) || charMap.get('swordmaster');
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));

  const run = createRunState({ seed, characterId: charDef.id, constants, charactersData, layersData });
  run.cardPool = buildRunCardPool({
    allCards: cardsData.cards,
    startingWeaponId: charDef.startingWeaponId,
    rng: run.rng,
    constants,
  });
  installCard(run, cardById.get(charDef.startingWeaponId));

  let merchantPurchaseCount = 0;
  const input = createInputState();
  const desiredTypes = ['weapon', 'passive', 'summon', 'economy'];

  for (let layer = 1; layer <= layersData.layers.length; layer++) {
    run.clock.layerT = 75.5;
    stepWorld(run, input, data, {}, 1 / 60);

    grantXp(run, 180, constants);
    while (run.pendingModalQueue.length > 0) {
      const mode = run.pendingModalQueue.shift();
      const offers = mode === 'free_weapon' ? rollFreeWeaponOffers(run) : rollLevelUpOffers(run);
      if (offers.length === 0) continue;

      if (mode === 'levelup' && run.cutsHistory.length < cutsTarget && run.cutsLeft > 0) {
        const wantType = desiredTypes[run.cutsHistory.length % desiredTypes.length];
        const cutCandidate = offers.find((c) => c.type === wantType) || offers[0];
        executeCutCard(run, cutCandidate, { constants });
      } else {
        installCard(run, offers[0]);
      }
    }

    if (run.merchant && merchantPurchaseCount === 0) {
      run.gold += 300;
      run.merchant.x = run.player.x;
      run.merchant.y = run.player.y;
      if (buyMerchantCard(run, 0).ok) {
        merchantPurchaseCount += 1;
      }
    }

    ensurePortalSpawned(run, constants);
    run.portal.x = run.player.x;
    run.portal.y = run.player.y;
    resolveInteractAction({ run, constants, enemiesData, layersData, actionType: 'portal' });
    stepWorld(run, input, data, {}, 1 / 60);

    if (run.boss) {
      run.boss.hp = 0;
      stepWorld(run, input, data, {}, 1 / 60);
    }
    if (run.phase === 'WON' || run.phase === 'LOST') break;
  }

  return { run, merchantPurchaseCount };
}
