// How the eleven summons are cut and moved (Area D plan KTD10/KTD14). The summon
// renderer reads every value once at startup; game rules never see this table.
import looks from '../../data/summon_looks.json';
import { BLUE, CARD, GOLD, INK, MID, ORANGE, PAPER, RED, SAGE, TABLE, WINE } from '../core';

/** The eleven paper colours of style B, by the name data files use. */
export const PALETTE: Readonly<Record<string, string>> = {
  ink: INK, paper: PAPER, card: CARD, mid: MID, red: RED, wine: WINE, orange: ORANGE, blue: BLUE, gold: GOLD, sage: SAGE, table: TABLE,
};

/** One summon card's size and its accent paper. */
export interface FigureLook {
  /** Body scale against the default summon radius; 1 is a standard summon. */
  scale: number;
  /** Palette colour name of this summon's accent pieces (beak, glow, spark, halo); never a red paper. */
  accent: string;
}

/** The paper one side's summons are cut from, as palette colour names. */
export interface CampLook {
  /** Main body paper. */
  body: string;
  /** Edge paper under the body and light details. */
  trim: string;
  /** Darker paper: ground shadow, bases and capes. */
  shade: string;
  /** Marks and eyes. */
  mark: string;
  /** Overrides every figure's accent when set. */
  accent?: string;
}

/** Animation and tuning numbers; seconds, shares of 1, radians, hertz or logical pixels as named. */
export interface SummonStates {
  /** Logical pixels in one figure unit. */
  unit: number;
  /** Seconds a one-shot kick (firing, swinging, landing) lasts. */
  kick_seconds: number;
  /** A charger winds up once its charge timer is below this share of the interval. */
  windup_share: number;
  /** Body height share while winding up. */
  windup_squat: number;
  /** Pixels of shaking while winding up. */
  windup_shake: number;
  /** Shakes per second while winding up. */
  shake_hz: number;
  /** Radians the long ears press back while airborne. */
  ear_press_rad: number;
  /** Length stretch along the facing while charging. */
  charge_lean: number;
  /** Opacity of the first trail strip behind a charging figure. */
  charge_trail: number;
  /** An imp warns once its time left is below this share of its lifetime. */
  imp_alarm_share: number;
  /** Warning flashes per second at the start of the warning. */
  imp_flash_hz_min: number;
  /** Warning flashes per second when the imp is about to go. */
  imp_flash_hz_max: number;
  /** Smallest ground-shadow share at the top of a hop. */
  hop_shadow_min: number;
  /** Body stretch while airborne. */
  hop_stretch: number;
  /** Body squash share right after landing. */
  land_squash: number;
  /** Pixels a walking figure bobs. */
  bob_amp: number;
  /** Bobs per second. */
  bob_hz: number;
  /** Radians a waddling figure sways. */
  waddle_rad: number;
  /** Sways per second. */
  waddle_hz: number;
  /** Rotor frame swaps per second. */
  rotor_hz: number;
  /** Wing flaps per second. */
  flap_hz: number;
  /** Glow pulses per second. */
  glow_hz: number;
  /** Fuse flickers per second. */
  spark_hz: number;
  /** Turns per second of slowly spinning rings and halos. */
  spin_hz: number;
  /** Figure units a beak or barrel jerks during a kick. */
  kick_reach: number;
  /** Radians a sword swings during a kick. */
  swing_rad: number;
  /** Extra scale of opened petals during a kick. */
  petal_open: number;
  /** Extra scale of the ice ring during a kick. */
  ring_burst: number;
  /** Heads drawn when the card row does not say. */
  default_heads: number;
  /** Most heads a figure can show. */
  max_heads: number;
  /** Two summons' silhouette masks must overlap by less than this (intersection over union). */
  silhouette_max_iou: number;
  /** A summon against any of the old generic paper shapes. */
  legacy_max_iou: number;
}

/** The whole summon look table. */
export interface SummonLooks {
  figures: Readonly<Record<string, FigureLook>>;
  camps: { ally: CampLook; enemy: CampLook };
  states: SummonStates;
}

function table(raw: unknown, name: string): Record<string, unknown> {
  const value = (raw as Record<string, unknown> | null)?.[name];
  if (typeof value !== 'object' || value === null) throw new Error(`summon looks: ${name} must be an object`);
  return value as Record<string, unknown>;
}

function num(row: Record<string, unknown>, where: string, key: string): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`summon looks: ${where}.${key} must be a number`);
  return v;
}

function colour(row: Record<string, unknown>, where: string, key: string): string {
  const v = row[key];
  if (typeof v !== 'string' || !(v in PALETTE)) throw new Error(`summon looks: ${where}.${key} must be a palette colour name`);
  return v;
}

function camp(raw: unknown, name: string): CampLook {
  const row = table(raw, name);
  const look: CampLook = { body: colour(row, name, 'body'), trim: colour(row, name, 'trim'), shade: colour(row, name, 'shade'), mark: colour(row, name, 'mark') };
  return row.accent === undefined ? look : { ...look, accent: colour(row, name, 'accent') };
}

const STATE_KEYS: readonly (keyof SummonStates)[] = [
  'unit', 'kick_seconds', 'windup_share', 'windup_squat', 'windup_shake', 'shake_hz', 'charge_lean', 'charge_trail', 'imp_alarm_share',
  'imp_flash_hz_min', 'imp_flash_hz_max', 'hop_shadow_min', 'hop_stretch', 'land_squash', 'ear_press_rad', 'bob_amp', 'bob_hz', 'waddle_rad',
  'waddle_hz', 'rotor_hz', 'flap_hz', 'glow_hz', 'spark_hz', 'spin_hz', 'kick_reach', 'swing_rad', 'petal_open', 'ring_burst',
  'default_heads', 'max_heads', 'silhouette_max_iou', 'legacy_max_iou',
];

/** Reads and validates data/summon_looks.json; a missing key, a non-palette colour or an out-of-range value throws. */
export function readSummonLooks(raw: unknown): SummonLooks {
  const figures: Record<string, FigureLook> = {};
  for (const [id, entry] of Object.entries(table(raw, 'figures'))) {
    const row = table({ [id]: entry }, id);
    const scale = num(row, id, 'scale');
    if (!(scale > 0 && scale <= 3)) throw new Error(`summon looks: ${id}.scale must be in (0, 3]`);
    figures[id] = { scale, accent: colour(row, id, 'accent') };
  }
  const camps = table(raw, 'camps'), statesRow = table(raw, 'states');
  const states = {} as Record<string, number>;
  for (const key of STATE_KEYS) {
    states[key] = num(statesRow, 'states', key);
    if (states[key]! < 0) throw new Error(`summon looks: states.${key} must be 0 or more`);
  }
  const s = states as unknown as SummonStates;
  for (const key of ['windup_share', 'windup_squat', 'imp_alarm_share', 'hop_shadow_min', 'silhouette_max_iou', 'legacy_max_iou'] as const) {
    if (s[key] > 1) throw new Error(`summon looks: states.${key} must be at most 1`);
  }
  for (const key of ['unit', 'kick_seconds'] as const) {
    if (s[key] <= 0) throw new Error(`summon looks: states.${key} must be above 0`);
  }
  if (!Number.isInteger(s.default_heads) || !Number.isInteger(s.max_heads) || s.default_heads < 1 || s.default_heads > s.max_heads) {
    throw new Error('summon looks: states.default_heads and max_heads must be whole numbers, 1 <= default <= max');
  }
  return { figures, camps: { ally: camp(camps, 'ally'), enemy: camp(camps, 'enemy') }, states: s };
}

/** The table as the summon renderer reads it. */
export const SUMMON_LOOKS: SummonLooks = readSummonLooks(looks);
