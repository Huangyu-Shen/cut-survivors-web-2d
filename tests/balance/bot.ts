// A scripted player for whole-run balance checks (plan U23): backs away from the crowd,
// sidesteps announced attacks, takes the best card at each level-up, walks into the portal
// when it opens. It uses only the rules (no browser), at the fixed step the game runs at.
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, ESSENCE_TUNING, FIELD_TUNING, LAYERS, LOOT, MAIN_ATTACK_GUARANTEE_LEVEL, MAX_LEVEL_CAP,
  MERCHANT_PRICES, OFFER_TUNING, PICKUP_TUNING, SCHOOLS, SLOT_CAPS, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE,
  XP_EXTRAPOLATION, ZONE_TUNING, allCards, type Card,
} from '../../src/content';
import { applyOffer, buildOffers, createRun, enterPortal, isInside, stepRun, type Run } from '../../src/game';

const STEP = 1 / 60;
const CARDS = allCards();

export interface BotOptions {
  seed: number;
  character?: string;
  /** Seconds of play after which the run is called over. */
  limit?: number;
  /** Stand still the whole run (the test of "doing nothing loses"). */
  stationary?: boolean;
}

export interface BotReport {
  seed: number;
  result: 'victory' | 'defeat' | 'timeout';
  /** Seconds of play when it ended. */
  t: number;
  floor: number;
  level: number;
  kills: number;
  cards: string[];
  /** Seconds the BOSS fight lasted on each floor it was reached. */
  bossSeconds: number[];
  /** Where the hero died: 'field' or 'boss', null if not dead. */
  diedIn: string | null;
}

/** How much a card offer is worth to the bot: upgrades of what it holds first, then attacks, then support. */
function worth(run: Run, card: Card, isUpgrade: boolean): number {
  if (isUpgrade) return card.slot === 'attack' ? 4 : 3;
  return card.slot === 'attack' ? 2 : 1;
}

function pickOffer(run: Run): void {
  const choices = buildOffers(run, { slotCaps: SLOT_CAPS, mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL, mainSchool: run.character.school, tuning: OFFER_TUNING }, run.rng, CARDS);
  let best = choices[0]!, bestScore = -1;
  for (const c of choices) {
    const score = c.kind === 'card' ? worth(run, c.card, c.isUpgrade) : 0;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  applyOffer(run, best, CARDS);
}

/** The way to walk this step, as a vector: away from the crowd and out of announced attacks, toward the portal. */
function steer(run: Run): { x: number; y: number } {
  const p = run.player;
  let x = 0, y = 0;
  for (const e of run.enemies.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 > 0 && d2 < 300 * 300) { const k = 1 / d2; x += dx * k * 4e4; y += dy * k * 4e4; }
  }
  for (const s of run.enemyShots) {
    const dx = p.x - s.x, dy = p.y - s.y, d2 = dx * dx + dy * dy;
    if (d2 > 0 && d2 < 160 * 160) { x += (dx / Math.sqrt(d2)) * 3; y += (dy / Math.sqrt(d2)) * 3; }
  }
  for (const w of run.boss.warnings) {
    for (const h of w.hazards) {
      if (!isInside(h, p.x, p.y)) continue;
      const cx = 'cx' in h ? h.cx : (h.x1 + h.x2) / 2, cy = 'cy' in h ? h.cy : (h.y1 + h.y2) / 2;
      const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1;
      x += (dx / d) * 6; y += (dy / d) * 6;
    }
  }
  const portal = run.boss.portal;
  if (portal && run.phase === 'field') {
    const dx = portal.x - p.x, dy = portal.y - p.y, d = Math.hypot(dx, dy) || 1;
    x += (dx / d) * 12; y += (dy / d) * 12;
  } else if (run.pickups.length > 0) {
    let best = run.pickups[0]!, bestD2 = Infinity;
    for (const pk of run.pickups) {
      const dx = pk.x - p.x, dy = pk.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = pk; }
    }
    const d = Math.sqrt(bestD2) || 1;
    x += ((best.x - p.x) / d) * 2.5; y += ((best.y - p.y) / d) * 2.5;
  }
  return { x, y };
}

/** Plays one whole run and reports how it went. */
export function playRun(options: BotOptions): BotReport {
  const character = CHARACTERS.find(c => c.id === options.character) ?? CHARACTERS[0]!;
  const run = createRun({
    character, layers: LAYERS, seed: options.seed, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    schools: SCHOOLS, bossDefs: BOSSES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING,
    fieldTuning: FIELD_TUNING, offerTuning: OFFER_TUNING, cutTuning: CUT_TUNING, merchantPrices: MERCHANT_PRICES,
    ai: AI_TUNING, bossScaling: BOSS_SCALING, summonTuning: SUMMON_TUNING, pickupTuning: PICKUP_TUNING,
    essenceTuning: ESSENCE_TUNING, zoneTuning: ZONE_TUNING, xpExtrapolation: XP_EXTRAPOLATION, maxLevelCap: MAX_LEVEL_CAP, cutMoves: CUT_MOVES,
    debuffTuning: DEBUFF_TUNING, triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  const limit = options.limit ?? 40 * 60;
  const bossSeconds: number[] = [];
  let handled = run.level, bossStart = -1, lastDir = { x: 0, y: 0 }, tick = 0;
  while (!run.result && run.t < limit) {
    if (tick++ % 6 === 0) { const v = steer(run), n = Math.hypot(v.x, v.y); lastDir = n > 1e-6 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 0 }; }
    const dir = options.stationary ? { x: 0, y: 0 } : lastDir;
    const wasBoss = run.phase === 'boss';
    stepRun(run, dir, STEP);
    if (run.boss.portalPrompt) enterPortal(run);
    run.events.clear();
    if (!wasBoss && run.phase === 'boss') bossStart = run.t;
    if (wasBoss && run.phase !== 'boss' && bossStart >= 0) { bossSeconds.push(run.t - bossStart); bossStart = -1; }
    while (run.level > handled) { pickOffer(run); handled += 1; }
  }
  if (bossStart >= 0 && run.phase === 'boss') bossSeconds.push(run.t - bossStart);
  return {
    seed: options.seed,
    result: run.result ?? 'timeout',
    t: run.t, floor: run.layerIndex + 1, level: run.level, kills: run.kills,
    cards: run.cardStates.map(s => `${s.card.id}:${s.level + 1}`),
    bossSeconds,
    diedIn: run.result === 'defeat' ? (bossStart >= 0 ? 'boss' : 'field') : null,
  };
}
