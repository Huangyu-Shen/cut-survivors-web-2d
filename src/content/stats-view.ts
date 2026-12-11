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

/** What the frame recorder counts and when its corner readout changes (data/stats_view.json). */
export interface PerfLooks {
  /** Seconds between two frame-count readouts in the corner. */
  text_refresh_seconds: number;
  /** A frame longer than this counts as a clear hitch. */
  hitch_ms: number;
  /** Length of the stretch whose average frame rate is called the worst one. */
  worst_segment_seconds: number;
  /** Screen rates the estimate snaps to; a page can only guess which one is driven. */
  refresh_rates: readonly number[];
}

export interface StatsView {
  /** Seconds the "recent" damage-per-second looks back over. */
  recent_seconds: number;
  panel: DamagePanelLooks;
  perf: PerfLooks;
}

const PANEL_KEYS = ['refresh_seconds', 'swap_share', 'x', 'top', 'bottom', 'row_max', 'width_icons', 'width_names', 'width_values', 'opacity_min'] as const;

function positive(value: unknown, name: string): number {
  if (typeof value !== 'number' || !(value > 0)) throw new Error(`stats view: ${name} must be a number above 0`);
  return value;
}

function refreshRates(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error('stats view: perf.refresh_rates must be a non-empty list');
  return value.map((rate, index) => positive(rate, `perf.refresh_rates[${index}]`));
}

/** Validates the table. */
export function readStatsView(data: unknown): StatsView {
  const root = (data ?? {}) as Record<string, unknown>;
  const panel = (root.panel ?? {}) as Record<string, unknown>;
  const perf = (root.perf ?? {}) as Record<string, unknown>;
  const out = Object.fromEntries(PANEL_KEYS.map(key => [key, positive(panel[key], `panel.${key}`)])) as unknown as DamagePanelLooks;
  return {
    recent_seconds: positive(root.recent_seconds, 'recent_seconds'),
    panel: out,
    perf: {
      text_refresh_seconds: positive(perf.text_refresh_seconds, 'perf.text_refresh_seconds'),
      hitch_ms: positive(perf.hitch_ms, 'perf.hitch_ms'),
      worst_segment_seconds: positive(perf.worst_segment_seconds, 'perf.worst_segment_seconds'),
      refresh_rates: refreshRates(perf.refresh_rates),
    },
  };
}

export const STATS_VIEW: StatsView = readStatsView(raw);
