import type {
  AiTuning, BossDef, BossScalingTuning, BossSummonTuning, BulletTuning, Card, Character, CombatTuning,
  CutMoveTuning, CutTuning, DebuffTuning, EnemyDef, EssenceTuning, FieldTuning, Layer, LootTuning,
  MerchantPriceTuning, OfferTuning, PickupTuning, School, SummonTuning, TriggerTuning, ZoneTuning,
} from '../../content';
import { makeRng, makeEvents, type Events } from '../../core';
import { compileStats, createPlayer, essenceStatModifiers, movePlayer, statsFromCharacter, type Move, type Player, type PlayerStats } from '../player';
import { buildCardStates, buildTrait, cardBonuses, currentBonuses, statModifiers, stepRunCards, type Behaviour, type Bonuses, type CardWorld, type Shot, type Point } from '../cards';
import { createClock, tickClock, type RunClock } from './clock';
import type { CardState } from '../cards/behaviour';
import { createEnemyRuntime, enemyTargetKind, nearestEnemy, cleanupDead, stepPendingSplits, stepSpawn, type EnemyRuntime, type KillEvent } from '../enemies/runtime';
import { stepEnemiesMoveOnly, materializeEnemyShots, type EnemyShot } from '../enemies/ai';
import { stepElitesConsume, stepElitesMove, stepElitesProduce, stepElitesSpawn } from '../enemies/elites';
import { rageMultipliers, isFrenzied } from '../layers/spawner';
import { fillField, launch, makeField, stepBullets, type Bullet, type Field } from '../combat/bullets';
import { materializeSpawns, type SpawnRequest } from '../combat/spawns';
import { reapZones, stepZones } from '../combat/zones';
import { applyPull, applyWarningPulls, heroAttackClockScale, heroMoveSpeed, tickDebuffs } from '../combat/debuffs';
import { stepDashes } from '../boss/dash';
import { stepTriggerWindows } from '../boss/windows';
import { purgeCasterArtifacts, stepHostileSummonsMove, syncHostileSummons } from '../summons/hostile';
import { hpReaction, shieldReaction } from '../combat/reactions';
import { bindSource, makeRecord, type DamageRecord } from '../combat/record';
import { EVT_BOSS_DEATH, EVT_DEFEAT, EVT_KILL } from '../combat/events';
import { createMerchantState, stepMerchant, type MerchantPlan, type MerchantState } from '../loot/merchant';
import { stepPickups } from '../loot/pickups';
import { createBossState, stepBossConsume, stepBossLifecycle, stepBossProduce, stepPortal, type BossState } from '../boss/fight';
import { collectContactHits, collectSummonContactHits, grantKillRewards, regenHero, resolveHeroStepHit, tickPassiveInvuln, tryRevive } from '../combat/hero';
import { reapSummons, spendSummonCredits, stepSummonsConsume, stepSummonsMove, stepSummonsProduce } from '../summons';
import type { ActiveZone, HeroDamageHook, HeroShieldHook, PendingHeroHit, PendingSummonHit, PickupInstance, RunTelemetry, SummonInstance } from './contracts';
import type { ActiveDebuff } from '../combat/debuffs';
import type { EnemyShotRequest } from '../enemies/ai';

/** The high-level scene inside a run; app owns title and modal navigation. */
export type RunPhase = 'field' | 'boss' | 'transition' | 'settlement';

/** Movement input shared by keyboard and pointer devices. */
export type InputState = Move;

/** Card bookkeeping shared by U5–U9. Owned cards occupy slots; sealed ones do not. */
export interface CardLoadout {
  owned: string[];
  sealed: string[];
  /** Cards removed for good at the stall: gone from the deck and never offered again (KTD2). */
  deleted: string[];
}

/** The single authoritative state of one run. */
export interface Run {
  readonly character: Character;
  readonly layers: readonly Layer[];
  /** The seed this run was created with, kept for the battle report (plan U7/KTD8). */
  readonly seed: number;
  readonly rng: () => number;
  readonly events: Events;
  clock: RunClock;
  phase: RunPhase;
  layerIndex: number;
  /** Clock time at which the current floor began; floor curves count from here. */
  layerStart: number;
  /** Secondary school rolled at run start (R5); null if school table was not supplied. */
  readonly subSchool: School | null;
  player: Player;
  cards: CardLoadout;
  /** Runtime states for every owned-unsealed card. Built by runtime.buildCardStates. */
  cardStates: CardState[];
  /** Stance stats before any card share; null when no card table was injected. */
  baseStats: PlayerStats | null;
  /** Summed passive bonuses, refreshed whenever the deck changes. */
  bonuses: Bonuses;
  /** Shots fired this step by card behaviours — combat consumes in stepRun Phase 4. */
  pendingShots: Shot[];
  /** Enemy runtime — lives here so stepRun can tick it alongside cards. */
  enemies: EnemyRuntime;
  /** Active summons deployed in the battle (U6/U10). */
  summons: SummonInstance[];
  /** Monotonic id source for summons landed by materializeSpawns (plan U8). */
  nextSummonId?: number;
  /** Monotonic id source for BOSS/elite casters whose artifacts must be purged (KTD10). */
  nextCasterId?: number;
  /** Highest incoming hit queued per summon this step; settled once in Phase 4 (plan U8). */
  summonHits?: PendingSummonHit[];
  /** Ground pickups (xp/gold/heal/magnet/bomb) (U2). */
  pickups: PickupInstance[];
  nextPickupId: number;
  /** Persistent area/wall zones (U4). */
  zones: ActiveZone[];
  /** Hero debuffs from cut cards; same family never stacks (R10). */
  debuffs: ActiveDebuff[];
  /** Gold payouts already granted by each trigger card this battle (R11 cap). */
  triggerPayouts: Record<string, number>;
  /** Enemy shots queued this step, landed in next Spawn (KTD10 request queue). */
  pendingEnemyShots: EnemyShotRequest[];
  /** Spawn requests queued this step, landed by materializeSpawns in Phase 1 (U4/KTD2). */
  pendingSpawns?: SpawnRequest[];
  /** Monotonic id source for materialized zones (U4). */
  nextZoneId?: number;
  /** Accumulated school essence from cuts and full-slot offers (U2). */
  essence: Record<string, number>;
  /** Per-card damage totals (effective, overkill, hits) for R19/R22. */
  damageRecord: DamageRecord;
  /** Telemetry for battle report and balance bot (R22). */
  telemetry: RunTelemetry;
  /** Highest queued incoming hit this step, resolved once in Phase 4. */
  pendingHeroHit: PendingHeroHit | null;
  /** True after the hero actually loses HP until card trait observes it. */
  tookDamageThisStep: boolean;
  /** Hook fired whenever the hero loses HP (used by w_retaliate). */
  onHeroHpDamage: HeroDamageHook | null;
  /** Hook fired whenever a hit eats into the hero's shield (used by p_shieldbreak, plan U5). */
  onHeroShieldDamage?: HeroShieldHook | null;
  /** Injected enemy defs table. Caller builds from content.ENEMIES. */
  readonly enemyDefs: readonly EnemyDef[];
  /** Play field dimensions (tuning-derived). */
  readonly fieldW: number;
  readonly fieldH: number;
  /** The main weapon stays fixed even after that card is sealed. */
  startingWeapon: string;
  /** The starting weapon's stance-trait wrapper, built once from Character.traitTuning (Area E U5). */
  readonly traitBehaviour: Behaviour | null;
  /** The floor's portal and BOSS fight. */
  boss: BossState;
  /** How the run ended; null while it goes on. */
  result: 'victory' | 'defeat' | null;
  /** The merchant's visit state and when he is due; no plan means he never comes. */
  merchant: MerchantState;
  readonly merchantPlan: MerchantPlan | null;
  /** Seconds of active play, read from the single clock. */
  readonly t: number;
  xp: number;
  level: number;
  gold: number;
  /** Sub-1 gold carried from the gold bonus, so +15% / +35% bonuses are not rounded away (KTD9). */
  goldFrac?: number;
  /** Kill gold banked from `loot.incomeByTime`, waiting for a kill to drop it. */
  goldBudget?: number;
  /** Run time the budget was last accrued up to (KTD1). */
  goldBudgetAt?: number;
  cuts: number;
  /** Card choices owed for killed timed elites; separate from level-ups (KTD8). */
  eliteRewards?: number;
  kills: number;
  /** Kills of the latest step only, for drawing; replaced every step. */
  killEvents: KillEvent[];
  /** Revive charges already spent this run (p_revive). */
  revivesUsed: number;
  /** Seconds accumulated toward the next passive invulnerability window (p_invuln). */
  invulnClock: number;
  /** Kills counted toward the next leftover summon and credits waiting for summon units. */
  leftoverKills: number;
  summonCredits: number;
  /** Injected tuning tables from data/constants.json. */
  readonly loot: LootTuning | null;
  readonly bulletTuning: BulletTuning | null;
  readonly combat: CombatTuning | null;
  readonly fieldTuning: FieldTuning | null;
  readonly offerTuning: OfferTuning | null;
  readonly cutTuning: CutTuning | null;
  readonly merchantPrices: MerchantPriceTuning | null;
  readonly ai: AiTuning | null;
  readonly bossScaling: BossScalingTuning | null;
  readonly summonTuning: SummonTuning | null;
  readonly pickupTuning: PickupTuning | null;
  readonly essenceTuning: EssenceTuning | null;
  readonly zoneTuning?: ZoneTuning | null;
  /** Hero debuff caps and durations for cut-card debuffs (R10). */
  readonly debuffTuning?: DebuffTuning | null;
  /** Thresholds for cut-card trigger windows (R11). */
  readonly triggerTuning?: TriggerTuning | null;
  /** Stats for destructible attachments summoned by cut cards (R12). */
  readonly bossSummonTuning?: BossSummonTuning | null;
  readonly xpExtrapolation: number;
  readonly maxLevelCap: number;
  /** Blades in the air. */
  bullets: Bullet[];
  /** Shots enemies fired, still flying. */
  enemyShots: EnemyShot[];
  /** Reused scratch space for finding enemies. */
  readonly field: Field;
  /** XP curve: [level, xpNeededForThatLevel], injected from content layer. */
  readonly xpCurve: readonly (readonly [number, number])[];
}

/** Values needed to start a deterministic run from validated content. */
export interface RunOptions {
  character: Character;
  layers: readonly Layer[];
  seed: number;
  /** XP lookup: return xp needed to reach level L. */
  xpCurve?: readonly (readonly [number, number])[];
  /** Event storage (defaults to a 256-slot ring buffer). */
  events?: Events;
  /** Pre-built card table — typically allCards() from content. */
  cards?: readonly Card[];
  /** Pre-built enemy table — typically ENEMIES from content. */
  enemies?: readonly EnemyDef[];
  /** All six schools so subSchool can be rolled deterministically (R5). */
  schools?: readonly School[];
  /** What kills drop. */
  loot?: LootTuning;
  /** How blades fly. */
  bullets?: BulletTuning;
  /** Combat constants from data/constants.json. */
  combat?: CombatTuning;
  /** Field and interaction distances. */
  fieldTuning?: FieldTuning;
  /** Level-up offer weights and fallback amounts. */
  offerTuning?: OfferTuning;
  /** Card sealing rewards and caps. */
  cutTuning?: CutTuning;
  /** Merchant pricing schedule. */
  merchantPrices?: MerchantPriceTuning;
  /** Enemy AI tuning ratios. */
  ai?: AiTuning;
  /** BOSS level correction and bounty scaling. */
  bossScaling?: BossScalingTuning;
  /** Summon limits and defaults. */
  summonTuning?: SummonTuning;
  /** Pickup drop chances and radii. */
  pickupTuning?: PickupTuning;
  /** School essence attribute scaling. */
  essenceTuning?: EssenceTuning;
  /** Persistent-zone cap (U4). */
  zoneTuning?: ZoneTuning;
  /** Hero debuff caps for cut-card debuffs. */
  debuffTuning?: DebuffTuning;
  /** Trigger-window thresholds. */
  triggerTuning?: TriggerTuning;
  /** Destructible attachment stats. */
  bossSummonTuning?: BossSummonTuning;
  xpExtrapolation?: number;
  maxLevelCap?: number;
  /** The BOSS table; a floor with no row has no portal. */
  bossDefs?: readonly BossDef[];
  /** How cut cards become BOSS attacks; absent means the BOSS uses only its own moves. */
  cutMoves?: CutMoveTuning;
  /** When the merchant visits; absent keeps him away. */
  merchantPlan?: MerchantPlan;
  /** Play field dimensions — falls back to fieldTuning when omitted. */
  fieldW?: number;
  fieldH?: number;
}

/** Creates level one at the world origin. Injects starting weapon + builds
 *  card/enemy states when caller supplies cards/enemies tables. */
export function createRun(options: RunOptions): Run {
  const rng = makeRng(options.seed);
  const subCandidates = options.schools?.filter(s => s !== options.character.school) ?? [];
  const subSchool = subCandidates.length > 0 ? subCandidates[Math.floor(rng() * subCandidates.length)]! : null;

  const run: Run = {
    character: options.character,
    layers: options.layers,
    seed: options.seed,
    rng,
    events: options.events ?? makeEvents(256),
    clock: createClock(),
    phase: 'field',
    layerIndex: 0,
    layerStart: 0,
    subSchool,
    player: createPlayer(options.character),
    cards: { owned: [], sealed: [], deleted: [] },
    cardStates: [],
    baseStats: statsFromCharacter(options.character, options.combat?.critFactor ?? options.bullets?.critBase ?? 1),
    bonuses: cardBonuses([], options.bullets?.cooldownCap),
    pendingShots: [],
    enemies: createEnemyRuntime(),
    summons: [],
    nextSummonId: 0,
    nextCasterId: 0,
    summonHits: [],
    pickups: [],
    nextPickupId: 1,
    zones: [],
    debuffs: [],
    triggerPayouts: {},
    pendingEnemyShots: [],
    pendingSpawns: [],
    nextZoneId: 0,
    essence: {},
    damageRecord: makeRecord(32),
    telemetry: {
      levelUps: 0,
      cutsHistory: [],
      layerStats: [{ layerIndex: 0, enteredAt: 0 }],
      damageTaken: 0,
      damageByKind: {},
      lastHitSource: null,
    },
    pendingHeroHit: null,
    tookDamageThisStep: false,
    onHeroHpDamage: hpReaction,
    onHeroShieldDamage: shieldReaction,
    enemyDefs: options.enemies ?? [],
    fieldW: options.fieldW ?? options.fieldTuning?.width ?? 1600,
    fieldH: options.fieldH ?? options.fieldTuning?.height ?? 900,
    startingWeapon: options.character.startingWeapon,
    // Built from the stance's injected tuning; partial test fixtures without a
    // trait simply fall back to the card template (no literals live here).
    traitBehaviour: options.character.trait && options.character.traitTuning
      ? buildTrait(options.character.trait, options.character.traitTuning)
      : null,
    boss: createBossState(options.bossDefs ?? [], options.cards ?? [], options.cutMoves ?? null),
    result: null,
    merchant: createMerchantState(),
    merchantPlan: options.merchantPlan ?? null,
    get t() { return this.clock.elapsed; },
    xp: 0,
    level: 1,
    gold: 0,
    cuts: 0,
    kills: 0,
    killEvents: [],
    revivesUsed: 0,
    invulnClock: 0,
    leftoverKills: 0,
    summonCredits: 0,
    xpCurve: options.xpCurve ?? [],
    loot: options.loot ?? null,
    bulletTuning: options.bullets ?? null,
    combat: options.combat ?? null,
    fieldTuning: options.fieldTuning ?? null,
    offerTuning: options.offerTuning ?? null,
    cutTuning: options.cutTuning ?? null,
    merchantPrices: options.merchantPrices ?? null,
    ai: options.ai ?? null,
    bossScaling: options.bossScaling ?? null,
    summonTuning: options.summonTuning ?? null,
    pickupTuning: options.pickupTuning ?? null,
    essenceTuning: options.essenceTuning ?? null,
    zoneTuning: options.zoneTuning ?? null,
    debuffTuning: options.debuffTuning ?? null,
    triggerTuning: options.triggerTuning ?? null,
    bossSummonTuning: options.bossSummonTuning ?? null,
    xpExtrapolation: options.xpExtrapolation ?? 1.3,
    maxLevelCap: options.maxLevelCap ?? 100,
    bullets: [],
    enemyShots: [],
    field: makeField(),
  };
  // Auto-inject starting weapon and build card states if caller passed cards.
  if (options.cards) {
    if (!run.cards.owned.includes(run.startingWeapon)) run.cards.owned.unshift(run.startingWeapon);
    run.cardStates = buildCardStates(run.cards.owned, options.cards);
    // Every state is bound to its card id, so attribution survives later list changes (plan U7/KTD7).
    for (const state of run.cardStates) bindSource(run.damageRecord, state.source, state.card.id);
    refreshRunStats(run);
  }
  return run;
}

const ESSENCE_SCHOOLS = new Set(['precision', 'barrage', 'melee', 'element', 'summon', 'guard']);

/** Which hero attribute each essence school feeds; the label comes from `data/ui_text.json`. */
const ESSENCE_STAT: Readonly<Record<string, string>> = {
  precision: 'critChance',
  barrage: 'cooldown',
  melee: 'radius',
  element: 'duration',
  summon: 'damage',
  guard: 'armor',
};

/** Functional/non-combat schools inherit the character's main school before crediting essence. */
function resolveEssenceSchool(run: Run, school: string): string {
  return ESSENCE_SCHOOLS.has(school) ? school : run.character.school;
}

/** What one unowned-card cut is worth before it happens (plan U4/KTD5). */
export interface EssencePreview {
  /** The school that actually receives the essence (functional maps to the main school). */
  school: string;
  /** Attribute key the essence feeds: critChance | cooldown | radius | duration | damage | armor. */
  stat: string;
  /** Raw increase before caps. */
  gain: number;
  /** Real increase after the shared caps (crit ≤ 100%, cooldown ≤ cooldownCap). */
  effective: number;
}

/**
 * The essence an unowned-card cut would grant, computed through the same
 * essence tuning and caps as `grantEssence`; pure, so the confirm dialog can
 * show exactly what the cut will change (plan U4/KTD5).
 */
export function essencePreview(run: Run, school: string, amount: number): EssencePreview {
  const resolved = resolveEssenceSchool(run, school);
  const tuning = run.essenceTuning;
  const stat = ESSENCE_STAT[resolved] ?? 'damage';
  let gain = 0;
  let effective = 0;
  if (tuning && Number.isFinite(amount) && amount > 0) {
    const current = currentBonuses(run);
    switch (resolved) {
      case 'precision': {
        gain = amount * tuning.precisionCritChance;
        effective = Math.min(1, current.critChance + gain) - current.critChance;
        break;
      }
      case 'barrage': {
        const cap = run.bulletTuning?.cooldownCap ?? 1;
        gain = amount * tuning.barrageCooldown;
        effective = Math.min(cap, current.cooldown + gain) - current.cooldown;
        break;
      }
      case 'melee': gain = amount * tuning.meleeRadius; effective = gain; break;
      case 'element': gain = amount * tuning.elementDuration; effective = gain; break;
      case 'summon': gain = amount * tuning.summonDamage; effective = gain; break;
      case 'guard': gain = amount * tuning.guardArmor; effective = gain; break;
      default: break;
    }
  }
  return { school: resolved, stat, gain, effective: Math.max(0, effective) };
}

/** Credits `amount` essence to `school` (mapping non-combat/functional to mainSchool) and refreshes stats. */
export function grantEssence(run: Run, school: string, amount: number): string {
  const resolved = resolveEssenceSchool(run, school);
  if (Number.isFinite(amount) && amount > 0) {
    run.essence[resolved] = (run.essence[resolved] ?? 0) + amount;
    refreshRunStats(run);
  }
  return resolved;
}

/**
 * Re-sums the passive loadout and rewrites the hero's stats. Called after a
 * card or essence is picked or levelled; the stance base is fixed for the whole run.
 */
export function refreshRunStats(run: Run): void {
  const base = run.baseStats;
  if (!base) return;
  const bonus = currentBonuses(run);
  const next = compileStats(base, statModifiers(bonus, base).concat(essenceStatModifiers(run.essence, run.essenceTuning)));
  const hpGain = Math.max(0, next.maxHp - run.player.maxHp);
  const shieldGain = Math.max(0, next.maxShield - run.player.maxShield);
  run.player.maxHp = next.maxHp;
  run.player.hp = Math.min(next.maxHp, run.player.hp + hpGain);
  run.player.armor = next.armor;
  run.player.speed = next.speed;
  run.player.maxShield = next.maxShield;
  run.player.shield = Math.min(next.maxShield, run.player.shield + shieldGain);
  run.player.dodge = next.dodge;
  run.bonuses = bonus;
}

/** How much XP is needed to reach the target level. */
export function xpFor(run: Run, level: number): number {
  if (level <= 1) return 0;
  if (run.xpCurve.length === 0) return 0;
  const row = run.xpCurve.find(([lv]) => lv === level);
  if (row) return row[1];
  const last = run.xpCurve[run.xpCurve.length - 1]!;
  const extra = level - last[0];
  return Math.round(last[1] * Math.pow(run.xpExtrapolation, extra));
}

/**
 * Adds XP to the run. Returns the number of level-ups that occurred.
 */
export function addXp(run: Run, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  run.xp += amount;
  let ups = 0;
  while (run.level < run.maxLevelCap && run.xp >= xpFor(run, run.level + 1)) {
    run.level += 1;
    ups += 1;
  }
  return ups;
}

/**
 * The single gold income path for ground pickups and economy cards (KTD2):
 * applies the greed bonus once and carries the sub-1 remainder in `run.goldFrac`,
 * so small bonuses accumulate instead of rounding every 1-gold grant away.
 * Cut rewards and BOSS bounties deliberately stay out (the greed card does not
 * affect them).
 */
export function grantGold(run: Run, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const total = (run.goldFrac ?? 0) + amount * (1 + run.bonuses.goldBonus);
  const whole = Math.floor(total + 1e-9);
  run.gold += whole;
  run.goldFrac = Math.max(0, total - whole);
}

/**
 * Advances one fixed simulation step in strict 5-phase order (KTD2):
 *   1. Spawn    (clock/regen, merchant, portal, enemy spawner)
 *   2. Move     (hero, enemies + enemy shots without mid-move damage)
 *   3. Produce  (grid fill, card shots, BOSS warnings)
 *   4. Consume  (bullets/area -> damageEnemy; contact + enemyShots + boss hazards -> resolveHeroStepHit)
 *   5. Cleanup + Record (cleanupDead, events, kill rewards, BOSS lifecycle, death/revive)
 */
export function stepRun(run: Run, move: Move, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (run.phase === 'settlement' || run.clock.paused) {
    run.player.vx = 0;
    run.player.vy = 0;
    return;
  }

  // 1. Spawn
  tickClock(run.clock, dt);
  run.player.safeFor = Math.max(0, run.player.safeFor - dt);
  regenHero(run, dt);
  tickPassiveInvuln(run, dt);
  if (run.merchantPlan) stepMerchant(run, run.merchant, run.merchantPlan, dt);
  stepPortal(run);
  if (run.enemyDefs.length > 0) {
    stepPendingSplits(run, dt);
    stepElitesSpawn(run, dt);
    stepSpawn(run.enemies, run, run.enemyDefs, run.fieldW, run.fieldH, dt);
  }
  // p_leftover credits become小鬼 before the queue lands, so they appear in this same step.
  spendSummonCredits(run);
  materializeSpawns(run);
  materializeEnemyShots(run);

  // 2. Move
  tickDebuffs(run, dt);
  movePlayer(run.player, move, dt, heroMoveSpeed(run) / (run.player.speed || 1));
  applyPull(run, dt);
  applyWarningPulls(run, dt);
  if (run.enemyDefs.length > 0) {
    stepEnemiesMoveOnly(run, dt);
    stepElitesMove(run, dt);
  }
  stepDashes(run, dt);
  stepSummonsMove(run, dt);
  stepHostileSummonsMove(run, dt);
  stepPickups(run, dt);

  // 3. Produce
  if (run.enemyDefs.length > 0) {
    fillField(run.field, run.enemies, run.player.x, run.player.y);
  }
  const world: CardWorld = {
    hero: {
      x: run.player.x,
      y: run.player.y,
      faceX: Math.cos(run.player.facing),
      faceY: Math.sin(run.player.facing),
    },
    nearest: (from: Point, range: number, pref, sector) => {
      const nearest = nearestEnemy(run.enemies, from, range, pref, sector);
      if (!nearest) return null;
      return { x: nearest.x, y: nearest.y, kind: enemyTargetKind(nearest) };
    },
    defaultSpread: run.bulletTuning?.spread,
    shoot: () => {}, // replaced by stepRunCards' captured closure
    zone: () => {}, // replaced by stepRunCards' captured closure
    summon: () => {}, // replaced by stepRunCards' captured closure
    summonRoom: () => 0,
    summonSeek: 0,
    hasTakenDamage: () => run.tookDamageThisStep,
    // Economy cards pay into the run through the shared income path (KTD2),
    // the same one a collected gold pickup takes.
    grantGold: amount => grantGold(run, amount),
    lastKills: () => run.killEvents.length,
    heroSpeed: () => Math.hypot(run.player.vx, run.player.vy),
    rng: run.rng,
  };
  stepRunCards(run, run.cardStates, world, dt, run.pendingShots);
  stepSummonsProduce(run, dt);
  // The single clearing point: every card has now observed this step's hit signal (plan U6/KTD6).
  run.tookDamageThisStep = false;
  stepElitesProduce(run, dt);
  stepBossProduce(run, dt);

  // 4. Consume
  if (run.enemyDefs.length > 0) {
    if (!run.bulletTuning) throw new Error('createRun needs `bullets` tuning when it has enemies');
    launch(run, run.field, run.pendingShots);
    stepBullets(run, run.field, run.bulletTuning, dt);
    stepZones(run, dt);
    collectContactHits(run);
    collectSummonContactHits(run);
  }
  stepSummonsConsume(run);
  stepElitesConsume(run, dt);
  stepBossConsume(run, dt);
  stepTriggerWindows(run, dt);
  resolveHeroStepHit(run);

  // 5. Cleanup + Record
  const layer = currentLayer(run);
  const rage = rageMultipliers(layer, layerTime(run));
  // Telemetry only: the field floor records that its rage phase has begun. The boss
  // floor never writes it, and a new floor starts its own record (plan U7/KTD8).
  if (run.phase === 'field' && isFrenzied(layer, layerTime(run))) {
    const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
    if (stat) stat.frenzied = true;
  }
  reapZones(run);
  cleanupDead(run.enemies, run.enemyDefs, layer.hpMultiplier * rage.hp, layer.damageMultiplier * rage.damage);
  for (const casterId of run.enemies.deadEliteCasters.splice(0)) purgeCasterArtifacts(run, casterId);
  // Attachments: body HP flows back to the summon, a dead body vanishes without rewards.
  syncHostileSummons(run);
  // Summon exits never count as kills or drop loot (plan U8/AE4); split children queue for next step.
  reapSummons(run);
  for (const k of run.enemies.killsThisStep) {
    run.events.push(k.isBoss ? EVT_BOSS_DEATH : EVT_KILL, k.x, k.y, 0);
  }
  grantKillRewards(run);
  stepBossLifecycle(run);
  run.killEvents = run.enemies.killsThisStep.slice();
  run.kills += run.killEvents.length;
  for (const kill of run.killEvents) if (kill.reward) run.eliteRewards = (run.eliteRewards ?? 0) + 1;
  run.enemies.killsThisStep.length = 0;

  if (run.player.hp <= 0 && (run.phase === 'field' || run.phase === 'boss')) {
    if (!tryRevive(run)) {
      run.phase = 'settlement';
      run.result = 'defeat';
      run.events.push(EVT_DEFEAT, run.player.x, run.player.y, run.level);
    }
  }
}

/** Seconds spent on the current floor. */
export function layerTime(run: Run): number {
  return run.t - run.layerStart;
}

/** The current floor; all runs are created with three validated layers. */
export function currentLayer(run: Run): Layer {
  return run.layers[run.layerIndex]!;
}
