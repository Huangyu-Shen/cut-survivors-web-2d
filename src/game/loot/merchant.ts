// 商人（Merchant）core logic.
// 商人在战斗中定时到场，提供三类货架：卡 / 回血 / 刷新。
// 价格按购买次数递增，跨商人不归零，全部数值从数据表注入。

import { layerTime, refreshRunStats, type Run } from '../world/run';
import type { Card, MerchantPriceTuning } from '../../content';
import type { SlotCapConfig } from '../cards/pool';
import { curveValue } from './pickups';

/** 商人状态：在哪一阶段、还剩多少秒。 */
export interface MerchantState {
  phase: 'absent' | 'announcing' | 'arriving' | 'present' | 'leaving';
  /** 倒计时（秒）。announcing = 提前提示剩余；present = 到场停留剩余；leaving = 强制离开。 */
  countdown: number;
  /** 整局共享的卡牌购买次数：每买一张，所有卡价 ×purchasePremium（R10/KTD3）。 */
  cardPurchases: number;
  /** 回血购买次数，按 healPremium 单独涨价（KTD3）。 */
  healPurchases: number;
  /** 本局刷新次数 → 决定刷新价格。 */
  refreshCount: number;
  /** 本局付费删卡次数 → 决定删卡价格（与购买、回血各自计数）。 */
  deletes: number;
  /** Where he stands while walking in, present or announcing, in world coordinates. */
  x: number;
  y: number;
  /** Where the walk-in ends; fixed when the walk starts (Area F U5). */
  stopX: number;
  stopY: number;
  /** Index of the next visit in the schedule. */
  visit: number;
  /** What is set out this visit; cleared when he leaves or the shelf is refreshed. */
  shelf?: { cards: Card[]; heal: boolean };
}

/** 初始化（在 Run 创建后首次商人生成前调用）。 */
export function createMerchantState(): MerchantState {
  return { phase: 'absent', countdown: 0, cardPurchases: 0, healPurchases: 0, refreshCount: 0, deletes: 0, x: 0, y: 0, stopX: 0, stopY: 0, visit: 0 };
}

/** 换层时只重置到访状态；购买、回血、刷新、删卡次数整局保留（R9/KTD3）。 */
export function carryMerchantToNextLayer(state: MerchantState): MerchantState {
  return {
    ...createMerchantState(),
    cardPurchases: state.cardPurchases,
    healPurchases: state.healPurchases,
    refreshCount: state.refreshCount,
    deletes: state.deletes,
  };
}

/** 根据购买次数算当前档价格：base × premium^count，四舍五入。`capCount` 之后 premium 不再累乘。 */
export function tierPrice(base: number, timesPurchased: number, premium: number, capCount = Number.POSITIVE_INFINITY): number {
  return Math.round(base * Math.pow(premium, Math.min(timesPurchased, capCount)));
}

/**
 * 价格随时间只由基准收入曲率决定：`income_reference(t) / income_reference(0)`。
 * 这条曲线是全期唯一的定价缩放口径，卡、刷新、回血、重掷共用它。
 */
export function priceScaleAt(t: number, prices: MerchantPriceTuning | null): number {
  const curve = prices?.incomeReference;
  if (!curve || curve.length === 0) return 1;
  const start = curveValue(curve, 0);
  return start > 0 ? curveValue(curve, t) / start : 1;
}

/** 当前这一局的价格缩放：基准收入曲率在本局时刻的比值。 */
export function priceScale(run: Run, prices: MerchantPriceTuning | null = run.merchantPrices): number {
  return priceScaleAt(run.t, prices);
}

/** 计算买一张卡的价格（全部卡共用购买次数，R10/KTD3）。 */
export function cardPrice(
  run: Run,
  card: Card,
  state: MerchantState,
  prices: MerchantPriceTuning | null = run.merchantPrices,
): number {
  if (!prices) throw new Error('cardPrice requires MerchantPriceTuning');
  const owned = run.cards.owned.includes(card.id) || run.startingWeapon === card.id;
  const base = owned ? prices.cardBasePriceUpgrade : prices.cardBasePriceNew;
  return tierPrice(base * priceScale(run, prices), state.cardPurchases, prices.purchasePremium, prices.premiumCapCount);
}

/** The price of the next reroll: the table, then its last step again and again, never capped. */
export function rerollCost(count: number, table: readonly number[], scale = 1): number {
  const last = table[table.length - 1]!, step = last - (table[table.length - 2] ?? 0);
  return Math.round((table[count] ?? last + (count - table.length + 1) * step) * scale);
}

/** 刷新价格：按本局刷新次数和时间计算。 */
export function refreshPrice(state: MerchantState, refreshPrices: readonly number[], scale = 1): number {
  return rerollCost(state.refreshCount, refreshPrices, scale);
}

/** 回血价格（按回血次数单独递增，KTD3）。 */
export function healPrice(state: MerchantState, prices: MerchantPriceTuning, scale = 1): number {
  return tierPrice(prices.healBasePrice * scale, state.healPurchases, prices.healPremium);
}

/** 购买卡：扣金 + 全卡共用计数 +1。返回 true 表示成功；满级卡不卖（R12）。 */
export function buyCard(run: Run, card: Card, state: MerchantState, price: number): boolean {
  if (run.gold < price || isCardMaxed(run, card)) return false;
  run.gold -= price;
  state.cardPurchases += 1;
  return true;
}

/** 刷新货架：扣金 + 刷新次数 +1。 */
export function refreshShelf(run: Run, state: MerchantState, price: number): boolean {
  if (run.gold < price) return false;
  run.gold -= price;
  state.refreshCount += 1;
  delete state.shelf;
  return true;
}

/** 买回血（回血量从数据表传入）。 */
export function buyHeal(
  run: Run,
  state: MerchantState,
  price: number,
  healAmount: number | undefined = run.merchantPrices?.healAmount,
): boolean {
  if (healAmount === undefined) throw new Error('buyHeal requires healAmount');
  if (run.gold < price) return false;
  run.gold -= price;
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + healAmount);
  state.healPurchases += 1;
  return true;
}

/**
 * 删卡价格：3 分钟收入档起价，比封顶后的单卡价更贵，并随删卡次数按
 * `deletePremium` 递增、在 `premiumCapCount` 之后封顶（KTD2）。
 */
export function deletePrice(
  run: Run,
  state: MerchantState,
  prices: MerchantPriceTuning | null = run.merchantPrices,
): number {
  if (!prices) throw new Error('deletePrice requires MerchantPriceTuning');
  return tierPrice(
    prices.deleteBasePrice * priceScale(run, prices),
    state.deletes,
    prices.deletePremium,
    prices.premiumCapCount,
  );
}

/** 可以被删掉的卡：已持有、不是起手武器、也没被剪卡封存（KTD2）。 */
export function canDelete(run: Run, cardId: string): boolean {
  return run.cards.owned.includes(cardId)
    && cardId !== run.startingWeapon
    && !run.cards.sealed.includes(cardId)
    && !run.cards.deleted.includes(cardId);
}

/** 删卡候选：牌组里当前能被永久移除的卡，顺序与持卡顺序一致。 */
export function deleteCandidates(run: Run): Card[] {
  return run.cardStates.filter(state => canDelete(run, state.card.id)).map(state => state.card);
}

/**
 * 把一张卡从这一局永久移除：离开牌组与运行时状态，并进入独立排除集
 * `run.cards.deleted`，让货架、升级页、悟道与精英奖励都不再发出它。
 * 不复用 `sealed`——剪卡封存会连带改写 BOSS 与剪刀规则。
 */
export function removeCard(run: Run, cardId: string): boolean {
  const at = run.cards.owned.indexOf(cardId);
  if (at < 0) return false;
  run.cards.owned.splice(at, 1);
  run.cardStates = run.cardStates.filter(state => state.card.id !== cardId);
  run.cards.deleted.push(cardId);
  refreshRunStats(run);
  return true;
}

/** 付费删卡：扣金、删卡、计数 +1。返回 true 表示成交；不可删或金币不足时不改任何状态。 */
export function buyDelete(run: Run, state: MerchantState, cardId: string, price: number): boolean {
  if (!canDelete(run, cardId) || run.gold < price) return false;
  if (!removeCard(run, cardId)) return false;
  run.gold -= price;
  state.deletes += 1;
  return true;
}

/** BOSS phase → 商人强制离开。 */
export function bossKickMerchant(run: Run, state: MerchantState): void {
  if (run.phase === 'boss') {
    state.phase = 'leaving';
    state.countdown = 0;
  }
}

/** True when the owned card has no higher level row left to buy (R12). */
export function isCardMaxed(run: Run, card: Card): boolean {
  const state = run.cardStates.find(s => s.card.id === card.id);
  return state !== undefined && state.level >= state.card.levels.length - 1;
}

/** True when the stall may still sell this card: never a deleted one, not maxed, and a new card only into an open slot. */
function canSell(run: Run, card: Card, book: readonly Card[], caps: SlotCapConfig): boolean {
  if (run.cards.deleted.includes(card.id)) return false;
  if (run.cards.owned.includes(card.id) || run.startingWeapon === card.id || run.cardStates.some(s => s.card.id === card.id)) {
    return !isCardMaxed(run, card);
  }
  const held = new Set([...run.cards.owned, run.startingWeapon]);
  return book.filter(c => held.has(c.id) && c.slot === card.slot).length < caps[card.slot];
}

/**
 * Re-checks the shelf on screen after a purchase (R12): 悟道 may have topped out another
 * card on it, and the bought card may have filled the last slot.
 */
export function tidyShelf(run: Run, cards: readonly Card[], caps: SlotCapConfig, book: readonly Card[] = run.boss.cards): Card[] {
  return cards.filter(card => canSell(run, card, book, caps));
}

/**
 * The shelf after a purchase or a change in the run: the bought slot and any slot that can no
 * longer be sold get a new card, every other slot stays where it was. A slot with nothing
 * left to offer is removed.
 */
export function restockShelf(
  run: Run, cards: readonly Card[], bought: number | undefined, book: readonly Card[], caps: SlotCapConfig,
): Card[] {
  const keep = (card: Card) => !run.cards.sealed.includes(card.id) && canSell(run, card, book, caps);
  if (cards.every((card, i) => i !== bought && keep(card))) return [...cards];
  const taken = new Set(cards.map(card => card.id));
  const spare = shelfBook(run, book).filter(card => !taken.has(card.id) && canSell(run, card, book, caps));
  const out: Card[] = [];
  cards.forEach((card, i) => {
    const next = i !== bought && keep(card) ? card : spare.shift();
    if (next) out.push(next);
  });
  return out;
}

/** 构建货架：考虑槽位满 → 只出已持有升级卡；否则混合新卡 + 升级卡。满级卡不上货架（R12）。 */
export function buildShelf(
  run: Run,
  _state: MerchantState,
  book: readonly Card[],
  caps: SlotCapConfig,
): { cards: Card[]; heal: boolean } {
  const ownedIds = new Set(run.cards.owned);
  ownedIds.add(run.startingWeapon);

  const attackOwned = book.filter(c => ownedIds.has(c.id) && c.slot === 'attack').length;
  const supportOwned = book.filter(c => ownedIds.has(c.id) && c.slot === 'support').length;
  const attackFull = attackOwned >= caps.attack;
  const supportFull = supportOwned >= caps.support;

  const newCards = book.filter(c => {
    if (ownedIds.has(c.id) || run.cards.deleted.includes(c.id)) return false;
    if (c.slot === 'attack' && attackFull) return false;
    if (c.slot === 'support' && supportFull) return false;
    return true;
  });

  const upgrades = book.filter(c => ownedIds.has(c.id) && !isCardMaxed(run, c));

  const shelf: Card[] = [];
  const pick = (arr: Card[], n: number) => { for (let i = 0; i < n && i < arr.length; i++) shelf.push(arr[i]!); };
  if (!attackFull || !supportFull) {
    pick(newCards, 2);
    pick(upgrades, 1);
  } else {
    pick(upgrades, 3);
  }
  return { cards: shelf, heal: true };
}

/**
 * The unsealed, un-deleted card book in the order the stall draws from: sealed
 * cards are out, then a Fisher-Yates shuffle drawn from `run.rng` in exactly this
 * order, so the app and the balance bot see the same shelf for the same run (plan U2).
 */
export function shelfBook(run: Run, cards: readonly Card[]): Card[] {
  const book = cards.filter(card => !run.cards.sealed.includes(card.id) && !run.cards.deleted.includes(card.id));
  for (let i = book.length - 1; i > 0; i--) {
    const j = Math.floor(run.rng() * (i + 1));
    [book[i], book[j]] = [book[j]!, book[i]!];
  }
  return book;
}

/** When the merchant comes, how long he stays, the warning lead and how far from the hero he sets up. Injected from content. */
export interface MerchantPlan {
  visits: readonly number[];
  stay: number;
  notice: number;
  distance: number;
  /** World units per second while he walks in from off screen. */
  enterSpeed: number;
  /** How far past the screen edge his walk starts. */
  enterMargin: number;
  /** The screen around the hero he walks in from beyond, [width, height]. */
  enterSpan: readonly [number, number];
}

/**
 * Moves the merchant through absent → announcing → arriving → present → absent
 * along the plan's visit times. He walks in from beyond the screen edge to a
 * random spot around the hero and stays put (Area F U5).
 */
export function stepMerchant(run: Run, state: MerchantState, plan: MerchantPlan, dt: number): void {
  // He never sets up during the BOSS fight; a visit that falls in it is lost.
  if (run.phase !== 'field') {
    if (state.phase !== 'absent') { state.phase = 'absent'; state.countdown = 0; state.visit += 1; }
    return;
  }
  if (state.phase === 'arriving') {
    const dx = state.stopX - state.x, dy = state.stopY - state.y;
    const left = Math.hypot(dx, dy);
    const stride = plan.enterSpeed * dt;
    if (left <= stride) {
      state.x = state.stopX;
      state.y = state.stopY;
      state.phase = 'present';
      state.countdown = plan.stay;
    } else {
      state.x += (dx / left) * stride;
      state.y += (dy / left) * stride;
    }
    return;
  }
  const at = plan.visits[state.visit];
  if (state.phase === 'present') {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.phase = 'absent'; state.countdown = 0; state.visit += 1; delete state.shelf; }
    return;
  }
  if (at === undefined) return;
  const until = at - layerTime(run);
  if (until <= 0) {
    // One random bearing (same single draw as before), along which he starts just
    // past the screen edge and walks to the plan distance from the hero.
    const angle = run.rng() * Math.PI * 2;
    const dirX = Math.cos(angle), dirY = Math.sin(angle);
    const exit = Math.min(plan.enterSpan[0] / 2 / Math.abs(dirX), plan.enterSpan[1] / 2 / Math.abs(dirY));
    state.stopX = run.player.x + dirX * plan.distance;
    state.stopY = run.player.y + dirY * plan.distance;
    state.x = run.player.x + dirX * (exit + plan.enterMargin);
    state.y = run.player.y + dirY * (exit + plan.enterMargin);
    state.phase = 'arriving';
    state.countdown = 0;
  } else if (until <= plan.notice) {
    state.phase = 'announcing';
    state.countdown = until;
  }
}
