// What the run record keeps and how the charts read it. These are presentation
// values, not game rules, and live here rather than in data/ so that changing
// them never invalidates the balance report's fingerprint.

export interface RunLogLooks {
  /** Game seconds between two points of the record. */
  interval_seconds: number;
  /** Game seconds between two saves of the run in progress. */
  autosave_seconds: number;
  /** How many recent runs stay on this machine. */
  keep_runs: number;
  /** Side of one heat-map cell, in world units; the field has no edges. */
  heat_cell: number;
  /** Time slices of the damage-taken grid. */
  time_buckets: number;
  /** Slices of a pie before the rest become 其他. */
  pie_top: number;
  /** In fixed order; checked for colour-blind separation on the card paper. */
  series_colors: readonly string[];
  other_color: string;
}

export const RUN_LOG: Readonly<RunLogLooks> = {
  interval_seconds: 5,
  autosave_seconds: 30,
  keep_runs: 5,
  heat_cell: 80,
  time_buckets: 12,
  pie_top: 5,
  series_colors: ['#2447A6', '#EF7D16', '#0F8A6D', '#D8381F', '#8A4FC0'],
  other_color: '#7D7264',
};
