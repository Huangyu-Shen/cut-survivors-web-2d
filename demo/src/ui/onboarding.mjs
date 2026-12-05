const TIP_DEFINITIONS = {
  move: {
    id: 'move',
    target: 'hud',
    textZh: '使用 WASD / 方向键移动（或按住左键朝光标移动），所有武器自动索敌释放。按 H 可随时打开速查。',
  },
  cut_cost: {
    id: 'cut_cost',
    target: 'modal',
    textZh: '剪掉的卡离开本局卡池，你立刻拿到回报；之后的 BOSS 会学它的招。',
  },
  portal: {
    id: 'portal',
    target: 'hud',
    textZh: '跟着画面边缘的传送门指示走过去，随时能召唤本层 BOSS：打得越早赏金越高，拖到 7 分钟会狂暴。',
  },
  merchant: {
    id: 'merchant',
    target: 'hud',
    textZh: '行商限时出现，走过去按 E 或点提示按钮打开柜台，买卡或回血。',
  },
  boss_shard: {
    id: 'boss_shard',
    target: 'hud',
    textZh: 'BOSS 身上放大圈起的那张卡，就是它马上要用的招：盯住红色预警区躲开！',
  },
  // === Task 4 新增指引 ===
  layer_enter_1: {
    id: 'layer_enter_1',
    target: 'hud',
    textZh: '第 1/3 层。升级时按 X 拿起剪刀，可以剪掉一张卡。',
  },
  layer_enter_2: {
    id: 'layer_enter_2',
    target: 'hud',
    textZh: '第 2/3 层。敌人更复杂，留意红色预警区！',
  },
  layer_enter_3: {
    id: 'layer_enter_3',
    target: 'hud',
    textZh: '第 3/3 层。最终层，敌人最强，保持移动！',
  },
  frenzy_warn: {
    id: 'frenzy_warn',
    target: 'hud',
    textZh: '距离狂暴只剩 10 秒！尽快召唤 BOSS！',
  },
  frenzy_start: {
    id: 'frenzy_start',
    target: 'hud',
    textZh: '狂暴开始！敌潮密度大幅提升，尽快击败 BOSS！',
  },
  boss_arrival: {
    id: 'boss_arrival',
    target: 'hud',
    textZh: 'BOSS 已降临！留意红色预警圈，避开它的 AOE 区域！',
  },
  elite_spawn: {
    id: 'elite_spawn',
    target: 'hud',
    textZh: '精英出现：它会预演你剪掉的卡牌，击败可获额外赏金！',
  },
  cut_charge_hint: {
    id: 'cut_charge_hint',
    target: 'hud',
    textZh: '本层还能剪卡：按 X 拿起剪刀，再点要剪的牌；BOSS 会学它的招。',
  },
};

const pct = (v) => Math.round(v * 100);

/** Layer arrival tip with the cut chances that layer actually grants. */
export function layerEnterText(layersData, layerIndex) {
  const layer = layersData.layers[layerIndex - 1];
  return `${layer.nameZh}。本层发 ${layer.cutChargesGranted} 次剪卡机会。`;
}

/** The cutting rules shown in the quick reference, written from the live data. */
export function cutRuleLines(layersData, constants) {
  const grants = layersData.layers.map((l) => l.cutChargesGranted).join(' / ');
  return [
    `第 1 / 2 / 3 层分别发 ${grants} 次剪卡机会，没用完的留到下一层，最多存 ${constants.maxCutChargesStored} 次。`,
    `剪掉的卡离开本局卡池，你立刻拿到金币 +${constants.cutGoldReward}：已经持有的卡升一级，没持有的换一项加成。`,
    `BOSS 带着最近剪的 ${constants.bossCutMoveCap} 张出场，学来的招伤害打 ${pct(constants.bossCutMoveDmgMult) / 10} 折；同一类卡剪得越多招越弱（每次乘 ${constants.cutDecay}，最低 ${pct(constants.cutDecayFloor)}%）。`,
    '召唤 BOSS 之后到它倒下之前不能剪卡。',
  ];
}

/**
 * Create FIFO onboarding bubble controller with modal cut-cost anchor separation.
 */
export function createOnboardingController({ seenFlags = {}, portalDelaySec = 8 } = {}) {
  const seen = { ...seenFlags };
  const hudQueue = [];
  let activeToast = null;
  let activeModalTip = null;
  let moveClearedAtElapsed = null;
  let lastRenderedToast = undefined;
  let lastRenderedModalTip = undefined;

  return {
    getSeenFlags() {
      return { ...seen };
    },
    getQueueLength() {
      return hudQueue.length + (activeToast ? 1 : 0) + (activeModalTip ? 1 : 0);
    },
    // #15 Clear all transient run state so new run doesn't carry stale toasts/modals.
    resetRunState() {
      hudQueue.length = 0;
      activeToast = null;
      activeModalTip = null;
      moveClearedAtElapsed = null;
      lastRenderedToast = undefined;
      lastRenderedModalTip = undefined;
    },
    canShowPortalAtStart({ elapsedSec = 0 } = {}) {
      if (seen.move && moveClearedAtElapsed !== null && elapsedSec >= moveClearedAtElapsed) {
        return true;
      }
      return elapsedSec >= portalDelaySec;
    },
    trigger(id, textZhOverride) {
      if (seen[id]) return false;
      const def = TIP_DEFINITIONS[id];
      if (!def) return false;
      seen[id] = true;

      const resolvedText = textZhOverride ?? def.textZh;
      if (def.target === 'modal') {
        activeModalTip = { ...def, textZh: resolvedText };
        return true;
      }

      hudQueue.push({ ...def, textZh: resolvedText, ttl: 6.0 });
      if (!activeToast) {
        activeToast = hudQueue.shift();
      }
      return true;
    },
    popActiveHudToast(elapsedSec = 0) {
      const current = activeToast;
      if (current?.id === 'move') {
        moveClearedAtElapsed = elapsedSec;
      }
      activeToast = hudQueue.shift() || null;
      return current;
    },
    clearModalTip() {
      activeModalTip = null;
    },
    step(dt, elapsedSec = 0) {
      if (activeToast) {
        activeToast.ttl -= dt;
        if (activeToast.ttl <= 0) {
          this.popActiveHudToast(elapsedSec);
        }
      } else if (hudQueue.length > 0) {
        activeToast = hudQueue.shift();
      }
    },
    renderDom(doc) {
      if (lastRenderedToast !== activeToast) {
        lastRenderedToast = activeToast;
        const qEl = doc.getElementById('onboarding-queue');
        if (qEl) {
          qEl.innerHTML = '';
          if (activeToast) {
            const item = doc.createElement('div');
            item.className = 'onboarding-toast';
            item.textContent = activeToast.textZh;
            item.onclick = () => this.popActiveHudToast();
            qEl.appendChild(item);
          }
        }
      }
      if (lastRenderedModalTip !== activeModalTip) {
        lastRenderedModalTip = activeModalTip;
        const cutTipEl = doc.getElementById('levelup-cut-tip');
        if (cutTipEl) {
          if (activeModalTip) {
            cutTipEl.textContent = activeModalTip.textZh;
            cutTipEl.classList.remove('hidden');
          } else {
            cutTipEl.classList.add('hidden');
          }
        }
      }
    },
  };
}
