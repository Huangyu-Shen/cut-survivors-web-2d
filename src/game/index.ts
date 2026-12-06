// The game's rules: plain TypeScript with no browser in it (tsconfig.core.json
// holds that), so Vitest runs them in Node.
export { FIELD, newState, update, type Move, type State } from './world/state';
export { ELITE, HIT_ELITE, HIT_KILL, HIT_NUMBER, createHorde, stepHorde, type Bullets, type Enemies, type Horde, type HordeCounts, type HordePart, type Pickups, type Warnings } from './world/horde';
