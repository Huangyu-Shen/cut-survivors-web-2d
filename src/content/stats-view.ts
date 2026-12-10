// Numbers behind the damage ranking: the recent window and the in-battle panel's
// geometry (data/stats_view.json). A missing or non-positive value fails at boot.
import raw from '../../data/stats_view.json';

/** Where the in-battle panel sits on the 1600×900 stage and how often it changes. */
export interface DamagePanelLooks {
  refresh_seconds: number;
  /** A row moves above its neighbour only when it leads by this share of all damage. */
  swap_share: number;
  x: number;
  top: number;
  bottom: number;
  row_max: number;
  width_icons: number;
  width_names: number;
  width_values: number;
  /** The faintest the panel's backing may be set. */
  opacity_min: number;
}

export interface StatsView {
  /** Seconds the "recent" damage-per-second looks back over. */
  recent_seconds: number;
  panel: DamagePanelLooks;
}

const PANEL_KEYS = ['refresh_seconds', 'swap_share', 'x', 'top', 'bottom', 'row_max', 'width_icons', 'width_names', 'width_values', 'opacity_min'] as const;

function positive(value: unknown, name: string): number {
  if (typeof value !== 'number' || !(value > 0)) throw new Error(`stats view: ${name} must be a number above 0`);
  return value;
}

/** Validates the table. */
export function readStatsView(data: unknown): StatsView {
  const root = (data ?? {}) as Record<string, unknown>;
  const panel = (root.panel ?? {}) as Record<string, unknown>;
  const out = Object.fromEntries(PANEL_KEYS.map(key => [key, positive(panel[key], `panel.${key}`)])) as unknown as DamagePanelLooks;
  return { recent_seconds: positive(root.recent_seconds, 'recent_seconds'), panel: out };
}

export const STATS_VIEW: StatsView = readStatsView(raw);
