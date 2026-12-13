// A scripted player for whole-run balance checks (Area E plan U1/U2/U3). It is
// not a second rule set: it builds the exact same run config as the app
// (`buildRunConfig`), shops through the same merchant primitives, and cuts
// through the same cut primitives. It backs away from the crowd, sidesteps
// announced attacks, walks into the portal, and answers level-ups.
import {
  MAIN_ATTACK_GUARANTEE_LEVEL, MERCHANT_PRICES, OFFER_TUNING, REFRESH_PRICES, SLOT_CAPS,
  allCards, characterById, type Card,
} from '../../src/content';
import {
  EVT_CUT, alreadySealed, applyOffer, buildOffers, buildShelf, buyCard, buyDelete, buyHeal, cardPrice, createRun,
  damageBreakdown, deletePrice, enterPortal, healPrice, isInside, priceScale, refreshPrice, refreshShelf, rerollCost,
  cutCandidate, finishChoice, pasteAffix, pasteTargets, shelfBook, stepRun, restockShelf, type HazardShapeData, type OfferChoice, type Run,
} from '../../src/game';
import { slotFull } from '../../src/game/cards/pool';
import { buildRunConfig } from '../../src/app/run-config';
import { MAX_LEVEL_REROLLS, NEVER_SHOP, OFFER_HEAL_BELOW, SMART_SHOP, type ShopPolicy } from './policy';

const STEP = 1 / 60;
const CARDS = allCards();

export interface BotOptions {
  seed: number;
  /** Stance id; defaults to 追锋. */
  character?: string;
  /** Preferred main school for offers; defaults to the stance's own school. */
  mainSchool?: string;
  /** Seconds of play after which the run is called over. */
  limit?: number;
  /** Stand still the whole run (the test of "doing nothing loses"). */
  stationary?: boolean;
  /** Cut a non-main unowned offer when a scissors charge is left. */
  cutPolicy?: 'smart' | 'never';
  /** Buy, refresh and heal at the merchant. */
  shopPolicy?: 'smart' | 'never';
  /** Hold the hidden difficulty adjustment at one end instead of letting it follow the bot. */
  difficultyPin?: 'ease' | 'push' | 'base';
}

/** One BOSS fight observed in the run. */
export interface BossFightRecord {
  floor: number;
  /** BOSS id, or null when the floor has no BOSS row. */
  boss: string | null;
  seconds: number;
  /** False when the hero fell inside the fight or the run timed out. */
  cleared: boolean;
}

/** One floor's split between field time and BOSS time. */
export interface LayerRecord {
  floor: number;
  field: number;
  boss: number | null;
  cleared: boolean;
  frenzied: boolean;
}

/** What the bot did at the merchant. */
export interface MerchantRecord {
  arrivals: number;
  purchases: number;
  refreshes: number;
  heals: number;
  goldSpent: number;
  /** Cumulative income (purse + shop + reroll spending) at the end of each
   *  arrived visit (KTD9): G5's early-buying floor reads the first two. */
  visitIncome: number[];
  /** Visits that ended with nothing left on the shelf worth owning. */
  soldOut: number;
  /** Paid card removals this run (never counted as purchases). */
  deletes: number;
}

/** The v2 run report the gates and the report read (plan U1/U4). */
export interface BotReport {
  version: 2;
  seed: number;
  stance: string;
  mainSchool: string;
  subSchool: string | null;
  result: 'victory' | 'defeat' | 'timeout';
  /** Seconds of play when it ended. */
  t: number;
  /** Floor at the end of the run. */
  floor: number;
  /** Floor on which the hero fell, or null. */
  diedFloor: number | null;
  /** The phase the hero was in when the fall happened. */
  diedPhase: 'field' | 'boss' | null;
  level: number;
  kills: number;
  gold: number;
  /** Total gold earned this run: the purse plus everything spent (KTD5 leftover observation). */
  earned: number;
  damageTaken: number;
  /** Any floor entered its rage phase. */
  frenzied: boolean;
  /** True when the hero reached floor 2 or further. */
  cards: string[];
  bossFights: BossFightRecord[];
  layerSeconds: LayerRecord[];
  merchant: MerchantRecord;
  /** Cuts recorded by the game's own telemetry. */
  cuts: number;
  /** Cuts this bot issued (must equal `cuts`; G6). */
  cutEvents: number;
  /** Largest share of max HP lost in one step inside a BOSS fight. */
  bossMaxStepLoss: number;
  /** Gold left at the end of each floor passed, in order. */
  goldAtLayerEnd: number[];
  /** Effective damage per card id over the whole run. */
  damage: Record<string, number>;
  /** Damage taken by source kind (enemy_shot, boss_hazard, ...). */
  damageByKind: Record<string, number>;
  /** Per floor: hit points lost in the first, middle and last third of the field time, as a share of max HP. */
  fieldDamageThirds: { floor: number; thirds: [number, number, number] }[];
  /** Gold earned per minute on the third floor, or null when the run never got there. */
  lateGoldPerMinute: number | null;
}

/** A point-in-time summary of one run, used by the probes. */
export interface RunSample {
  totalDamage: number;
  cardDamage: number;
  kills: number;
  gold: number;
  damageTaken: number;
  hpEnd: number;
  /** Survival probes only: healing minus damage over the window. */
  hpNet?: number;
  maxHp?: number;
}

/** The quickest way out of a hazard that already covers the hero, or null when safe.
 *  A straight push away from a shape's centre fails on lines and crosses that are
 *  centred on the hero itself, so each shape answers with its own nearest exit.
 *  `noInward` forbids ducking inside a sword ring: a ring centred on a BOSS has
 *  its safe hole inside the BOSS body, where contact damage is worse than the ring. */
export function hazardEscape(
  h: HazardShapeData, px: number, py: number, noInward = false,
): { x: number; y: number } | null {
  switch (h.shape) {
    case 'circle': {
      const dx = px - h.cx, dy = py - h.cy, d = Math.hypot(dx, dy) || 1;
      // Leave a zone just before it becomes lethal, not after it starts ticking.
      if (d > h.radius + 24) return null;
      return { x: dx / d, y: dy / d };
    }
    case 'ring': {
      if (!isInside(h, px, py)) return null;
      const dx = px - h.cx, dy = py - h.cy, d = Math.hypot(dx, dy) || 1;
      const inward = d - h.innerRadius, outward = h.outerRadius - d;
      return inward < outward ? { x: -dx / d, y: -dy / d } : { x: dx / d, y: dy / d };
    }
    case 'swordRing': {
      if (!isInside(h, px, py)) return null;
      const dx = px - h.cx, dy = py - h.cy, d = Math.hypot(dx, dy) || 1;
      const theta = Math.atan2(dy, dx);
      let best = Infinity;
      for (let i = 0; i < h.gaps; i++) {
        const center = h.gapOffset + (2 * Math.PI * i) / h.gaps;
        let delta = theta - center;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        if (Math.abs(delta) < Math.abs(best)) best = delta;
      }
      // Duck inside when that is shorter than rotating to the nearest gap —
      // unless the hole is the BOSS body, where contact ticks are worse.
      if (!noInward && d - h.innerRadius <= Math.abs(best) * d) return { x: -dx / d, y: -dy / d };
      const sign = best >= 0 ? -1 : 1;
      return { x: (-dy / d) * sign, y: (dx / d) * sign };
    }
    case 'line': {
      const ax = h.x2 - h.x1, ay = h.y2 - h.y1, len2 = ax * ax + ay * ay;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - h.x1) * ax + (py - h.y1) * ay) / len2));
      let dx = px - (h.x1 + t * ax), dy = py - (h.y1 + t * ay);
      const d = Math.hypot(dx, dy);
      // A line warning lands where the hero stands. Step off during the
      // warning, not after it already covers the hero.
      if (d > h.halfWidth + 60) return null;
      if (d < 1e-6) {
        // Exactly on the centreline: leave along the segment normal.
        const n = Math.hypot(ax, ay) || 1;
        dx = -ay / n; dy = ax / n;
      } else {
        dx /= d; dy /= d;
      }
      return { x: dx, y: dy };
    }
    case 'cone': {
      if (!isInside(h, px, py)) return null;
      const dx = px - h.cx, dy = py - h.cy, d = Math.hypot(dx, dy) || 1;
      let delta = Math.atan2(dy, dx) - h.angle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const sign = delta >= 0 ? 1 : -1;
      const outward = d > h.radius * 0.8 ? 0.8 : 0.2;
      return { x: (-dy / d) * sign + (dx / d) * outward, y: (dx / d) * sign + (dy / d) * outward };
    }
  }
}

/** The way to walk this step, as a vector: away from the nearest crowd, out of attacks, toward gems, the merchant or the portal. */
export function steer(run: Run): { x: number; y: number } {
  const p = run.player;
  let x = 0, y = 0;
  // Only the closest few bodies push: summing a 2000-strong ring pins the bot
  // in place, but ignoring them loses the kite. Four close bodies restore the
  // old per-enemy weight without the crowd-wide deadlock.
  let nearest: { dx: number; dy: number; d2: number }[] = [];
  const inBoss = run.phase === 'boss';
  for (const e of run.enemies.enemies) {
    if (inBoss && e.boss === true) continue; // held at working distance separately
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
    const reach = inBoss ? 170 : 300;
    if (d2 <= 0 || d2 > reach * reach) continue;
    if (nearest.length < 4) {
      nearest.push({ dx, dy, d2 });
      nearest.sort((a, b) => a.d2 - b.d2);
    } else if (d2 < nearest[3]!.d2) {
      nearest[3] = { dx, dy, d2 };
      nearest.sort((a, b) => a.d2 - b.d2);
    }
  }
  for (const e of nearest) {
    const weight = Math.min(inBoss ? 10 : 40, 4e4 / e.d2);
    const d = Math.sqrt(e.d2);
    x += (e.dx / d) * weight; y += (e.dy / d) * weight;
  }
  if (nearest.length > 0) {
    // A straight retreat leaves every gem behind; a real kite slides around the
    // front, so add a fixed counter-clockwise tangent over the nearest body.
    const e = nearest[0]!, d = Math.sqrt(e.d2);
    const swing = inBoss ? 6 : 15;
    x += (-e.dy / d) * swing; y += (e.dx / d) * swing;
  }
  // In a BOSS fight, hold a working distance from the BOSS itself: a melee or
  // aura build must stay inside its own range, and running from the BOSS is
  // what turned some clears into eight-minute whittles.
  const bossEntity = inBoss ? run.enemies.enemies.find(e => e.boss === true) : undefined;
  if (bossEntity) {
    const dx = bossEntity.x - p.x, dy = bossEntity.y - p.y, d = Math.hypot(dx, dy) || 1;
    // The return pull has to out-muscle the crowd's outward push or a melee
    // build drifts to body+120 and never lands a hit; the outward cap stays
    // lower than a hazard escape so warnings still win.
    const target = bossEntity.radius + 48;
    const weight = Math.max(-50, Math.min(60, (d - target) * 3));
    if (weight !== 0) { x += (dx / d) * weight; y += (dy / d) * weight; }
  }
  for (const s of run.enemyShots) {
    // Sidestep the projectile's line instead of backing away from its muzzle:
    // a shot that is already heading at the hero is beaten by a perpendicular
    // step, and a shot flying past is ignored.
    const n = Math.hypot(s.dx, s.dy) || 1;
    const vx = s.dx / n, vy = s.dy / n;
    const rx = p.x - s.x, ry = p.y - s.y;
    const along = rx * vx + ry * vy;
    if (along <= 0 || along > 260) continue;
    const cross = rx * vy - ry * vx;
    if (Math.abs(cross) > 44) continue;
    // Move away from the shot's centreline: the sign of the cross product
    // tells which side of the line the hero is on.
    const sign = cross >= 0 ? -1 : 1;
    const urgency = along < 80 ? 26 : 14;
    x += -vy * sign * urgency;
    y += vx * sign * urgency;
  }
  const escape = (h: HazardShapeData, weight: number, noInward = false): void => {
    const e = hazardEscape(h, p.x, p.y, noInward);
    if (e) { x += e.x * weight; y += e.y * weight; }
  };
  for (const w of run.boss.warnings) {
    if (w.lethal === false) continue;
    for (const h of w.hazards) escape(h, 60, bossEntity !== undefined);
  }
  // Live own moves: walk into a closing ring's gap, and stay ahead of a turning beam.
  for (const act of run.boss.actives ?? []) {
    if (act.kind === 'expandingRing') {
      const dx = p.x - act.cx, dy = p.y - act.cy, d = Math.hypot(dx, dy) || 1;
      escape({
        shape: 'swordRing', cx: act.cx, cy: act.cy, innerRadius: 0, outerRadius: d + act.band,
        gaps: act.gaps, gapWidth: act.gapWidth * 0.8, gapOffset: act.gapOffset,
      }, 60, true);
    } else if (act.kind === 'beam') {
      const dx = p.x - act.origin.x, dy = p.y - act.origin.y, d = Math.hypot(dx, dy) || 1;
      const turn = Math.sign(act.speed) || 1;
      const raw = Math.atan2(dy, dx) - (act.start + act.speed * act.elapsed);
      const ahead = Math.atan2(Math.sin(raw), Math.cos(raw)) * turn;
      if (d <= act.length && ahead > -0.2 && ahead < 0.8) {
        x += ((-dy / d) * turn - (dx / d) * 0.3) * 60;
        y += ((dx / d) * turn - (dy / d) * 0.3) * 60;
      }
    }
  }
  for (const w of run.enemies.eliteWarnings) {
    if (w.lethal === false) continue;
    for (const h of w.hazards) escape(h, 50);
  }
  for (const zone of run.zones) {
    if (zone.fromEnemy && zone.damage > 0) {
      escape({ shape: 'circle', cx: zone.x, cy: zone.y, radius: zone.radius }, 36);
    }
  }
  for (const dash of run.boss.dashes ?? []) {
    escape({
      shape: 'line', x1: dash.startX, y1: dash.startY,
      x2: dash.startX + dash.dirX * dash.distance, y2: dash.startY + dash.dirY * dash.distance,
      halfWidth: Math.max(dash.halfWidth, dash.body.radius),
    }, 60);
  }
  const merchant = run.merchant;
  if (merchant.phase === 'present') {
    const dx = merchant.x - p.x, dy = merchant.y - p.y, d = Math.hypot(dx, dy) || 1;
    x += (dx / d) * 10; y += (dy / d) * 10;
  }
  const portal = run.boss.portal;
  if (portal && run.phase === 'field') {
    const dx = portal.x - p.x, dy = portal.y - p.y, d = Math.hypot(dx, dy) || 1;
    x += (dx / d) * 12; y += (dy / d) * 12;
  } else if (run.pickups.length > 0) {
    const nearestEnemy = nearest.length > 0 ? Math.sqrt(nearest[0]!.d2) : Infinity;
    let best = run.pickups[0]!, bestD2 = Infinity;
    for (const pk of run.pickups) {
      const dx = pk.x - p.x, dy = pk.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = pk; }
    }
    const d = Math.sqrt(bestD2) || 1;
    // Gems carry the level curve and the purse, but only when there is air:
    // a real player kites first and scoops the trail once the front is clear.
    const gemWeight = nearestEnemy > 140 ? 10 : 3;
    x += ((best.x - p.x) / d) * gemWeight; y += ((best.y - p.y) / d) * gemWeight;
  }
  return { x, y };
}

/** True when the run already holds this card (starting weapon counts). */
function owns(run: Run, cardId: string): boolean {
  return run.cards.owned.includes(cardId) || run.startingWeapon === cardId;
}

/** Is the card already at its last level? */
function maxed(run: Run, card: Card): boolean {
  const state = run.cardStates.find(s => s.card.id === card.id);
  return state !== undefined && state.level >= card.levels.length - 1;
}

/**
 * 牌组里贡献最低的一张（起手武器除外）。probe 的 strength/dominance 要整轮审计才
 * 拿得到，商店循环里跑不了，所以用本局伤害记录当同一信号的即时版；这里不写死任何卡 ID。
 */
function weakestCard(run: Run): string | null {
  let worst: { id: string; damage: number; level: number } | null = null;
  for (const state of run.cardStates) {
    if (state.card.id === run.startingWeapon) continue;
    const damage = run.damageRecord.effective[state.source] ?? 0;
    if (!worst || damage < worst.damage || (damage === worst.damage && state.level < worst.level)) {
      worst = { id: state.card.id, damage, level: state.level };
    }
  }
  return worst?.id ?? null;
}

/** What one offer is worth to the bot under the chosen main school. */
function offerWorth(run: Run, choice: OfferChoice, mainSchool: string): number {
  if (choice.kind !== 'card') {
    if (choice.kind === 'heal') return run.player.hp < run.player.maxHp * OFFER_HEAL_BELOW ? 6 : 0.5;
    return 1;
  }
  const owned = owns(run, choice.card.id);
  const main = choice.card.school === mainSchool;
  if (owned) return (choice.card.slot === 'attack' ? 5 : 4.2) + (main ? 0.4 : 0);
  return choice.card.slot === 'attack' ? (main ? 4.8 : 3.5) : (main ? 3.2 : 2.2);
}

/** The bot's answer to one choice: at most one card cut, then one of the others taken. */
interface LevelAnswer { cut?: Card; choice?: OfferChoice }

/** The bot cuts supports only once it holds this many; before that every support offered is worth taking. */
const SUPPORTS_BEFORE_CUTTING = 1;

/** Affix families the bot never pastes: they change how enemies move, which the bot's steering is not built to use. */
const UNUSED_AFFIX_CATEGORIES: readonly string[] = ['control'];

/** The bot pastes the first damage affix that fits any card, onto the first card that takes it. */
function pasteFirstFit(run: Run): void {
  for (const affix of run.cutOffer!.affixes) {
    if (UNUSED_AFFIX_CATEGORIES.includes(affix.category)) continue;
    const target = pasteTargets(run, affix)[0];
    if (!target) continue;
    pasteAffix(run, affix.id, target.cardId, target.replaceable[0]?.id);
    return;
  }
}

function answerLevel(run: Run, mainSchool: string, cutPolicy: 'smart' | 'never'): LevelAnswer {
  const offers = (): OfferChoice[] => buildOffers(run, {
    slotCaps: SLOT_CAPS, mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL, mainSchool, tuning: OFFER_TUNING,
  }, run.rng, CARDS);
  let choices = offers();
  // Paid rerolls match the app: the price index is the run-wide counter, and a
  // reroll is only spent when the level offers no card at all.
  let rerolls = 0;
  while (choices.every(c => c.kind !== 'card') && rerolls < MAX_LEVEL_REROLLS) {
    const cost = rerollCost(runRerolls(run), REFRESH_PRICES, priceScale(run, MERCHANT_PRICES));
    if (run.gold < cost) break;
    run.gold -= cost;
    bumpRerolls(run);
    rerolls += 1;
    choices = offers();
  }
  if (cutPolicy === 'smart' && run.phase !== 'boss') {
    const heldSupports = run.cardStates.filter(s => s.card.slot === 'support').length;
    const attacksFull = run.cardStates.filter(s => s.card.slot === 'attack').length >= SLOT_CAPS.attack;
    const victim = choices.find(c => c.kind === 'card' && !owns(run, c.card.id) && !alreadySealed(run, c.card.id)
      && (c.card.slot === 'attack' ? c.card.school !== mainSchool || attacksFull : heldSupports >= SUPPORTS_BEFORE_CUTTING || run.cardStates.some(s => s.card.family === c.card.family)));
    // Cutting no longer costs the pick: cut an attack newcomer from another school (any attack once the attack slots are full), or a support once enough are held (or one of the same family), then take the best of the rest.
    if (victim && victim.kind === 'card') {
      const rest = choices.filter(c => c !== victim);
      return { cut: victim.card, ...(rest.length > 0 ? { choice: bestOffer(run, rest, mainSchool) } : {}) };
    }
  }
  return { choice: bestOffer(run, choices, mainSchool) };
}

function bestOffer(run: Run, choices: readonly OfferChoice[], mainSchool: string): OfferChoice {
  let best = choices[0]!, bestScore = -1;
  for (const choice of choices) {
    const score = offerWorth(run, choice, mainSchool);
    if (score > bestScore) { best = choice; bestScore = score; }
  }
  return best;
}

/** The app's reroll counter is UI state; the bot keeps its own tally on the run object. */
const REROLLS = new WeakMap<Run, number>();
function runRerolls(run: Run): number { return REROLLS.get(run) ?? 0; }
function bumpRerolls(run: Run): void { REROLLS.set(run, runRerolls(run) + 1); }

/** What the bot thinks one shelf card is worth. */
function shelfWorth(run: Run, card: Card, mainSchool: string): number {
  const owned = owns(run, card.id);
  const main = card.school === mainSchool;
  if (owned) return (card.slot === 'attack' ? 6 : 5) + (main ? 1 : 0);
  return card.slot === 'attack' ? (main ? 4.5 : 3) : (main ? 2.5 : 1.5);
}

/** The best affordable, not-maxed shelf card not yet bought this visit. */
function bestShelfCard(
  run: Run, shelf: readonly Card[], mainSchool: string, bought: ReadonlySet<string>, reserve: number,
): Card | null {
  let best: Card | null = null, bestScore = 0;
  for (const card of shelf) {
    if (bought.has(card.id) || maxed(run, card)) continue;
    const price = cardPrice(run, card, run.merchant, MERCHANT_PRICES);
    // Keep a heal's price in the purse while the hero is hurt: a card bought
    // now is a heal the stall cannot afford later.
    if (run.gold - price < reserve) continue;
    const score = shelfWorth(run, card, mainSchool);
    if (score > bestScore) { best = card; bestScore = score; }
  }
  return best;
}

/** Gold to hold back for one heal while the hero is below 60% HP. */
function healReserve(run: Run): number {
  return run.player.hp / Math.max(1, run.player.maxHp) < 0.6
    ? healPrice(run.merchant, MERCHANT_PRICES, priceScale(run, MERCHANT_PRICES))
    : 0;
}

/** Buys, heals and refreshes through the same primitives the stall uses. */
/** One merchant visit: heals, buys, refreshes, and buys again (B4). Exported
 *  so the shop policy can be pinned without playing a full 20-minute run. */
export function shopVisit(run: Run, mainSchool: string, policy: ShopPolicy, record: MerchantRecord): void {
  if (policy === NEVER_SHOP) return;
  let shelf = buildShelf(run, run.merchant, shelfBook(run, CARDS), SLOT_CAPS);
  const bought = new Set<string>();
  let buys = 0, heals = 0, refreshes = 0, deletes = 0;
  for (let guard = 0; guard < 30; guard++) {
    const heal = healPrice(run.merchant, MERCHANT_PRICES, priceScale(run, MERCHANT_PRICES));
    if (heals < policy.maxHeals && run.player.hp < run.player.maxHp
      && run.player.hp / run.player.maxHp < policy.healBelow && run.gold >= heal) {
      if (buyHeal(run, run.merchant, heal, MERCHANT_PRICES.healAmount)) {
        record.heals += 1; record.goldSpent += heal; heals += 1;
        continue;
      }
    }
    // 牌组满了才有必要删卡，删最弱的一张给货架腾位置（KTD5）。
    if (deletes < policy.maxDeletes) {
      const price = deletePrice(run, run.merchant, MERCHANT_PRICES);
      const full = slotFull(run, SLOT_CAPS, CARDS);
      const victim = full.attackFull && full.supportFull ? weakestCard(run) : null;
      if (victim && run.gold - price >= policy.refreshReserve && buyDelete(run, run.merchant, victim, price)) {
        record.deletes += 1; record.goldSpent += price; deletes += 1;
        shelf.cards = restockShelf(run, shelf.cards, undefined, CARDS, SLOT_CAPS);
        continue;
      }
    }
    if (buys < policy.maxBuys) {
      const card = bestShelfCard(run, shelf.cards, mainSchool, bought, healReserve(run));
      if (card) {
        const price = cardPrice(run, card, run.merchant, MERCHANT_PRICES);
        if (buyCard(run, card, run.merchant, price)) {
          applyOffer(run, { kind: 'card', card, isUpgrade: owns(run, card.id) }, CARDS);
          record.purchases += 1; record.goldSpent += price;
          bought.add(card.id); buys += 1;
          shelf.cards = restockShelf(run, shelf.cards, shelf.cards.indexOf(card), CARDS, SLOT_CAPS);
          continue;
        }
      }
    }
    const refresh = refreshPrice(run.merchant, REFRESH_PRICES, priceScale(run, MERCHANT_PRICES));
    // 货架空了（只剩回血）时刷新永远拿不到卡，不空刷（U1）。
    if (shelf.cards.length === 0) break;
    if (refreshes >= policy.maxRefreshes || run.gold < refresh + policy.refreshReserve) break;
    // Only skip a refresh while the buy budget is unspent AND the shelf still
    // holds something worth buying; once both buys are gone the shelf is stale.
    const usefulLeft = buys < policy.maxBuys && shelf.cards.some(card => !bought.has(card.id) && !maxed(run, card)
      && run.gold - cardPrice(run, card, run.merchant, MERCHANT_PRICES) >= healReserve(run));
    if (usefulLeft) break;
    if (!refreshShelf(run, run.merchant, refresh)) break;
    record.refreshes += 1; record.goldSpent += refresh; refreshes += 1;
    // policy.ts: a refresh grants a new buy budget for the new shelf.
    buys = 0;
    shelf = buildShelf(run, run.merchant, shelfBook(run, CARDS), SLOT_CAPS);
  }
  if (shelf.cards.every(card => maxed(run, card))) record.soldOut += 1;
}

/** The BOSS id of a floor, or null when the floor has no BOSS row. */
function bossIdOf(run: Run, floor: number): string | null {
  const layer = run.layers[floor - 1];
  return run.boss.defs.find(def => def.layer === layer?.id)?.id ?? null;
}

/** Builds the layer split from the run's own telemetry. */
function layerRecords(run: Run, end: number): LayerRecord[] {
  return run.telemetry.layerStats.map(stat => {
    const bossStart = stat.bossSummonedAt;
    const bossEnd = stat.bossClearedAt ?? (bossStart !== undefined ? end : null);
    return {
      floor: stat.layerIndex + 1,
      field: (bossStart ?? end) - stat.enteredAt,
      boss: bossStart !== undefined && bossEnd !== null ? Math.max(0, bossEnd - bossStart) : null,
      cleared: stat.bossClearedAt !== undefined,
      frenzied: stat.frenzied === true,
    };
  });
}

/** Hit points lost in each third of every floor's field time, as a share of max HP. */
function fieldThirds(run: Run, end: number, hits: readonly { floor: number; at: number; lost: number }[]): BotReport['fieldDamageThirds'] {
  return layerRecords(run, end).map(rec => {
    const start = run.telemetry.layerStats[rec.floor - 1]!.enteredAt;
    const third = Math.max(rec.field, 1e-9) / 3;
    const sums: [number, number, number] = [0, 0, 0];
    for (const h of hits) {
      if (h.floor !== rec.floor) continue;
      sums[Math.min(2, Math.max(0, Math.floor((h.at - start) / third)))]! += h.lost;
    }
    return { floor: rec.floor, thirds: sums };
  });
}

/**
 * Plays one whole run and reports how it went.
 *
 * @example
 * const r = playRun({ seed: 1, character: 'sword-barrage', mainSchool: 'shot' });
 */
export function playRun(options: BotOptions): BotReport {
  const character = characterById(options.character ?? 'sword-precision');
  const run = createRun({ character, ...buildRunConfig(options.seed), ...(options.difficultyPin ? { difficultyPin: options.difficultyPin } : {}) });
  const mainSchool = options.mainSchool ?? character.school;
  const limit = options.limit ?? 30 * 60;
  const cutPolicy = options.cutPolicy ?? 'smart';
  const policy = options.shopPolicy === 'never' ? NEVER_SHOP : SMART_SHOP;
  const merchant: MerchantRecord = { arrivals: 0, purchases: 0, refreshes: 0, heals: 0, deletes: 0, goldSpent: 0, visitIncome: [], soldOut: 0 };
  const bossFights: BossFightRecord[] = [];
  const goldAtLayerEnd: number[] = [];
  let lateFrom: { t: number; income: number } | null = null;

  let handled = run.level;
  let bossStart = -1, bossFloor = 0;
  let diedPhase: 'field' | 'boss' | null = null, diedFloor: number | null = null;
  let lastDir = { x: 0, y: 0 }, tick = 0;
  let lastMerchantVisit = -1, shoppedVisit = -1;
  let visitArrived = false, visitBefore = run.merchant.visit, rerollSpent = 0;
  let observedLayer = run.layerIndex;
  let bossMaxStepLoss = 0;
  let cutEvents = 0;
  const hits: { floor: number; at: number; lost: number }[] = [];
  let takenBefore = 0;

  while (!run.result && run.t < limit) {
    if (tick++ % 6 === 0) {
      const v = steer(run), n = Math.hypot(v.x, v.y);
      lastDir = n > 1e-6 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 0 };
    }
    const dir = options.stationary ? { x: 0, y: 0 } : lastDir;
    const phaseBefore = run.phase, floorBefore = run.layerIndex + 1, hpBefore = run.player.hp;
    stepRun(run, dir, STEP);
    if (phaseBefore === 'field' && run.telemetry.damageTaken > takenBefore) {
      hits.push({ floor: floorBefore, at: run.t, lost: (run.telemetry.damageTaken - takenBefore) / Math.max(1, run.player.maxHp) });
    }
    takenBefore = run.telemetry.damageTaken;
    if (phaseBefore === 'boss') {
      bossMaxStepLoss = Math.max(bossMaxStepLoss, (hpBefore - run.player.hp) / Math.max(1, run.player.maxHp));
    }
    if (run.boss.portalPrompt) enterPortal(run);
    run.events.clear();

    if (phaseBefore !== 'boss' && run.phase === 'boss') {
      bossStart = run.t; bossFloor = run.layerIndex + 1;
    }
    if (phaseBefore === 'boss' && run.phase !== 'boss' && bossStart >= 0) {
      bossFights.push({
        floor: bossFloor, boss: bossIdOf(run, bossFloor), seconds: run.t - bossStart,
        cleared: run.phase === 'field' || run.result === 'victory',
      });
      bossStart = -1;
    }
    if (run.result === 'defeat' && diedPhase === null) {
      diedPhase = phaseBefore === 'boss' ? 'boss' : 'field';
      diedFloor = floorBefore;
    }
    if (run.layerIndex !== observedLayer) {
      goldAtLayerEnd.push(run.gold);
      observedLayer = run.layerIndex;
      if (run.layerIndex === 2) lateFrom = { t: run.t, income: run.gold + merchant.goldSpent + rerollSpent };
    }
    if (run.merchant.phase === 'present' && run.merchant.visit !== lastMerchantVisit) {
      merchant.arrivals += 1;
      lastMerchantVisit = run.merchant.visit;
      visitArrived = true;
    }
    if (run.merchant.visit !== visitBefore) {
      // The visit slot closed (stay ran out or a BOSS kicked him out): record
      // what the run had earned by then for the early-buying gate (KTD9).
      if (visitArrived) merchant.visitIncome.push(run.gold + merchant.goldSpent + rerollSpent);
      visitArrived = false;
      visitBefore = run.merchant.visit;
    }

    while ((run.eliteRewards ?? 0) > 0 || run.level > handled) {
      const elite = (run.eliteRewards ?? 0) > 0;
      const goldBeforeAnswer = run.gold;
      const answer = answerLevel(run, mainSchool, cutPolicy);
      // Paid rerolls are the only gold answerLevel spends (KTD9 income).
      rerollSpent += goldBeforeAnswer - run.gold;
      if (answer.cut) {
        const cut = cutCandidate(run, answer.cut);
        if (typeof cut === 'object') pasteFirstFit(run);
        run.events.push(EVT_CUT, run.player.x, run.player.y, 0);
        cutEvents += 1;
      }
      if (answer.choice) applyOffer(run, answer.choice, CARDS);
      finishChoice(run);
      if (elite) run.eliteRewards = (run.eliteRewards ?? 0) - 1;
      else handled += 1;
    }

    const nearMerchant = run.merchant.phase === 'present'
      && Math.hypot(run.merchant.x - run.player.x, run.merchant.y - run.player.y) <= (run.fieldTuning?.merchantReach ?? 0);
    if (!options.stationary && nearMerchant && shoppedVisit !== run.merchant.visit) {
      shoppedVisit = run.merchant.visit;
      shopVisit(run, mainSchool, policy, merchant);
    }
  }
  if (bossStart >= 0) {
    bossFights.push({ floor: bossFloor, boss: bossIdOf(run, bossFloor), seconds: run.t - bossStart, cleared: false });
  }
  const end = run.t;
  const damage: Record<string, number> = {};
  for (const row of damageBreakdown(run).rows) {
    if (row.cardId) damage[row.cardId] = (damage[row.cardId] ?? 0) + row.effective;
  }
  return {
    version: 2,
    seed: options.seed,
    stance: character.id,
    mainSchool,
    subSchool: run.subSchool,
    result: run.result ?? 'timeout',
    t: end,
    floor: run.layerIndex + 1,
    diedFloor,
    diedPhase,
    frenzied: run.telemetry.layerStats.some(stat => stat.frenzied === true),
    level: run.level,
    kills: run.kills,
    gold: run.gold,
    earned: run.gold + merchant.goldSpent + rerollSpent,
    damageTaken: run.telemetry.damageTaken,
    cards: run.cardStates.map(state => `${state.card.id}:${state.level + 1}`),
    bossFights,
    layerSeconds: layerRecords(run, end),
    merchant,
    cuts: run.telemetry.cutsHistory.length,
    cutEvents,
    bossMaxStepLoss,
    goldAtLayerEnd,
    damage,
    damageByKind: { ...run.telemetry.damageByKind },
    fieldDamageThirds: fieldThirds(run, end, hits),
    lateGoldPerMinute: lateFrom && end > lateFrom.t
      ? (run.gold + merchant.goldSpent + rerollSpent - lateFrom.income) / ((end - lateFrom.t) / 60) : null,
  };
}

/**
 * Runs one fixed-length battle window and returns the sample the card probe
 * compares. `cardId` selects the card whose own effective damage is reported.
 */
export function runWindow(run: Run, seconds: number, cardId?: string): RunSample {
  const limit = run.t + seconds;
  let lastDir = { x: 0, y: 0 }, tick = 0;
  while (!run.result && run.t < limit) {
    if (tick++ % 6 === 0) {
      const v = steer(run), n = Math.hypot(v.x, v.y);
      lastDir = n > 1e-6 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 0 };
    }
    stepRun(run, lastDir, STEP);
    run.events.clear();
  }
  return sampleRun(run, cardId);
}

/** Snapshot of the numbers a probe metric can read. */
export function sampleRun(run: Run, cardId?: string): RunSample {
  const breakdown = damageBreakdown(run);
  const row = cardId === undefined ? undefined : breakdown.rows.find(r => r.cardId === cardId);
  return {
    totalDamage: breakdown.total,
    cardDamage: row?.effective ?? 0,
    kills: run.kills,
    gold: run.gold,
    damageTaken: run.telemetry.damageTaken,
    hpEnd: Math.max(0, run.player.hp),
  };
}

export { owns as botOwns };
