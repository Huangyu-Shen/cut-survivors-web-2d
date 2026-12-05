import { formatClockMmSs } from '../render/hud.mjs';
import { computeMetaPayout } from '../storage/save.mjs';
import { describeDeath } from './report.mjs';

/**
 * Sync the non-blocking local-storage fallback banner from store state.
 */
export function syncStorageBannerDom(doc, saveStore) {
  const storageBanner = doc.getElementById('storage-banner');
  if (!storageBanner) return;
  if (!saveStore.storageOk) {
    storageBanner.textContent = saveStore.fallbackReasonZh;
    storageBanner.classList.remove('hidden');
  } else {
    storageBanner.classList.add('hidden');
  }
}

/**
 * Render WON / LOST settlement and death review BEFORE writing guarded persistence.
 */
export function finalizeAndPresentSettlement({ doc, run, saveStore, constants }) {
  const payoutGold = computeMetaPayout(run.gold, run.phase, constants);

  const modal = doc.getElementById('modal-settlement');
  const heading = doc.getElementById('settlement-heading');
  const subheading = doc.getElementById('settlement-subheading');
  const badge = doc.getElementById('settlement-outcome-badge');
  const statsEl = doc.getElementById('settlement-stats');
  const deathBox = doc.getElementById('settlement-death-review');
  const retryBtn = doc.getElementById('btn-retry-same');
  const backBtn = doc.getElementById('btn-back-title');

  if (heading) {
    heading.textContent = run.phase === 'WON' ? '三层通关 · 终律已断' : '试玩结束 · 遗憾陨落';
  }
  if (subheading) {
    subheading.textContent = `使用角色：${run.characterNameZh} · 带出局外金币 +${payoutGold}`;
  }
  if (badge) {
    badge.textContent = run.phase === 'WON' ? '胜利' : '失败';
  }

  if (statsEl) {
    const pCount = run.pickupsCount || { heal: 0, magnet: 0, nuke: 0 };
    statsEl.innerHTML =
      `<div class="paper-box"><strong>击杀数</strong><p>${run.killsTotal || 0}</p></div>` +
      `<div class="paper-box"><strong>剩余 / 带出金币</strong><p>${run.gold} / +${payoutGold}</p></div>` +
      `<div class="paper-box"><strong>剪卡总数 / 赏金收益</strong><p>${(run.cutsHistory || []).length} / ${run.bountyEarnedTotal || 0}</p></div>` +
      `<div class="paper-box"><strong>道具拾取（血/磁/炸）</strong><p>${pCount.heal} / ${pCount.magnet} / ${pCount.nuke}</p></div>`;
  }

  if (deathBox) {
    if (run.phase === 'LOST' && run.lastDeathSummary) {
      const d = run.lastDeathSummary;
      const words = describeDeath(run);
      deathBox.classList.remove('hidden');
      deathBox.innerHTML =
        `<h3>死亡回顾</h3>` +
        `<p>陨落于：第 ${d.layerIndex} 层 · ${words.phase}（${formatClockMmSs(d.elapsedLayerSec)}）</p>` +
        `<p>击杀者：${d.killer} | 伤害来源：${words.damage} | 同归于尽：${d.mutualKill ? '是' : '否'}</p>` +
        `<p>来源被剪卡：${words.cutCard}</p>`;
    } else {
      deathBox.classList.add('hidden');
      deathBox.innerHTML = '';
    }
  }

  if (retryBtn) retryBtn.disabled = false;
  if (backBtn) backBtn.disabled = false;
  if (modal) modal.classList.remove('hidden');

  const persistResult = saveStore.recordRunOutcome(run, constants);
  syncStorageBannerDom(doc, saveStore);
  return persistResult;
}
