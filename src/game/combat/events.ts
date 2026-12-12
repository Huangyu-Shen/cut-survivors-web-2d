// Canonical event IDs pushed to `run.events` so render and audio stay decoupled from game rules.

export const EVT_HIT = 1;
export const EVT_CRIT = 2;
export const EVT_KILL = 3;
export const EVT_BLOCK = 4;
export const EVT_SHIELD_BREAK = 5;
export const EVT_DODGE = 6;
export const EVT_HERO_HURT = 7;
export const EVT_PICKUP = 8;
export const EVT_LEVEL_UP = 9;
export const EVT_BOSS_WARN = 10;
export const EVT_HAZARD_IMPACT = 11;
export const EVT_BOSS_PHASE = 12;
export const EVT_BOSS_DEATH = 13;
export const EVT_MERCHANT_ARRIVE = 14;
export const EVT_EXPLOSION = 15;
export const EVT_SHOT = 16;
export const EVT_PULL = 17;
export const EVT_CUT = 18;
export const EVT_VICTORY = 19;
export const EVT_DEFEAT = 20;
/** A hero shot burst (fireball): value is the burst radius in world units. */
export const EVT_BURST = 21;
/** A verdict mark reaching its full stack: value is the burst damage. */
export const EVT_MARK_BURST = 22;
/** An affix was pasted onto a card (not on undo); value is the card's index among the held cards. */
export const EVT_PASTE = 23;

export const ALL_GAME_EVENTS = [
  EVT_HIT,
  EVT_CRIT,
  EVT_KILL,
  EVT_BLOCK,
  EVT_SHIELD_BREAK,
  EVT_DODGE,
  EVT_HERO_HURT,
  EVT_PICKUP,
  EVT_LEVEL_UP,
  EVT_BOSS_WARN,
  EVT_HAZARD_IMPACT,
  EVT_BOSS_PHASE,
  EVT_BOSS_DEATH,
  EVT_MERCHANT_ARRIVE,
  EVT_EXPLOSION,
  EVT_SHOT,
  EVT_PULL,
  EVT_CUT,
  EVT_VICTORY,
  EVT_DEFEAT,
  EVT_BURST,
  EVT_MARK_BURST,
  EVT_PASTE,
] as const;

export type GameEventId = (typeof ALL_GAME_EVENTS)[number];
