// The game's rules: plain TypeScript with no browser in it (tsconfig.core.json
// holds that), so Vitest runs them in Node.
export { createClock, tickClock, type RunClock } from './world/clock';
export { createRun, currentLayer, refreshRunStats, stepRun, xpFor, type CardLoadout, type InputState, type Run, type RunOptions, type RunPhase } from './world/run';
export { createPlayer, movePlayer, type Move, type Player } from './player';
export { createEnemyRuntime, nearestEnemy, spawnEnemy, placeEnemy, cleanupDead, stepSpawn, type EnemyInstance, type EnemyRuntime, type KillEvent } from './enemies/runtime';
export { applyShots } from './combat/routing';
export type { Bullet } from './combat/bullets';
export { stepEnemies, type EnemyShot } from './enemies/ai';
export { enemyContactDamage, grantKillRewards, healFromDamage, hurtHero, isInvulnerable, regenHero, tickPassiveInvuln, tryHurtHero, tryRevive, type HeroHit } from './combat/hero';
export { ELITE, HIT_ELITE, HIT_KILL, HIT_NUMBER, createHorde, stepHorde, type Bullets, type Enemies, type Horde, type HordeCounts, type HordeMove, type HordePart, type Pickups, type Warnings } from './world/horde';
export { buildOffers, type OfferChoice, type OfferConfig } from './cards/offers';
export { applyOffer } from './cards/apply';
export { remainingCuts, sealOwnedCard, sealUnownedCard, alreadySealed } from './cut/cut';
export { buildShelf, buyCard, buyHeal, cardPrice, healPrice, refreshPrice, refreshShelf, type MerchantPlan, type MerchantState } from './loot/merchant';
export { hasNextLayer } from './layers/transition';
export { bossDef, bossEnemy, type ActiveWarning, type BossState } from './boss/fight';
export { isInside, type HazardShapeData } from './combat/hazard';
