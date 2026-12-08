// Summon engine public surface (plan U8–U12). Game layer and tests import from here.
export { classify, type SummonArchetype } from './archetypes';
export { damageSummon, queueSummonHit } from './damage';
export { summonRequests, type SummonOverrides, type SummonPoint } from './deploy';
export { ringPoints, spendSummonCredits, summonRoom } from './credits';
export { stepSummonsConsume, stepSummonsMove, stepSummonsProduce, summonDamage } from './engine';
export { reapSummons, splitOnExit } from './reap';
export { focusOf } from './focus';
