// The BOSS table: one row per floor that has a BOSS. Game code receives validated rows.
import bosses from '../../data/bosses.json';
import constants from '../../data/constants.json';
import { MIN_WARNING } from './cards';

/** One warned shape a BOSS move puts down; sizes are in world units, angles in radians. */
export type ShapeDef =
  | { kind: 'circles'; around: 'boss' | 'hero'; count: number; distance: number; radius: number; spread?: boolean }
  | { kind: 'line'; aim: 'hero' | 'random'; through?: boolean; offset?: number; length: number; halfWidth: number }
  | { kind: 'fan'; aim: 'hero' | 'random'; count: number; step: number; length: number; halfWidth: number }
  | { kind: 'rays'; count: number; length: number; halfWidth: number }
  | { kind: 'refract'; aim: 'hero' | 'random'; legs: number; length: number; bend: number; halfWidth: number }
  | { kind: 'ring'; inner: number; outer: number; gaps: number; gapShare: number; around?: 'boss' | 'hero'; spin?: boolean }
  | { kind: 'cones'; aim?: 'hero' | 'random'; count: number; halfAngle: number; radius: number; around?: 'boss' | 'hero'; rotate?: number }
  | { kind: 'cross'; length: number; halfWidth: number; rotate?: number };

/** Actions a BOSS's own move may run. The whitelist is closed on purpose: no action
 *  spawns ordinary enemies, so a BOSS move can never break R5 by dropping loot mobs. */
export const BOSS_ACTIONS = [
  'shapes', 'expandingRing', 'sequence', 'charge', 'volley', 'zones', 'helix', 'collapse', 'rearrange', 'beam', 'turrets',
] as const;
export type BossAction = (typeof BOSS_ACTIONS)[number];

/** One of a BOSS's own attacks. Every move warns, then resolves its action. */
export interface BossMoveDef {
  id: string;
  /** Short name for the codex and the death cause. */
  name: string;
  /** Overrides the BOSS's hazardDamage for this move. */
  damage?: number;
  /** Seconds the warning shows before it lands; never below MIN_WARNING. */
  warning: number;
  /** Seconds after it lands before the next move may begin. */
  cooldown: number;
  /** Optional action vocabulary; `shapes` is the default instant resolution. */
  action?: BossAction;
  /** Numeric action tuning, copied verbatim; every action reads only the keys it names. */
  params?: Readonly<Record<string, number>>;
  shapes: ShapeDef[];
}

/** The permanent sub-50% phase: one optional entry move, then a looping move list. */
export interface BossCriticalDef {
  /** HP share at or below which the phase flips once (R1). */
  threshold: number;
  /** Seconds the phase banner stays up. */
  notice: number;
  /** Moves fired once, in order, when the phase flips. */
  entry: BossMoveDef[];
  /** The looping move list after entry; data omits it to reuse the regular list (M1). */
  moves: BossMoveDef[];
}

/** The codex page of one BOSS: its hook, one line per move id and the critical change (plan KTD12). */
export interface BossCodexDef {
  /** The core mechanic in one sentence. */
  summary: string;
  /** One explanation for every move id any of its lists can fire. */
  moves: Readonly<Record<string, string>>;
  /** What changes below the threshold; the percentage is read from `critical.threshold`. */
  critical: string;
}

/** One floor's BOSS and its portal. */
export interface BossDef {
  /** Id of the layer it guards (see data/layers.json). */
  layer: string;
  id: string;
  name: string;
  /** The level the fight is balanced for; the hero's level scales its health. */
  level: number;
  hp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  /** Flat damage taken off every hit. */
  armor: number;
  /** What one warned attack deals when it lands. */
  hazardDamage: number;
  /** How far from the hero it appears, in world units. */
  spawnDistance: number;
  /** The share of the usual crowd that stays during the fight. */
  enemyCapFactor: number;
  /** Share of the missing health that comes back when the hero moves on to the next floor. */
  healShare: number;
  /** The crowd during the fight never exceeds this many. */
  enemyCapMax: number;
  portal: { appearAt: number; distance: number; radius: number };
  /** Its regular move loop. */
  moves: BossMoveDef[];
  /** The permanent below-50% phase. */
  critical: BossCriticalDef;
  /** The weakened version of this floor's attack that its elites carry; instant shapes only. */
  eliteMove: BossMoveDef;
  /** What the codex says about it; every move id must be explained. */
  codex: BossCodexDef;
}

/** Every cap the cut executor obeys (data/bosses.json cutMoves.caps). */
export interface CutCaps {
  shotsPerCast: number;
  shotsOnScreen: number;
  zonesPerCast: number;
  maxZoneSeconds: number;
  summonsPerCast: number;
  summonsOnScreen: number;
  summonSpeed: number;
  /** Total warned + persistent hazard area allowed on screen, in px². */
  hazardArea: number;
  /** Directions sampled around the hero by the safety check. */
  safeSamples: number;
  /** Seconds the cut track waits after a budget or safety rejection. */
  retryDelay: number;
  /** How many times in a row an own move may wait for a safe spot before it casts anyway. */
  ownMaxDefers: number;
}

/** How a cut card is drawn as a BOSS attack; every number is data. */
export interface CutMoveTuning {
  /** At most this many cut cards become BOSS moves. */
  maxCuts: number;
  /** How far from its centre scattered shapes may land. */
  scatter: number;
  lineHalfWidth: number;
  coneHalfAngle: number;
  /** Angle between neighbouring lines of a fan, in radians. */
  fanStep: number;
  /** Used when a card gives no radius or range. */
  defaultRadius: number;
  defaultRange: number;
  /** The longest a line may be. */
  lineMax: number;
  /** Each further card of the same behaviour is this much weaker, never below the floor. */
  decay: number;
  decayFloor: number;
  /** An aoe lasting at least this long becomes a persistent enemy zone. */
  persistThreshold: number;
  /** Seconds between damage ticks of a cut zone. */
  zoneTick: number;
  /** Speed of a cut-card dash, in px/s. */
  dashSpeed: number;
  /** Half-width of the dash corridor, in px. */
  dashHalfWidth: number;
  /** Radius of a cut-card projectile body, in px. */
  shotRadius: number;
  /** A cut-card shot always reaches at least this far, so it can hit a hero standing off. */
  minShotRange: number;
  /** A cut warning stops following the hero while walking out still leaves this many seconds spare. */
  aimLockMargin: number;
  /** Landing damage of a cut card that otherwise only weakens the hero. */
  debuffDamage: number;
  /** Extra BOSS health per cut card it carries, as a share of its health. */
  bossHpPerCut: number;
  caps: CutCaps;
}

/** Caps for the four hero debuff families (R10). */
export interface DebuffTuning {
  slowCap: number;
  vulnerableCap: number;
  attackSlowCap: number;
  /** Strongest inward pull applied to the hero, px/s. */
  pullCap: number;
  maxSeconds: number;
}

/** Conditions for the five trigger windows (R11). */
export interface TriggerTuning {
  stillSpeed: number;
  movingSpeed: number;
  maxPayouts: number;
}

/** Stats for BOSS-cut summons turned into destructible attachments (R12). */
export interface BossSummonTuning {
  hpByLayer: readonly number[];
  contactInterval: number;
  shotSpeed: number;
}

function positive(row: Record<string, unknown>, key: string, id: string): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${id}: ${key} must be > 0`);
  return v;
}

const SHAPE_KINDS = ['circles', 'line', 'fan', 'rays', 'refract', 'ring', 'cones', 'cross'];

/** Every numeric key an action may read from `params`, and the keys it must provide. */
const ACTION_PARAMS: Record<BossAction, readonly string[]> = {
  shapes: [],
  expandingRing: ['band', 'expand', 'gapStep', 'shrink', 'count', 'delay', 'twin'],
  sequence: ['legInterval', 'rewarn', 'currentOnly'],
  charge: ['distance', 'speed', 'halfWidth', 'stop', 'returnSpeed', 'segments'],
  volley: ['speed', 'flight', 'radius'],
  zones: ['duration', 'tickInterval'],
  helix: ['arms', 'angleStep', 'interval', 'duration', 'speed', 'radius'],
  collapse: ['pull', 'centerOffset', 'burstRadius'],
  rearrange: [
    'link', 'rotate', 'volleyWarning', 'volleyCount', 'volleyGap', 'volleySpeed', 'volleyRange', 'volleyRadius',
  ],
  beam: ['speed', 'duration'],
  turrets: ['hp', 'duration', 'fireGap', 'range'],
};
const ACTION_REQUIRED: Partial<Record<BossAction, readonly string[]>> = {
  expandingRing: ['band', 'expand'],
  charge: ['distance', 'speed', 'halfWidth', 'stop', 'returnSpeed'],
  volley: ['speed', 'flight', 'radius'],
  zones: ['duration', 'tickInterval'],
  helix: ['arms', 'angleStep', 'interval', 'duration', 'speed', 'radius'],
  collapse: ['pull', 'centerOffset', 'burstRadius'],
  rearrange: [
    'link', 'rotate', 'volleyWarning', 'volleyCount', 'volleyGap', 'volleySpeed', 'volleyRange', 'volleyRadius',
  ],
  beam: ['speed', 'duration'],
  turrets: ['hp', 'duration', 'fireGap', 'range'],
};
/** Dividers and loop steps that must be strictly positive so a move can never stall or spin. */
const ACTION_POSITIVE: Partial<Record<BossAction, readonly string[]>> = {
  expandingRing: ['band', 'expand'],
  charge: ['distance', 'speed'],
  volley: ['flight'],
  zones: ['duration', 'tickInterval'],
  helix: ['arms', 'angleStep', 'interval', 'duration', 'speed'],
  rearrange: ['link', 'volleyWarning', 'volleyCount', 'volleySpeed', 'volleyRange'],
  beam: ['speed', 'duration'],
  turrets: ['hp', 'duration', 'fireGap', 'range'],
};

/** Checks one move's action parameters: only known keys, all finite, every required key present. */
function readMoveParams(row: Record<string, unknown>, id: string, name: string, action: BossAction | undefined): void {
  const params = row.params;
  if (params === undefined) {
    if (action === 'sequence') throw new Error(`boss ${id}: move ${name} needs legInterval or rewarn`);
    if (action !== undefined && action !== 'shapes' && ACTION_REQUIRED[action]!.length > 0) {
      throw new Error(`boss ${id}: move ${name} needs params for ${action}`);
    }
    return;
  }
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw new Error(`boss ${id}: move ${name} params must be an object`);
  }
  const allowed = ACTION_PARAMS[action ?? 'shapes'];
  for (const [key, value] of Object.entries(params)) {
    if (!allowed.includes(key)) throw new Error(`boss ${id}: move ${name} has an unknown param ${key}`);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`boss ${id}: move ${name} param ${key} must be a finite number >= 0`);
    }
  }
  for (const key of ACTION_REQUIRED[action ?? 'shapes'] ?? []) {
    if (!(key in params)) throw new Error(`boss ${id}: move ${name} is missing param ${key}`);
  }
  for (const key of ACTION_POSITIVE[action ?? 'shapes'] ?? []) {
    if (key in params && !(Number((params as Record<string, unknown>)[key]) > 0)) {
      throw new Error(`boss ${id}: move ${name} param ${key} must be > 0`);
    }
  }
  if (action === 'sequence') {
    const legs = 'legInterval' in params, rewarn = 'rewarn' in params;
    if (legs === rewarn) throw new Error(`boss ${id}: move ${name} needs exactly one of legInterval and rewarn`);
    if (legs && !(Number(params.legInterval) > 0)) throw new Error(`boss ${id}: move ${name} legInterval must be > 0`);
    if (rewarn && !(Number(params.rewarn) > 0)) throw new Error(`boss ${id}: move ${name} rewarn must be > 0`);
  }
}

/** Checks a list of BOSS moves: every move warns long enough and uses only known shapes/actions. */
function readMoveList(raw: unknown, id: string, where: string, allowEmpty: boolean): BossMoveDef[] {
  if (!Array.isArray(raw)) throw new Error(`boss ${id}: ${where} is missing`);
  if (!allowEmpty && raw.length === 0) throw new Error(`boss ${id}: ${where} cannot be empty`);
  return raw.map(value => {
    const row = value as Record<string, unknown>, name = String(row.id);
    if (typeof row.warning !== 'number' || row.warning < MIN_WARNING) throw new Error(`boss ${id}: move ${name} must warn for at least ${MIN_WARNING} seconds`);
    if (typeof row.cooldown !== 'number' || row.cooldown <= 0) throw new Error(`boss ${id}: move ${name} needs a cooldown above 0`);
    if (typeof row.name !== 'string' || row.name.length === 0) throw new Error(`boss ${id}: move ${name} needs a name`);
    if (row.damage !== undefined && !(typeof row.damage === 'number' && row.damage > 0)) throw new Error(`boss ${id}: move ${name} damage must be > 0`);
    if (!Array.isArray(row.shapes) || row.shapes.length === 0) throw new Error(`boss ${id}: move ${name} has no shapes`);
    for (const shape of row.shapes) if (!SHAPE_KINDS.includes(String((shape as { kind?: unknown }).kind))) throw new Error(`boss ${id}: move ${name} has an unknown shape`);
    if (row.action !== undefined && !BOSS_ACTIONS.includes(row.action as BossAction)) throw new Error(`boss ${id}: move ${name} has an unknown action`);
    readMoveParams(row, id, name, row.action as BossAction | undefined);
    return row as unknown as BossMoveDef;
  });
}

/** Checks the codex block: a summary, a non-empty line for every move id, and the critical text. */
function readCodex(raw: unknown, id: string, moveIds: readonly string[]): BossCodexDef {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`boss ${id}: codex is missing`);
  const row = raw as Record<string, unknown>;
  if (typeof row.summary !== 'string' || row.summary.length === 0) throw new Error(`boss ${id}: codex.summary is missing`);
  if (typeof row.critical !== 'string' || row.critical.length === 0) throw new Error(`boss ${id}: codex.critical is missing`);
  if (typeof row.moves !== 'object' || row.moves === null || Array.isArray(row.moves)) throw new Error(`boss ${id}: codex.moves is missing`);
  const moves: Record<string, string> = {};
  for (const [moveId, text] of Object.entries(row.moves)) {
    if (typeof text !== 'string' || text.length === 0) throw new Error(`boss ${id}: codex.moves.${moveId} must be a non-empty string`);
    moves[moveId] = text;
  }
  for (const moveId of new Set(moveIds)) {
    if (!moves[moveId]) throw new Error(`boss ${id}: codex.moves is missing ${moveId}`);
  }
  return { summary: row.summary, moves, critical: row.critical };
}

/** Checks data/bosses.json and returns its rows. */
export function readBosses(raw: unknown): BossDef[] {
  const list = (raw as { bosses?: unknown }).bosses;
  if (!Array.isArray(list)) throw new Error('bosses needs a "bosses" list');
  return list.map(value => {
    const row = value as Record<string, unknown>;
    const id = String(row.id);
    if (typeof row.layer !== 'string' || typeof row.name !== 'string') throw new Error(`boss ${id}: layer and name are needed`);
    const portal = row.portal as Record<string, unknown> | undefined;
    if (!portal) throw new Error(`boss ${id}: portal is missing`);
    const moves = readMoveList(row.moves, id, 'moves', false);
    const criticalRaw = row.critical as Record<string, unknown> | undefined;
    if (!criticalRaw) throw new Error(`boss ${id}: critical phase is missing`);
    const threshold = positive(criticalRaw, 'threshold', `boss ${id}: critical`);
    if (threshold > 1) throw new Error(`boss ${id}: critical.threshold must be at most 1`);
    const entry = readMoveList(criticalRaw.entry ?? [], id, 'critical.entry', true);
    const criticalMoves = criticalRaw.moves === undefined
      ? moves
      : readMoveList(criticalRaw.moves, id, 'critical.moves', false);
    const eliteMove = readMoveList([row.eliteMove], id, 'eliteMove', false)[0]!;
    if (eliteMove.action !== undefined && eliteMove.action !== 'shapes') throw new Error(`boss ${id}: eliteMove must be instant shapes`);
    const codex = readCodex(row.codex, id, [
      ...moves.map(move => move.id),
      ...entry.map(move => move.id),
      ...criticalMoves.map(move => move.id),
    ]);
    return {
      layer: row.layer, id, name: row.name,
      level: positive(row, 'level', id), hp: positive(row, 'hp', id), speed: positive(row, 'speed', id), radius: positive(row, 'radius', id),
      contactDamage: positive(row, 'contactDamage', id), armor: positive(row, 'armor', id), hazardDamage: positive(row, 'hazardDamage', id),
      spawnDistance: positive(row, 'spawnDistance', id), enemyCapFactor: positive(row, 'enemyCapFactor', id), enemyCapMax: positive(row, 'enemyCapMax', id), healShare: positive(row, 'healShare', id),
      portal: { appearAt: positive(portal, 'appearAt', id), distance: positive(portal, 'distance', id), radius: positive(portal, 'radius', id) },
      moves,
      critical: {
        threshold,
        notice: positive(criticalRaw, 'notice', `boss ${id}: critical`),
        entry,
        moves: criticalMoves,
      },
      eliteMove,
      codex,
    };
  });
}

const CUT_KEYS = [
  'maxCuts', 'scatter', 'lineHalfWidth', 'coneHalfAngle', 'fanStep', 'defaultRadius', 'defaultRange', 'lineMax',
  'decay', 'decayFloor', 'persistThreshold', 'zoneTick', 'dashSpeed', 'dashHalfWidth', 'shotRadius',
  'minShotRange', 'aimLockMargin', 'debuffDamage', 'bossHpPerCut',
] as const;
const CAP_KEYS = [
  'shotsPerCast', 'shotsOnScreen', 'zonesPerCast', 'maxZoneSeconds', 'summonsPerCast', 'summonsOnScreen',
  'summonSpeed', 'hazardArea', 'safeSamples', 'retryDelay', 'ownMaxDefers',
] as const;

/** Checks the cut-card tuning block of data/bosses.json. */
export function readCutMoves(raw: unknown): CutMoveTuning {
  const row = (raw as { cutMoves?: Record<string, unknown> }).cutMoves;
  if (!row) throw new Error('bosses needs a "cutMoves" block');
  for (const key of CUT_KEYS) positive(row, key, 'cutMoves');
  const caps = row.caps as Record<string, unknown> | undefined;
  if (!caps) throw new Error('cutMoves needs a "caps" block');
  for (const key of CAP_KEYS) positive(caps, key, 'cutMoves.caps');
  if (row.maxCuts !== constants.cut.max_cuts_in_boss) {
    throw new Error(`cutMoves.maxCuts (${String(row.maxCuts)}) must equal cut.max_cuts_in_boss (${constants.cut.max_cuts_in_boss})`);
  }
  return row as unknown as CutMoveTuning;
}

/** Checks the debuff caps block of data/bosses.json. */
export function readDebuffTuning(raw: unknown): DebuffTuning {
  const row = (raw as { debuffs?: Record<string, unknown> }).debuffs;
  if (!row) throw new Error('bosses needs a "debuffs" block');
  return {
    slowCap: positive(row, 'slowCap', 'debuffs'),
    vulnerableCap: positive(row, 'vulnerableCap', 'debuffs'),
    attackSlowCap: positive(row, 'attackSlowCap', 'debuffs'),
    pullCap: positive(row, 'pullCap', 'debuffs'),
    maxSeconds: positive(row, 'maxSeconds', 'debuffs'),
  };
}

/** Checks the trigger-window tuning block of data/bosses.json. */
export function readTriggerTuning(raw: unknown): TriggerTuning {
  const row = (raw as { trigger?: Record<string, unknown> }).trigger;
  if (!row) throw new Error('bosses needs a "trigger" block');
  return {
    stillSpeed: positive(row, 'stillSpeed', 'trigger'),
    movingSpeed: positive(row, 'movingSpeed', 'trigger'),
    maxPayouts: positive(row, 'maxPayouts', 'trigger'),
  };
}

/** Checks the BOSS-cut summon tuning block of data/bosses.json. */
export function readBossSummonTuning(raw: unknown): BossSummonTuning {
  const row = (raw as { summons?: Record<string, unknown> }).summons;
  if (!row) throw new Error('bosses needs a "summons" block');
  const layers = row.hpByLayer;
  if (!Array.isArray(layers) || layers.length === 0) throw new Error('summons.hpByLayer must be a non-empty list');
  for (const value of layers) if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error('summons.hpByLayer entries must be > 0');
  return {
    hpByLayer: layers as number[],
    contactInterval: positive(row, 'contactInterval', 'summons'),
    shotSpeed: positive(row, 'shotSpeed', 'summons'),
  };
}

export const BOSSES: readonly BossDef[] = readBosses(bosses);
export const CUT_MOVES: CutMoveTuning = readCutMoves(bosses);
export const DEBUFF_TUNING: DebuffTuning = readDebuffTuning(bosses);
export const TRIGGER_TUNING: TriggerTuning = readTriggerTuning(bosses);
export const BOSS_SUMMON_TUNING: BossSummonTuning = readBossSummonTuning(bosses);
