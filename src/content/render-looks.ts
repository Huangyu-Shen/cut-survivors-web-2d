// How the crowd and the ground pickups are drawn (Area D plan KTD2/KTD14).
// The batch atlas reads every value once at startup; game rules never see it.
// The palette block (plan U10/KTD12) resolves every enemy-side colour word and
// the seven school bottoms through the shared PALETTE table.
import looks from '../../data/render_looks.json';
import { SCHOOLS, type School } from './cards';
import { PALETTE } from './palette';

/** The four boss-cut debuffs, by their game kind names (plan U10). */
export const DEBUFF_KINDS = ['slow', 'vulnerable', 'attackSlow', 'pull'] as const;
export type DebuffName = (typeof DEBUFF_KINDS)[number];

/** The enemy side's papers and warnings, resolved to paint (plan U10/KTD12). */
export interface EnemyPalette {
  /** The dark silhouette papers an ordinary enemy is cut from, chosen by kind. */
  crowd: readonly string[];
  /** The elite's body, its magenta edge and its dark core — never gold. */
  elite_body: string;
  elite_edge: string;
  elite_core: string;
  /** A foe shot: a black-violet core inside a magenta body with a pale edge. */
  shot_core: string;
  shot_body: string;
  shot_edge: string;
  /** The high-risk warning family: corridors, strikes, rings. */
  warning: string;
  /** Enemy zones and the debuff fields on the table. */
  zone: string;
  /** Boss-cut aura rings and other lingering enemy auras. */
  aura: string;
  /** BOSS paper layers in bosses.json's `wine`, `red`, `ink` order. */
  boss_layers: readonly string[];
  /** The four debuff chips, one family with per-kind paper. */
  debuffs: Readonly<Record<DebuffName, string>>;
}

/** Body scale and fade for the ordinary enemies, and the atlas budget. */
export interface CrowdLooks {
  /** Drawn radius = EnemyDef.radius × this (0, 1.5]; collision radius never changes. */
  body_scale: number;
  /** Share of PAPER mixed into each enemy's paper colour, 0–0.6; the fade keeps the hue. */
  fade_share: number;
  /** Logical pixels the paper is lifted off the table, its shadow under it. */
  lift: number;
  /** Extra particles reserved above the rage cap for splits and horde waves. */
  crowd_headroom: number;
  /** Atlas pixels per logical pixel is clamped to this, so a big screen stays within the sheet. */
  atlas_max_scale: number;
  /** Fixed facings a directional piece is baked at. */
  facings: number;
}

/** Floating and spin of the ground pickups once they are batch particles. */
export interface PickupLooks {
  /** How far a pickup floats up and down, in logical pixels. */
  bob_amp: number;
  /** Bobs per second. */
  bob_hz: number;
  /** Gold frame changes per second, 0–gold_frames-1. */
  gold_spin_hz: number;
  /** Baked frames of the spinning gold coin. */
  gold_frames: number;
}

/** How the visual interpolation between fixed steps treats jumps. */
export interface MotionLooks {
  /** A step that moves an entity further than this is a teleport: it snaps, never glides. */
  snap_distance: number;
}

/** Fixed sizes of the pooled battle effects; nothing is created in a fight. */
export interface EffectLooks {
  /** Attack shapes (slash, pulse, blast …) that can play at once. */
  attack_capacity: number;
  /** Thrown scraps for the enemy side and the big moments, above the hero. */
  burst_pieces: number;
  /** Thrown scraps the player causes, below the hero. */
  scrap_pieces: number;
  /** Expanding rings and stars each of the two scrap sets can play at once. */
  wave_capacity: number;
  /** Damage numbers on screen at once. */
  number_capacity: number;
  /** Crit slashes drawn per step. */
  crit_slashes: number;
  /** Blades drawn circling the hero. */
  orbit_blades: number;
  /** Smallest drawn radius of a fireball's own burst. */
  impact_min_radius: number;
  budget: BudgetLooks;
}

/** How much of the screen the player's large effects may fill (render/fx/budget.ts). */
export interface BudgetLooks {
  /** A radius that costs exactly 1; cost grows with area between the two bounds. */
  ref_radius: number;
  cost_min: number;
  cost_max: number;
  /** Summed cost past which effects are drawn fainter, and the one under reduced motion. */
  limit: number;
  reduced_limit: number;
  /** How faint and how small an effect may get. */
  alpha_floor: number;
  size_floor: number;
  /** Past the limit, effects this close to the hero fade to near_alpha, back to full over near_fade. */
  near_radius: number;
  near_fade: number;
  near_alpha: number;
  /** Share of its time a large effect plays under reduced motion. */
  reduced_life: number;
}

/** The hero's two-tone outline: an ink ring inside a paper ring. */
export interface HeroLooks {
  rim_ink: number;
  rim_paper: number;
  /** How far above the hero damage taken and dodges start, so the hero never hides them. */
  number_lift: number;
}

/** The batch renderer's data table. */
export interface RenderLooks {
  crowd: CrowdLooks;
  pickups: PickupLooks;
  motion: MotionLooks;
  effects: EffectLooks;
  hero: HeroLooks;
  /** Enemy-family paints and the seven school bottoms (plan U10/U11). */
  palette: { enemy: EnemyPalette; schools: Readonly<Record<School, string>> };
}

function table(raw: unknown, name: string): Record<string, unknown> {
  const value = (raw as Record<string, unknown> | null)?.[name];
  if (typeof value !== 'object' || value === null) throw new Error(`render looks: ${name} must be an object`);
  return value as Record<string, unknown>;
}

function value(row: Record<string, unknown>, name: string, key: string): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`render looks: ${name}.${key} must be a number`);
  return v;
}

function paint(row: Record<string, unknown>, name: string, key: string): string {
  const v = row[key];
  if (typeof v !== 'string' || !(v in PALETTE)) throw new Error(`render looks: ${name}.${key} must be a palette colour name`);
  return PALETTE[v]!;
}

function paints(row: Record<string, unknown>, name: string, key: string, count?: number): readonly string[] {
  const v = row[key];
  if (!Array.isArray(v) || v.length === 0 || (count !== undefined && v.length !== count) || v.some(c => typeof c !== 'string' || !(c in PALETTE))) {
    throw new Error(`render looks: ${name}.${key} must be ${count ? `a list of ${count}` : 'a list of'} palette colour names`);
  }
  return (v as string[]).map(c => PALETTE[c]!);
}

const EFFECT_COUNTS = ['attack_capacity', 'burst_pieces', 'scrap_pieces', 'wave_capacity', 'number_capacity', 'crit_slashes', 'orbit_blades'] as const;

function readEffects(raw: unknown): EffectLooks {
  const effects = table(raw, 'effects');
  const out = {} as EffectLooks;
  for (const key of EFFECT_COUNTS) {
    const n = value(effects, 'effects', key);
    if (!Number.isInteger(n) || n < 1) throw new Error(`render looks: effects.${key} must be a whole number of at least 1`);
    out[key] = n;
  }
  out.impact_min_radius = value(effects, 'effects', 'impact_min_radius');
  if (!(out.impact_min_radius > 0)) throw new Error('render looks: effects.impact_min_radius must be more than 0');
  out.budget = readBudget(effects);
  return out;
}

const BUDGET_KEYS = [
  'ref_radius', 'cost_min', 'cost_max', 'limit', 'reduced_limit', 'alpha_floor', 'size_floor',
  'near_radius', 'near_fade', 'near_alpha', 'reduced_life',
] as const;

function readBudget(raw: unknown): BudgetLooks {
  const budget = table(raw, 'budget');
  const out = {} as BudgetLooks;
  for (const key of BUDGET_KEYS) {
    out[key] = value(budget, 'effects.budget', key);
    if (!(out[key] > 0)) throw new Error(`render looks: effects.budget.${key} must be more than 0`);
  }
  for (const key of ['alpha_floor', 'size_floor', 'near_alpha', 'reduced_life'] as const) {
    if (out[key] > 1) throw new Error(`render looks: effects.budget.${key} must be at most 1`);
  }
  if (out.reduced_limit > out.limit) throw new Error('render looks: effects.budget.reduced_limit must be at most limit');
  if (out.cost_min > out.cost_max) throw new Error('render looks: effects.budget.cost_min must be at most cost_max');
  return out;
}

function readHero(raw: unknown): HeroLooks {
  const hero = table(raw, 'hero');
  const out = { rim_ink: value(hero, 'hero', 'rim_ink'), rim_paper: value(hero, 'hero', 'rim_paper'), number_lift: value(hero, 'hero', 'number_lift') };
  for (const key of ['rim_ink', 'rim_paper', 'number_lift'] as const) {
    if (!(out[key] > 0)) throw new Error(`render looks: hero.${key} must be more than 0`);
  }
  return out;
}

/** Reads the palette block: every enemy paint and the seven school bottoms. */
function readPalette(raw: unknown): RenderLooks['palette'] {
  const palette = table(raw, 'palette'), enemy = table(palette, 'enemy'), schools = table(palette, 'schools');
  const debuffs = table(enemy, 'debuffs');
  const out: Record<string, string> = {};
  for (const kind of DEBUFF_KINDS) out[kind] = paint(debuffs, 'palette.enemy.debuffs', kind);
  for (const key of Object.keys(debuffs)) {
    if (!(DEBUFF_KINDS as readonly string[]).includes(key)) throw new Error(`render looks: palette.enemy.debuffs.${key} is not a debuff kind`);
  }
  const schoolPaints = {} as Record<School, string>;
  for (const school of SCHOOLS) schoolPaints[school] = paint(schools, 'palette.schools', school);
  for (const key of Object.keys(schools)) {
    if (!(SCHOOLS as readonly string[]).includes(key)) throw new Error(`render looks: palette.schools.${key} is not a school`);
  }
  return {
    enemy: {
      crowd: paints(enemy, 'palette.enemy', 'crowd'),
      elite_body: paint(enemy, 'palette.enemy', 'elite_body'),
      elite_edge: paint(enemy, 'palette.enemy', 'elite_edge'),
      elite_core: paint(enemy, 'palette.enemy', 'elite_core'),
      shot_core: paint(enemy, 'palette.enemy', 'shot_core'),
      shot_body: paint(enemy, 'palette.enemy', 'shot_body'),
      shot_edge: paint(enemy, 'palette.enemy', 'shot_edge'),
      warning: paint(enemy, 'palette.enemy', 'warning'),
      zone: paint(enemy, 'palette.enemy', 'zone'),
      aura: paint(enemy, 'palette.enemy', 'aura'),
      boss_layers: paints(enemy, 'palette.enemy', 'boss_layers', 3),
      debuffs: out as Record<DebuffName, string>,
    },
    schools: schoolPaints,
  };
}

/** Reads and validates data/render_looks.json; a missing key or an out-of-range value throws. */
export function readRenderLooks(raw: unknown): RenderLooks {
  const crowd = table(raw, 'crowd'), pickups = table(raw, 'pickups'), motion = table(raw, 'motion');
  const bodyScale = value(crowd, 'crowd', 'body_scale');
  if (!(bodyScale > 0 && bodyScale <= 1.5)) throw new Error('render looks: crowd.body_scale must be in (0, 1.5]');
  const fadeShare = value(crowd, 'crowd', 'fade_share');
  if (!(fadeShare >= 0 && fadeShare <= 0.6)) throw new Error('render looks: crowd.fade_share must be in [0, 0.6]');
  const facings = value(crowd, 'crowd', 'facings');
  if (!Number.isInteger(facings) || facings < 1) throw new Error('render looks: crowd.facings must be a whole number of at least 1');
  const scale = value(crowd, 'crowd', 'atlas_max_scale');
  if (scale < 1) throw new Error('render looks: crowd.atlas_max_scale must be 1 or more');
  const goldFrames = value(pickups, 'pickups', 'gold_frames');
  if (!Number.isInteger(goldFrames) || goldFrames < 1) throw new Error('render looks: pickups.gold_frames must be a whole number of at least 1');
  const looks: RenderLooks = {
    palette: readPalette(raw),
    effects: readEffects(raw),
    hero: readHero(raw),
    crowd: {
      body_scale: bodyScale,
      fade_share: fadeShare,
      lift: value(crowd, 'crowd', 'lift'),
      crowd_headroom: value(crowd, 'crowd', 'crowd_headroom'),
      atlas_max_scale: scale,
      facings,
    },
    pickups: {
      bob_amp: value(pickups, 'pickups', 'bob_amp'),
      bob_hz: value(pickups, 'pickups', 'bob_hz'),
      gold_spin_hz: value(pickups, 'pickups', 'gold_spin_hz'),
      gold_frames: goldFrames,
    },
    motion: {
      snap_distance: value(motion, 'motion', 'snap_distance'),
    },
  };
  if (looks.crowd.lift < 0) throw new Error('render looks: crowd.lift must be 0 or more');
  if (looks.crowd.crowd_headroom < 0) throw new Error('render looks: crowd.crowd_headroom must be 0 or more');
  if (!(looks.motion.snap_distance > 0)) throw new Error('render looks: motion.snap_distance must be more than 0');
  for (const key of ['bob_amp', 'bob_hz', 'gold_spin_hz'] as const) {
    if (looks.pickups[key] < 0) throw new Error(`render looks: pickups.${key} must be 0 or more`);
  }
  return looks;
}

/** The table as the batch renderer reads it. */
export const RENDER_LOOKS: RenderLooks = readRenderLooks(looks);

/** The enemy family's paints, by kind and role (plan U10). */
export const ENEMY: EnemyPalette = RENDER_LOOKS.palette.enemy;

/** The sticker bottom each school's cards are backed with (plan U11). */
export const SCHOOL_COLORS: Readonly<Record<School, string>> = RENDER_LOOKS.palette.schools;
