// The battle's moving pieces and effects. They draw what they are told and hold
// no game rules.
export { cut, easeBack, easeOut, turn } from './cut';
export { makeBlades, makeBoss, makeHero, makePortal, type Blades, type Boss, type Hero, type HeroView, type Portal } from './figures';
export { makeHazards, type Hazards, type Warning } from './hazards';
export { makeBursts, type Bursts } from './bursts';
export { makeCamera, type Camera } from './camera';
export { makeAttacks, type Attacks } from './attacks';
export { makeElite, makeMerchant, makePickup, makeSummon, type EliteLook, type PickupKind, type Thing } from './things';
export { createFxStage, type FxStage } from './stage';
