import { isCharacterUnlocked, canBuyCharacter } from '../sim/characters.mjs';
import { renderEntitySvg } from '../render/looks.mjs';

/**
 * Build view model for character select screen including buy/unlock-all availability.
 */
export function buildCharacterSelectViewModel({
  charactersData,
  saveState,
  unlockAll = false,
  selectedCharacterId = 'swordmaster',
}) {
  const unlockedIds = saveState?.unlockedCharacters || ['swordmaster'];
  const metaGold = saveState?.metaGold || 0;

  return {
    metaGold,
    unlockAll: Boolean(unlockAll),
    cards: (charactersData.characters || []).map((ch) => {
      const playable = isCharacterUnlocked({ id: ch.id, unlockedIds, unlockAll, charactersData });
      const canBuy = !playable && canBuyCharacter({ id: ch.id, metaGold, unlockedIds, charactersData });
      return {
        ...ch,
        playable,
        canBuy,
        selected: selectedCharacterId === ch.id,
      };
    }),
  };
}

/**
 * Build Pause overlay view model carrying current held cards with levels and ordered cut history.
 */
export function buildPauseViewModel(run) {
  const heldCards = [...(run.ownedCards?.values() || [])].map((owned) => ({
    cardId: owned.cardId,
    nameZh: owned.card?.nameZh || owned.cardId,
    type: owned.card?.type || 'weapon',
    level: owned.level,
    maxLevel: owned.card?.maxLevel || 5,
  }));

  const cutHistory = (run.cutsHistory || []).map((c) => ({
    cutIndex: c.cutIndex,
    nameZh: c.nameZh,
    layerIndex: c.layerIndex,
  }));

  return { heldCards, cutHistory };
}

/**
 * Render character cards onto Title/Select screen DOM.
 */
export function renderCharacterGridDom(doc, vm, { onSelect, onBuy }) {
  const grid = doc.getElementById('character-grid');
  const goldEl = doc.getElementById('meta-gold-display');
  if (goldEl) goldEl.textContent = String(vm.metaGold);
  if (!grid) return;

  grid.innerHTML = '';
  for (const ch of vm.cards) {
    const card = doc.createElement('div');
    card.className = `char-card paper-box${ch.selected ? ' selected' : ''}${ch.playable ? '' : ' locked'}`;
    card.innerHTML =
      `<div class="char-head">` +
      `<div class="char-art">${renderEntitySvg('character', ch, 48)}</div>` +
      `<div><strong>${ch.nameZh}</strong><p class="muted">${ch.titleZh}</p></div>` +
      `</div>` +
      `<p class="muted">生命 ${ch.maxHp} · 移速 ${ch.speed} · 护甲 ${ch.armor}</p>` +
      `<p>${ch.traitZh}</p>`;

    if (ch.playable) {
      const tag = doc.createElement('span');
      tag.className = 'char-tag';
      tag.textContent = ch.selected ? '已选定出战' : '点击选择';
      card.appendChild(tag);
      card.addEventListener('click', () => onSelect(ch.id));
    } else {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.disabled = !ch.canBuy;
      btn.textContent = ch.canBuy ? `花费 ${ch.cost} 金币解锁` : `需 ${ch.cost} 金币（或开试玩全解锁）`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onBuy(ch.id);
      });
      card.appendChild(btn);
    }

    grid.appendChild(card);
  }
}

/**
 * Sync Pause modal held-cards list and ordered cut history into DOM.
 */
export function renderPauseOverlayDom(doc, pauseVm) {
  const heldEl = doc.getElementById('pause-held-list');
  const cutEl = doc.getElementById('pause-cut-list');
  if (heldEl) {
    heldEl.innerHTML = pauseVm.heldCards.length
      ? pauseVm.heldCards.map((c) => `<li>${c.nameZh} · Lv.${c.level}/${c.maxLevel}</li>`).join('')
      : '<li>暂无卡牌</li>';
  }
  if (cutEl) {
    cutEl.innerHTML = pauseVm.cutHistory.length
      ? pauseVm.cutHistory.map((c) => `<li>#${c.cutIndex} [第${c.layerIndex}层] ${c.nameZh}</li>`).join('')
      : '<li>尚未剪卡</li>';
  }
}

/**
 * Sync the 4 persisted settings across both Title and Pause controls.
 */
export function syncSettingsControlsDom(doc, settings) {
  const pct = Math.round((settings.volume ?? 0.7) * 100);
  for (const prefix of ['title', 'pause']) {
    const vol = doc.getElementById(`${prefix}-volume`);
    const volLabel = doc.getElementById(`${prefix}-volume-val`);
    const mute = doc.getElementById(`${prefix}-mute`);
    const shake = doc.getElementById(`${prefix}-shake`);
    const holdMove = doc.getElementById(`${prefix}-hold-move`);
    const reduced = doc.getElementById(`${prefix}-reduced-motion`);

    if (vol) vol.value = String(pct);
    if (volLabel) volLabel.textContent = `${pct}%`;
    if (mute) mute.checked = Boolean(settings.muted);
    if (shake) shake.checked = settings.shake !== false;
    if (holdMove) holdMove.checked = settings.holdMouseMove !== false;
    if (reduced) reduced.checked = Boolean(settings.reducedMotion);
  }
}
