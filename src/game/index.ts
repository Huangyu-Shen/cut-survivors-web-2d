// The game's rules: plain TypeScript with no browser in it (tsconfig.core.json
// holds that), so Vitest runs them in Node.
export { createClock, tickClock, type RunClock } from './world/clock';
export { createRun, currentLayer, grantGold, refreshRunStats, stepRun, xpFor, type CardLoadout, type InputState, type Run, type RunOptions, type RunPhase } from './world/run';
export type { ActiveZone, CutHistoryEntry, DeathSource, HeroDamageHook, HeroShieldHook, LayerTelemetry, PendingHeroHit, PickupInstance, PickupKind, RunTelemetry, SummonInstance } from './world/contracts';
export { createPlayer, movePlayer, type Move, type Player } from './player';
export { createEnemyRuntime, enemyTargetKind, isAttachment, nearestEnemy, spawnEnemy, placeEnemy, cleanupDead, stepPendingSplits, stepSpawn, type EliteWarning, type EnemyInstance, type EnemyRuntime, type KillEvent, type PendingSplit } from './enemies/runtime';
export { spawnElite, stepElitesConsume, stepElitesMove, stepElitesProduce, stepElitesSpawn } from './enemies/elites';
export { damageEnemy } from './combat/routing';
export { enqueueSpawn, materializeSpawns, type SpawnOwner, type BulletSpawnRequest, type SpawnRequest, type ZoneSpawnRequest } from './combat/spawns';
export { blockEnemyShot, reapZones, stepZones } from './combat/zones';
export { hpReaction, shieldReaction, reactionOf, reactionShot, type ReactionKind } from './combat/reactions';
export type { Bullet } from './combat/bullets';
export { bindSource, makeRecord, recordHit, type DamageBarrel, type DamageRecord } from './combat/record';
export { damageBreakdown, type DamageBreakdown, type DamageBreakdownRow } from './combat/breakdown';
export { ALL_GAME_EVENTS, EVT_BLOCK, EVT_BOSS_DEATH, EVT_BOSS_PHASE, EVT_BOSS_WARN, EVT_BURST, EVT_CRIT, EVT_CUT, EVT_DEFEAT, EVT_DODGE, EVT_EXPLOSION, EVT_HAZARD_IMPACT, EVT_HERO_HURT, EVT_HIT, EVT_KILL, EVT_LEVEL_UP, EVT_MARK_BURST, EVT_MERCHANT_ARRIVE, EVT_PASTE, EVT_PICKUP, EVT_PULL, EVT_SHIELD_BREAK, EVT_SHOT, EVT_VICTORY, type GameEventId } from './combat/events';
export { stepEnemies, stepEnemiesMoveOnly, type EnemyShot } from './enemies/ai';
export { collectContactHits, enemyContactDamage, grantKillRewards, healFromDamage, hurtHero, isInvulnerable, queueHeroHit, regenHero, resolveHeroStepHit, tickPassiveInvuln, tryHurtHero, tryRevive, type HeroHit } from './combat/hero';
export { ELITE, HIT_ELITE, HIT_KILL, HIT_NUMBER, createHorde, stepHorde, type Bullets, type Enemies, type Horde, type HordeCounts, type HordeMove, type HordePart, type Pickups, type Warnings } from './world/horde';
export { buildOffers, type OfferChoice, type OfferConfig } from './cards/offers';
export {
  cardReadout, currentBonuses, shotDamage, PASSIVE_ROW_BONUS,
  READOUT_FIELD_COVERAGE, READOUT_INTERNAL_FIELDS, READOUT_METRIC_UNITS,
  type Bonuses, type CardReadout, type ReadoutMetric, type ReadoutUnit,
} from './cards';
export { applyOffer, type ComprehensionResult, type OfferResult } from './cards/apply';
export { alreadySealed, cutCandidate, finishChoice, pasteAffix, pasteTargets, undoPaste, type CutRefusal, type PasteRefusal, type PasteTarget } from './cut/cut';
export { buildShelf, buyCard, buyDelete, buyHeal, canDelete, cardPrice, carryMerchantToNextLayer, collectGroundXpForBoss, createMerchantState, curveValue, deleteCandidates, deletePrice, effectiveLevel, healPrice, isCardMaxed, pickupRadius, priceScale, priceScaleAt, refreshPrice, removeCard, rerollCost, refreshShelf, shelfBook, restockShelf, tidyShelf, spawnKillPickups, spawnPickup, stepPickups, type MerchantPlan, type MerchantState } from './loot';
export { hasNextLayer } from './layers/transition';
export { isFrenzied, timeAtTargetCap } from './layers/spawner';
export { baseDamageScale, baseScale, curveAt, difficultyScale, foeHp, readSignals, strainOf, moveDamageScale, stepDifficulty, type DifficultyPin, type DifficultyState, type Scale } from './difficulty';
export {
  classify as classifySummon, damageSummon, focusOf, queueSummonHit, reapSummons, spendSummonCredits,
  splitOnExit, stepSummonsConsume, stepSummonsMove, stepSummonsProduce, summonDamage, summonRoom, type SummonArchetype,
} from './summons';
export { bossDef, bossEnemy, dismissPortal, enterPortal, type ActiveWarning, type BossState } from './boss/fight';
export { buildCutActions, type CutAction, type CutCast } from './boss/cutmoves';
export { cutScale, settledDamage, settledDashWidth, settledSummonHp, type CutScale } from './boss/cut-math';
export type { ExpandingRingAction, HelixAction, OwnAction, RearrangeAction, SequenceAction } from './boss/actions';
export { isInside, type HazardShapeData } from './combat/hazard';
export type { ActiveDebuff, DebuffKind } from './combat/debuffs';
