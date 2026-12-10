// How the crowd and the ground pickups are drawn (Area D plan KTD2/KTD14).
// The batch atlas reads every value once at startup; game rules never see it.
import looks from '../../data/render_looks.json';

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

/** The batch renderer's data table. */
export interface RenderLooks {
  crowd: CrowdLooks;
  pickups: PickupLooks;
  motion: MotionLooks;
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
