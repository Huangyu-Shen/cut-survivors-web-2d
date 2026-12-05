import { formatClockMmSs } from '../render/hud.mjs';

let _copyInFlight = null;

const PHASE_ZH = { RUN: '野外', BOSS_ACTIVE: 'BOSS 战', crash: '程序出错' };
const DAMAGE_ZH = {
  contact: '碰撞',
  projectile: '远程弹',
  explosion: '爆炸',
  elite_cut_move: '精英用出你剪掉的招',
  boss_cut_move: 'BOSS 用出你剪掉的招',
  boss_signature_move: 'BOSS 本体招式',
};

/**
 * Player-facing wording of the last death: phase, damage source and the cut card behind it.
 */
export function describeDeath(run) {
  const d = run.lastDeathSummary;
  const card = (run.cutsHistory || []).find((c) => c.cardId === d.sourceCard);
  return {
    phase: PHASE_ZH[d.phaseAtDeath] || '野外',
    damage: DAMAGE_ZH[d.damageSource] || '其他伤害',
    cutCard: d.sourceCard ? `${card?.nameZh || d.sourceCard}${d.cutIndex ? `（第 ${d.cutIndex} 剪）` : ''}` : '无',
  };
}

/**
 * Format a compact, readable Simplified Chinese playtest report for Discord/WeChat sharing.
 */
export function formatPlaytestReport(run) {
  const outcomeZh = run.phase === 'WON' ? '通关胜利 (WON)' : '阵亡失败 (LOST)';
  const layerLines = (run.layerTimesSec || []).map(
    (lt) => `  - 第 ${lt.layerIndex} 层：${formatClockMmSs(lt.elapsedSec)}（${lt.frenzied ? '曾触发狂暴' : '未触发狂暴'}）`
  );
  const cutLines = (run.cutsHistory || []).length
    ? run.cutsHistory.map((c) => `  #${c.cutIndex} ${c.nameZh} [第${c.layerIndex}层] (${c.cardId})`)
    : ['  （本局未剪卡）'];
  const buildLines = [...(run.ownedCards?.values() || [])].map(
    (o) => `  - ${o.card?.nameZh || o.cardId} Lv.${o.level}`
  );

  const lines = [
    '=== 《断律斩魂》测试战报 ===',
    `角色：${run.characterNameZh} | 结果：${outcomeZh} | 种子：${run.seed} | 剩余金币：${run.gold}`,
    '各层耗时：',
    ...(layerLines.length ? layerLines : ['  （无记录）']),
    '按序剪卡：',
    ...cutLines,
    '最终构筑：',
    ...(buildLines.length ? buildLines : ['  （无卡牌）']),
  ];

  if (run.phase === 'LOST' && run.lastDeathSummary) {
    const d = run.lastDeathSummary;
    const words = describeDeath(run);
    lines.push('死亡回顾：');
    lines.push(`  - 层级/阶段：第 ${d.layerIndex} 层 · ${words.phase}（${formatClockMmSs(d.elapsedLayerSec)}）`);
    lines.push(`  - 击杀者：${d.killer} | 伤害来源：${words.damage}`);
    lines.push(`  - 来源被剪卡：${words.cutCard} | 同归于尽：${d.mutualKill ? '是' : '否'}`);
  }

  return lines.join('\n');
}

/**
 * Copy playtest report via navigator.clipboard with automatic selected <textarea> fallback on rejection.
 */
export async function copyReportWithFallback({ text, clipboard = null, doc }) {
  // #29 Re-entry guard: bail if a prior copy is still in flight.
  if (_copyInFlight && !_copyInFlight.settled) return { copiedByApi: false, fallbackShown: false, aborted: true };
  const promise = (async () => {
    const cb = clipboard ?? (typeof navigator !== 'undefined' ? navigator.clipboard : null);
    const fallbackBox = doc.getElementById('report-fallback-box');
    const statusEl = doc.getElementById('report-copy-status');
    const textarea = doc.getElementById('report-textarea');

    if (textarea) {
      textarea.value = text;
    }

    const isModalHidden = () => Boolean(doc.getElementById('modal-settlement')?.classList?.contains('hidden'));

    if (cb && typeof cb.writeText === 'function') {
      try {
        await cb.writeText(text);
        if (isModalHidden()) return { copiedByApi: false, fallbackShown: false, aborted: true };
        if (statusEl) statusEl.textContent = '已复制到剪贴板，可直接粘贴发给作者！';
        if (fallbackBox) fallbackBox.classList.remove('hidden');
        return { copiedByApi: true, fallbackShown: false };
      } catch {
        if (isModalHidden()) return { copiedByApi: false, fallbackShown: false, aborted: true };
      }
    }

    if (fallbackBox) fallbackBox.classList.remove('hidden');
    if (statusEl) statusEl.textContent = '当前浏览环境限制自动写入剪贴板，请按 Ctrl+C 手动复制下方全选内容：';
    if (textarea) {
      if (typeof textarea.focus === 'function') textarea.focus();
      if (typeof textarea.select === 'function') textarea.select();
    }
    return { copiedByApi: false, fallbackShown: true };
  })();
  _copyInFlight = promise;
  return promise;
}
