import { countOffensiveCards } from './cards.mjs';
import { addGoldWithDebt } from './economy.mjs';

/**
 * Determine whether cutting cards is currently allowed (requires charges and non-BOSS_ACTIVE phase).
 */
export function canCutCard(run) {
  if (run.phase === 'BOSS_ACTIVE') {
    return { allowed: false, reasonZh: 'BOSS 战期间禁用剪卡' };
  }
  if ((run.cutsLeft ?? 0) <= 0) {
    return { allowed: false, reasonZh: '剪卡次数已用尽' };
  }
  return { allowed: true, reasonZh: '' };
}

const ESSENCE_RULES = [
  { words: ['护', '盾'], key: 'shieldFlat', amount: null, text: (n) => `精华·护盾 +${n}` },
  { words: ['命', '血', '体'], key: 'maxHpPct', amount: 0.08, text: () => '精华·体魄 +8%HP' },
  { words: ['速', '迅'], key: 'cooldownPct', amount: 0.05, text: () => '精华·迅捷 +5%CD' },
  { words: ['躲', '闪'], key: 'evasionPct', amount: 0.03, text: () => '精华·机敏 +3%闪避' },
  { words: ['坚', '甲'], key: 'armorFlat', amount: 5, text: () => '精华·坚甲 +5' },
  { words: [], key: 'mightPct', amount: 0.05, text: () => '精华·力量 +5%伤害' },
];

/**
 * Describe the player reward for cutting a card without changing the run.
 * The level-up screen and executeCutCard share this, so the preview matches the result.
 */
export function previewCutReward(run, card, { constants }) {
  const gold = constants.cutGoldReward ?? 25;
  const owned = run.ownedCards.get(card.id);
  if (owned) {
    const nextLevel = Math.min(10, (owned.level ?? 1) + 1);
    return { wasOwned: true, nextLevel, buffKey: null, amount: 0, gold, text: `${card.nameZh} → Lv${nextLevel}` };
  }
  const name = card.nameZh || '';
  const rule = ESSENCE_RULES.find((r) => !r.words.length || r.words.some((w) => name.includes(w)));
  const amount = rule.amount ?? constants.cutShieldReward ?? 15;
  return { wasOwned: false, nextLevel: null, buffKey: rule.key, amount, gold, text: rule.text(amount) };
}

/**
 * The cut cards a BOSS carries into battle: the newest ones, up to the configured cap.
 * The full history stays on the run for bounty, decay, saves and settlement.
 */
export function bossCarriedCuts(run, constants) {
  return run.cutsHistory.slice(-(constants.bossCutMoveCap ?? 4));
}

/**
 * Permanently cut a card out of the run pool: the card leaves the pool, joins the cut history
 * with a same-family decay, and pays the player a reward. An owned card is kept and gains a level.
 * Queues a free weapon if no offensive card remains.
 */
export function executeCutCard(run, card, { constants }) {
  const check = canCutCard(run);
  if (!check.allowed || !card) {
    return { ok: false, reasonZh: check.reasonZh || '无法剪除该卡' };
  }

  const familyTag = card.tags?.[0] || card.type;
  const priorSameFamily = run.cutsHistory.filter((h) => h.familyTag === familyTag).length;
  const decayMult = Math.max(constants.cutDecayFloor ?? 0.15, Math.pow(constants.cutDecay ?? 0.6, priorSameFamily));
  const reward = previewCutReward(run, card, { constants });

  run.cutsLeft -= 1;
  run.cutCardIds.add(card.id);
  run.cardPool = run.cardPool.filter((c) => c.id !== card.id);

  if (reward.wasOwned) {
    run.ownedCards.get(card.id).level = reward.nextLevel;
  } else {
    run.cutElixirBuff = run.cutElixirBuff || {};
    run.cutElixirBuff[reward.buffKey] = (run.cutElixirBuff[reward.buffKey] ?? 0) + reward.amount;
    if (reward.buffKey === 'shieldFlat') run.player.shield += reward.amount;
  }

  const goldResult = addGoldWithDebt(run, reward.gold);

  const entry = {
    cutIndex: run.cutsHistory.length + 1,
    cardId: card.id,
    nameZh: card.nameZh,
    type: card.type,
    familyTag,
    decayMult,
    isEconomyBounty: card.type === 'economy',
    layerIndex: run.layerIndex,
    bossSpec: card.bossSpec,
    bossDescZh: card.bossDescZh,
    lookSpec: card.lookSpec,
    look: card.look,
    elixirText: reward.text,
    wasOwned: reward.wasOwned,
    goldAdded: goldResult.addedGold,
    goldRepaid: goldResult.repaid,
  };
  run.cutsHistory.push(entry);

  let triggeredFreeWeapon = false;
  if (countOffensiveCards(run) === 0 && !run.pendingModalQueue.includes('free_weapon')) {
    run.pendingModalQueue.unshift('free_weapon');
    triggeredFreeWeapon = true;
  }

  return { ok: true, entry, triggeredFreeWeapon, wasOwned: reward.wasOwned, elixirText: reward.text };
}
