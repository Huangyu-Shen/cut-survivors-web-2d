// Local preferences. Every localStorage touch is guarded: a file:// origin, a
// SecurityError or a full quota falls back to memory for the session.

import { DAMAGE_PANEL_MODES, type DamagePanelMode } from '../core';

export interface Prefs {
  /** Master volume, 0 to 1. */
  volume: number;
  muted: boolean;
  /** Hold the left button to walk. */
  holdMove: boolean;
  screenShake: boolean;
  damageNumbers: boolean;
  /** Which style the in-battle damage ranking takes. */
  damagePanel: DamagePanelMode;
  /** How solid the ranking's backing is, 0 to 1. */
  panelOpacity: number;
  /** Show the frame rate and record the run's performance. */
  perfMonitor: boolean;
  /** IDs of the guides the player has already read. */
  seenGuides: string[];
}

export const PREFS_KEY = 'cut-survivors.prefs.v1';

export const DEFAULT_PREFS: Readonly<Prefs> = {
  volume: 0.7, muted: false, holdMove: true, screenShake: true, damageNumbers: true,
  damagePanel: 'icons', panelOpacity: 0.5, perfMonitor: false, seenGuides: [],
};

/** Reads one field of unknown stored JSON, keeping the fallback when the type is wrong. */
function sanitize(raw: unknown, base: Prefs): Prefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const flag = (k: 'muted' | 'holdMove' | 'screenShake' | 'damageNumbers' | 'perfMonitor'): boolean => typeof o[k] === 'boolean' ? o[k] : base[k];
  const volume = typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : base.volume;
  const panelOpacity = typeof o.panelOpacity === 'number' && Number.isFinite(o.panelOpacity) ? Math.min(1, Math.max(0, o.panelOpacity)) : base.panelOpacity;
  const damagePanel = DAMAGE_PANEL_MODES.find(mode => mode === o.damagePanel) ?? base.damagePanel;
  const guides = Array.isArray(o.seenGuides) ? o.seenGuides.filter((g): g is string => typeof g === 'string') : base.seenGuides;
  return { volume, muted: flag('muted'), holdMove: flag('holdMove'), screenShake: flag('screenShake'), damageNumbers: flag('damageNumbers'),
    damagePanel, panelOpacity, perfMonitor: flag('perfMonitor'), seenGuides: [...new Set(guides)] };
}

/** The preference store behind loadPrefs / savePrefs / resetSeenGuides. */
export interface PrefsStore {
  /** Stored prefs over `defaults`; never throws. */
  load(defaults?: Readonly<Prefs>): Prefs;
  /** Merges `patch` into the prefs, writes them when storage allows, and returns the result. */
  save(patch: Partial<Prefs>): Prefs;
  resetSeenGuides(): Prefs;
}

/**
 * @param storage the Storage to use; a getter, since merely reading
 *   `localStorage` can throw. Returns undefined when there is none.
 *
 * @example
 * const store = createPrefsStore(() => globalThis.localStorage);
 * store.save({ muted: true });
 */
export function createPrefsStore(storage: () => Storage | undefined): PrefsStore {
  let memory: Prefs | null = null;
  const read = (): unknown => {
    try { const text = storage()?.getItem(PREFS_KEY); return text ? JSON.parse(text) : undefined; } catch { return undefined; }
  };
  const write = (prefs: Prefs): void => {
    try { storage()?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* memory only */ }
  };
  const load = (defaults: Readonly<Prefs> = DEFAULT_PREFS): Prefs => {
    const base = sanitize(defaults, DEFAULT_PREFS);
    const stored = read();
    memory = stored === undefined ? memory ? sanitize(memory, base) : base : sanitize(stored, base);
    return { ...memory, seenGuides: [...memory.seenGuides] };
  };
  const save = (patch: Partial<Prefs>): Prefs => {
    const current = memory ?? load();
    memory = sanitize({ ...current, ...patch }, current);
    write(memory);
    return { ...memory, seenGuides: [...memory.seenGuides] };
  };
  return { load, save, resetSeenGuides: () => save({ seenGuides: [] }) };
}

const store = createPrefsStore(() => globalThis.localStorage);

/** Stored prefs over `defaults`; falls back to memory when storage is blocked. */
export const loadPrefs = (defaults?: Readonly<Prefs>): Prefs => store.load(defaults);
/** Merges `patch` into the prefs and persists them. */
export const savePrefs = (patch: Partial<Prefs>): Prefs => store.save(patch);
/** Forgets which guides were read. */
export const resetSeenGuides = (): Prefs => store.resetSeenGuides();
