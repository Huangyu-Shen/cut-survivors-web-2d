import { getNextRerollCost } from '../sim/upgrade.mjs';
import { canCutCard, previewCutReward } from '../sim/cut.mjs';
import { renderCardSvg } from '../render/looks.mjs';

/** Player-facing names of the card types. */
export const TYPE_ZH = { weapon: '武器', summon: '召唤', passive: '被动', economy: '经济' };

/**
 * Build level-up / free-weapon / cut-mode modal view model cleanly for tests and DOM rendering.
 */
export function buildLevelUpViewModel({ run, mode = 'levelup', offers = [], cutMode = false, constants = {} }) {
  const isFreeWeapon = mode === 'free_weapon';
  const cutCheck = isFreeWeapon
    ? { allowed: false, reasonZh: '补给选武器期间不可剪卡' }
    : canCutCard(run);

  const rerollCost = isFreeWeapon ? null : getNextRerollCost(run, constants);
  const canReroll = rerollCost !== null && run.gold >= rerollCost;

  return {
    mode,
    isFreeWeapon,
    isEmpty: offers.length === 0,
    cutMode: cutCheck.allowed ? Boolean(cutMode) : false,
    canCut: cutCheck.allowed,
    cutDisabledReason: cutCheck.allowed ? '' : cutCheck.reasonZh,
    cutsLeft: run.cutsLeft || 0,
    rerollCost,
    canReroll,
    offers: offers.map((card, index) => {
      const owned = run.ownedCards.get(card.id);
      const nextLv = owned ? Math.min(card.maxLevel, owned.level + 1) : 1;
      const reward = cutCheck.allowed ? previewCutReward(run, card, { constants }) : null;
      return {
        index,
        card,
        typeZh: TYPE_ZH[card.type] || '卡牌',
        levelLabel: owned ? `Lv.${owned.level} → Lv.${nextLv}` : '新卡 Lv.1',
        cutRewardText: reward ? `${reward.text} · 金币 +${reward.gold}` : '',
      };
    }),
  };
}

/**
 * Inner HTML of a big paper card, shared by the level-up table and the merchant shelf.
 */
export function cardFaceHtml(card, { key, levelLabel }) {
  return (
    `<div class="offer-head"><span class="offer-key">${key}</span>` +
    `<span class="offer-meta"><span>${TYPE_ZH[card.type] || '卡牌'} · ${card.tier} 档</span><strong>${levelLabel}</strong></span></div>` +
    `<div class="offer-art">${renderCardSvg(card, 156)}</div>` +
    `<h3>${card.nameZh}</h3>` +
    `<p class="offer-core">${card.coreZh}</p>` +
    `<p class="offer-upgrade">${card.lvDescZh}</p>`
  );
}

/**
 * Render level-up cards and header controls into DOM.
 */
export function renderLevelUpModalDom(
  doc,
  vm,
  { onPickCard, onCutCard, onToggleCut, onReroll, onEmptyContinue }
) {
  const modal = doc.getElementById('modal-levelup');
  const titleEl = doc.getElementById('levelup-title');
  const subEl = doc.getElementById('levelup-subtitle');
  const cutsEl = doc.getElementById('levelup-cuts-left');
  const rerollBtn = doc.getElementById('btn-levelup-reroll');
  const cutBtn = doc.getElementById('btn-levelup-cut-mode');
  const grid = doc.getElementById('levelup-cards');
  const emptyWrap = doc.getElementById('levelup-empty-wrap');
  const continueBtn = doc.getElementById('btn-levelup-continue');

  if (!modal || !grid) return;
  modal.classList.remove('hidden');

  const warnEl = doc.getElementById('levelup-warning');
  const keysEl = doc.getElementById('levelup-keys');
  const cutsWrap = doc.getElementById('levelup-scissors');
  modal.classList.toggle('cut-mode', vm.cutMode);

  if (titleEl) {
    titleEl.textContent = vm.isFreeWeapon
      ? '补一把武器'
      : vm.cutMode
        ? '剪哪一张？'
        : vm.canCut ? '剪，还是留？' : '升级三选一';
  }
  if (subEl) {
    subEl.textContent = vm.isFreeWeapon
      ? '手上已经没有能进攻的卡，白送一把。'
      : vm.cutMode ? '点要剪的那张牌，你会立刻拿到牌上写的回报。' : '选一张让自己变强；';
  }
  if (warnEl) {
    warnEl.textContent = vm.isFreeWeapon
      ? ''
      : vm.cutMode ? '剪掉以后，BOSS 会学它的招。' : vm.canCut ? '剪掉一张，BOSS 会学它的招。' : vm.cutDisabledReason;
  }
  if (keysEl) {
    const keys = [vm.cutMode ? '[1] [2] [3] 剪这张' : '[1] [2] [3] 选卡'];
    if (vm.canCut) keys.push(vm.cutMode ? '[X] / [Esc] 放下剪刀' : '[X] 拿起剪刀');
    if (!vm.isFreeWeapon && vm.rerollCost !== null) keys.push(`[R] 刷新 ${vm.rerollCost} 金`);
    keysEl.textContent = keys.join('　　');
    keysEl.classList.toggle('hidden', vm.isEmpty);
  }
  if (cutsWrap) cutsWrap.classList.toggle('hidden', vm.isFreeWeapon);
  if (cutsEl) cutsEl.textContent = String(vm.cutsLeft);

  if (rerollBtn) {
    rerollBtn.classList.toggle('hidden', vm.isFreeWeapon);
    rerollBtn.disabled = !vm.canReroll;
    rerollBtn.textContent = vm.rerollCost === null ? '刷新已达上限' : `刷新 [R] · ${vm.rerollCost} 金`;
    rerollBtn.onclick = () => onReroll();
  }

  if (cutBtn) {
    cutBtn.classList.toggle('hidden', vm.isFreeWeapon);
    cutBtn.disabled = !vm.canCut;
    cutBtn.classList.toggle('active', vm.cutMode);
    cutBtn.textContent = vm.canCut
      ? (vm.cutMode ? '放下剪刀 [X]' : '拿起剪刀 [X]')
      : vm.cutDisabledReason;
    cutBtn.onclick = () => onToggleCut();
  }

  if (emptyWrap) {
    emptyWrap.classList.toggle('hidden', !vm.isEmpty);
  }
  if (continueBtn) {
    continueBtn.onclick = () => onEmptyContinue();
  }

  grid.innerHTML = '';
  for (const item of vm.offers) {
    const c = item.card;
    const div = doc.createElement('div');
    div.className = 'offer-card paper';
    const bossBlock = vm.isFreeWeapon
      ? ''
      : `<div class="boss-learns"><b>若剪掉 · BOSS 会</b><span>${c.bossDescZh}</span></div>`;
    const reward = item.cutRewardText ? `<p class="cut-reward">剪掉你得到：${item.cutRewardText}</p>` : '';

    div.innerHTML = cardFaceHtml(c, { key: item.index + 1, levelLabel: item.levelLabel }) + bossBlock + reward;

    div.onclick = () => (vm.cutMode ? onCutCard(item.index) : onPickCard(item.index));
    grid.appendChild(div);
  }
}
