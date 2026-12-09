// 商人（Merchant）core logic.
// 商人在战斗中定时到场，提供三类货架：卡 / 回血 / 刷新。
// 价格按购买次数递增，跨商人不归零，全部数值从数据表注入。

import { layerTime, type Run } from '../world/run';
import type { Card, MerchantPriceTuning, School } from '../../content';
import type { SlotCapConfig } from '../cards/pool';

/** 商人状态：在哪一阶段、还剩多少秒。 */
export interface MerchantState {
  phase: 'absent' | 'announcing' | 'present' | 'leaving';
  /** 倒计时（秒）。announcing = 提前提示剩余；present = 到场停留剩余；leaving = 强制离开。 */
  countdown: number;
  /** 跨商人累计：每档卡（按 slot + school 分组）被买过几次 → 决定基础价。 */
  tierPurchases: Record<string, number>;
  /** 本局刷新次数 → 决定刷新价格。 */
  refreshCount: number;
  /** Where he stands while present or announcing, in world coordinates. */
  x: number;
  y: number;
  /** Index of the next visit in the schedule. */
  visit: number;
}

/** 初始化（在 Run 创建后首次商人生成前调用）。 */
export function createMerchantState(): MerchantState {
  return { phase: 'absent', countdown: 0, tierPurchases: {}, refreshCount: 0, x: 0, y: 0, visit: 0 };
}

/** 根据购买次数算当前档价格：base × premium^count，四舍五入。 */
export function tierPrice(base: number, timesPurchased: number, premium: number): number {
  return Math.round(base * Math.pow(premium, timesPurchased));
}

/** tier key = slot + school 组合，用于累计购买次数（同流派越买越贵）。 */
export function tierKey(slot: Card['slot'], school: School): string {
  return `${slot}:${school}`;
}

/** 计算买一张卡的价格（自动算 tier 累计）。 */
export function cardPrice(
  run: Run,
  card: Card,
  state: MerchantState,
  prices: MerchantPriceTuning | null = run.merchantPrices,
): number {
  if (!prices) throw new Error('cardPrice requires MerchantPriceTuning');
  const owned = run.cards.owned.includes(card.id) || run.startingWeapon === card.id;
  const base = owned ? prices.cardBasePriceUpgrade : prices.cardBasePriceNew;
  const key = tierKey(card.slot, card.school);
  const times = state.tierPurchases[key] ?? 0;
  return tierPrice(base, times, prices.purchasePremium);
}

/** 刷新价格：由 REFRESH_PRICES 数组按次数查。 */
export function refreshPrice(state: MerchantState, refreshPrices: readonly number[]): number {
  return refreshPrices[Math.min(state.refreshCount, refreshPrices.length - 1)] ?? refreshPrices[refreshPrices.length - 1]!;
}

/** 回血价格（按次数递增）。 */
export function healPrice(state: MerchantState, prices: MerchantPriceTuning): number {
  const times = state.tierPurchases['heal'] ?? 0;
  return tierPrice(prices.healBasePrice, times, prices.purchasePremium);
}

/** 购买卡：扣金 + 加 tier 计数。返回 true 表示成功。 */
export function buyCard(run: Run, card: Card, state: MerchantState, price: number): boolean {
  if (run.gold < price) return false;
  run.gold -= price;
  const key = tierKey(card.slot, card.school);
  state.tierPurchases[key] = (state.tierPurchases[key] ?? 0) + 1;
  return true;
}

/** 刷新货架：扣金 + 刷新次数 +1。 */
export function refreshShelf(run: Run, state: MerchantState, price: number): boolean {
  if (run.gold < price) return false;
  run.gold -= price;
  state.refreshCount += 1;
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
  state.tierPurchases['heal'] = (state.tierPurchases['heal'] ?? 0) + 1;
  return true;
}

/** BOSS phase → 商人强制离开。 */
export function bossKickMerchant(run: Run, state: MerchantState): void {
  if (run.phase === 'boss') {
    state.phase = 'leaving';
    state.countdown = 0;
  }
}

/** 构建货架：考虑槽位满 → 只出已持有升级卡；否则混合新卡 + 升级卡。 */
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
    if (ownedIds.has(c.id)) return false;
    if (c.slot === 'attack' && attackFull) return false;
    if (c.slot === 'support' && supportFull) return false;
    return true;
  });

  const upgrades = book.filter(c => ownedIds.has(c.id));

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
 * The unsealed card book in the order the stall draws from: sealed cards are
 * out, then a Fisher-Yates shuffle drawn from `run.rng` in exactly this order,
 * so the app and the balance bot see the same shelf for the same run (plan U2).
 */
export function shelfBook(run: Run, cards: readonly Card[]): Card[] {
  const book = cards.filter(card => !run.cards.sealed.includes(card.id));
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
}

/**
 * Moves the merchant through absent → announcing → present → absent along the plan's visit
 * times. He sets up at a random spot around the hero when he arrives and stays put.
 */
export function stepMerchant(run: Run, state: MerchantState, plan: MerchantPlan, dt: number): void {
  // He never sets up during the BOSS fight; a visit that falls in it is lost.
  if (run.phase !== 'field') {
    if (state.phase !== 'absent') { state.phase = 'absent'; state.countdown = 0; state.visit += 1; }
    return;
  }
  const at = plan.visits[state.visit];
  if (state.phase === 'present') {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.phase = 'absent'; state.countdown = 0; state.visit += 1; }
    return;
  }
  if (at === undefined) return;
  const until = at - layerTime(run);
  if (until <= 0) {
    const angle = run.rng() * Math.PI * 2;
    state.phase = 'present';
    state.countdown = plan.stay;
    state.x = run.player.x + Math.cos(angle) * plan.distance;
    state.y = run.player.y + Math.sin(angle) * plan.distance;
  } else if (until <= plan.notice) {
    state.phase = 'announcing';
    state.countdown = until;
  }
}
