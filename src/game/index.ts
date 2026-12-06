// The game's rules: plain TypeScript with no browser in it (tsconfig.core.json
// holds that), so Vitest runs them in Node.
export { FIELD, newState, update, type Move, type State } from './world/state';
