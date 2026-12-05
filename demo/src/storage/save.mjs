const STORAGE_KEY = 'cut_survivor_playtest_save_v1';

const DEFAULT_SAVE = {
  metaGold: 0,
  unlockedCharacters: ['swordmaster'],
  unlockAllDemo: false,
  settings: {
    volume: 0.7,
    muted: false,
    shake: true,
    holdMouseMove: true,
    reducedMotion: false,
  },
  seenOnboarding: {},
  history: [],
};

/**
 * Compute carried-over meta gold from remaining run gold using win/loss percentages.
 */
export function computeMetaPayout(remainingGold, phase, constants = {}) {
  const rate = phase === 'WON' ? (constants.winCarryoverRate ?? 1.0) : (constants.lossCarryoverRate ?? 0.5);
  return Math.max(0, Math.floor((remainingGold || 0) * rate));
}

function cloneSave(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Create a try/catch-guarded localStorage wrapper with automatic session-memory fallback.
 */
export function createSaveStore({ storage = null, maxHistory = 10 } = {}) {
  let memoryState = cloneSave(DEFAULT_SAVE);

  function resolveStorage() {
    if (storage) return storage;
    try {
      return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
    } catch {
      return null;
    }
  }

  const store = {
    storageOk: true,
    fallbackReasonZh: '本地存储受限，当前进度仅在本页会话内保留，不阻碍试玩。',

    load() {
      const target = resolveStorage();
      if (!target) {
        store.storageOk = false;
        return cloneSave(memoryState);
      }
      try {
        const raw = target.getItem(STORAGE_KEY);
        if (!raw) {
          return cloneSave(memoryState);
        }
        const parsed = JSON.parse(raw);
        memoryState = mergeDefaults(parsed);
        store.storageOk = true;
      } catch {
        store.storageOk = false;
      }
      return cloneSave(memoryState);
    },

    getState() {
      return cloneSave(memoryState);
    },

    save(nextState) {
      memoryState = mergeDefaults(nextState);
      if (memoryState.history.length > maxHistory) {
        memoryState.history = memoryState.history.slice(0, maxHistory);
      }
      const target = resolveStorage();
      if (!target) {
        store.storageOk = false;
        return false;
      }
      try {
        target.setItem(STORAGE_KEY, JSON.stringify(memoryState));
        store.storageOk = true;
        return true;
      } catch {
        store.storageOk = false;
        return false;
      }
    },

    recordRunOutcome(run, constants = {}) {
      const payoutGold = computeMetaPayout(run.gold, run.phase, constants);
      const next = store.getState();
      next.metaGold += payoutGold;
      next.history = [
        {
          characterNameZh: run.characterNameZh,
          outcome: run.phase,
          layerIndex: run.layerIndex,
          goldEarned: payoutGold,
          cutsCount: (run.cutsHistory || []).length,
        },
        ...(next.history || []),
      ].slice(0, maxHistory);
      const saved = store.save(next);
      return { payoutGold, saved, nextState: next };
    },
  };

  return store;
}

function mergeDefaults(raw) {
  return {
    metaGold: Number(raw?.metaGold) || 0,
    unlockedCharacters: Array.isArray(raw?.unlockedCharacters) && raw.unlockedCharacters.length > 0
      ? [...new Set(['swordmaster', ...raw.unlockedCharacters])]
      : ['swordmaster'],
    unlockAllDemo: Boolean(raw?.unlockAllDemo),
    settings: {
      ...DEFAULT_SAVE.settings,
      ...(raw?.settings || {}),
    },
    seenOnboarding: { ...(raw?.seenOnboarding || {}) },
    history: Array.isArray(raw?.history) ? [...raw.history] : [],
  };
}
