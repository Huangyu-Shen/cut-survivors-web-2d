/**
 * Build a Map of character definitions keyed by id from charactersData.
 */
export function getCharacterCatalog(charactersData) {
  const map = new Map();
  for (const ch of charactersData.characters || []) {
    map.set(ch.id, ch);
  }
  return map;
}

/**
 * Return whether a character is available to select given unlocked ids and playtest unlock-all mode.
 */
export function isCharacterUnlocked({ id, unlockedIds = [], unlockAll = false, charactersData }) {
  if (unlockAll) return true;
  const ch = getCharacterCatalog(charactersData).get(id);
  if (!ch) return false;
  if (ch.defaultUnlocked || ch.cost <= 0) return true;
  return unlockedIds.includes(id);
}

/**
 * Check whether the player can purchase a locked character using meta gold.
 */
export function canBuyCharacter({ id, metaGold = 0, unlockedIds = [], charactersData }) {
  const ch = getCharacterCatalog(charactersData).get(id);
  if (!ch) return false;
  if (isCharacterUnlocked({ id, unlockedIds, unlockAll: false, charactersData })) return false;
  return metaGold >= ch.cost;
}

/**
 * Attempt to unlock a character permanently in save state by deducting its test gold price.
 */
export function buyCharacter({ id, metaGold = 0, unlockedIds = [], charactersData }) {
  const ch = getCharacterCatalog(charactersData).get(id);
  if (!canBuyCharacter({ id, metaGold, unlockedIds, charactersData })) {
    return { ok: false, metaGold, unlockedIds: [...unlockedIds] };
  }
  return {
    ok: true,
    metaGold: metaGold - ch.cost,
    unlockedIds: [...new Set([...unlockedIds, id])],
  };
}
