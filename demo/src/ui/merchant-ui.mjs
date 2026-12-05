import { cardFaceHtml } from './levelup.mjs';

/**
 * Build merchant counter view model preserving sold-out state and disabled checks.
 */
export function buildMerchantViewModel({ run, constants = {} }) {
  const m = run.merchant;
  const healCost = constants.merchantHealCost || 50;
  const refreshCost = constants.merchantRefreshCost || 25;
  const isFullHp = run.player.hp >= run.player.maxHp;

  return {
    gold: run.gold,
    healCost,
    refreshCost,
    canHeal: !isFullHp && run.gold >= healCost,
    isFullHp,
    canRefresh: run.gold >= refreshCost,
    offers: (m?.offers || []).map((o, idx) => ({
      index: idx,
      card: o.card,
      price: o.price,
      sold: Boolean(o.sold),
      affordable: !o.sold && run.gold >= o.price,
    })),
  };
}

/**
 * Render merchant counter modal into DOM.
 */
export function renderMerchantModalDom(doc, vm, { onBuyCard, onHeal, onRefresh, onLeave }) {
  const modal = doc.getElementById('modal-merchant');
  const goldEl = doc.getElementById('merchant-gold');
  const healBtn = doc.getElementById('btn-merchant-heal');
  const refreshBtn = doc.getElementById('btn-merchant-refresh');
  const leaveBtn = doc.getElementById('btn-merchant-leave');
  const grid = doc.getElementById('merchant-cards');

  if (!modal || !grid) return;
  modal.classList.remove('hidden');
  if (goldEl) goldEl.textContent = String(vm.gold);

  if (healBtn) {
    healBtn.disabled = !vm.canHeal;
    healBtn.textContent = vm.isFullHp ? '生命已满 (不可购买)' : `回复 15% 最大生命 (${vm.healCost} 金)`;
    healBtn.onclick = () => onHeal();
  }
  if (refreshBtn) {
    refreshBtn.disabled = !vm.canRefresh;
    refreshBtn.onclick = () => onRefresh();
  }
  if (leaveBtn) {
    leaveBtn.onclick = () => onLeave();
  }

  grid.innerHTML = '';
  for (const item of vm.offers) {
    const c = item.card;
    const cardEl = doc.createElement('div');
    cardEl.className = `offer-card paper${item.sold ? ' sold' : ''}`;
    const btnText = item.sold ? '已售罄' : item.affordable ? `购买 (${item.price} 金)` : `金币不足 (${item.price} 金)`;

    cardEl.innerHTML = cardFaceHtml(c, { key: item.index + 1, levelLabel: `${item.price} 金` });

    const buyBtn = doc.createElement('button');
    buyBtn.type = 'button';
    buyBtn.className = 'btn btn-primary';
    buyBtn.disabled = item.sold || !item.affordable;
    buyBtn.textContent = btnText;
    buyBtn.onclick = () => onBuyCard(item.index);
    cardEl.appendChild(buyBtn);

    grid.appendChild(cardEl);
  }
}
