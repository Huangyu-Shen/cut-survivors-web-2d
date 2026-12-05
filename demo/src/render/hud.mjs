const HUD_CACHE_BY_DOC = new WeakMap();

/**
 * Format timer seconds into mm:ss string.
 */
export function formatClockMmSs(sec) {
  const total = Math.max(0, Math.floor(sec ?? 0));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Derive display-ready HUD snapshot by MUTATING a persistent run._hudSnapshot.
 * Avoids allocating a fresh object literal every frame — creates lazily if null.
 */
export function formatHudState(run, constants = {}, layersData = null) {
  let snap = run._hudSnapshot;
  if (!snap) {
    snap = {
      layerText: '',
      layerName: '',
      timerText: '',
      preRageSecLeft: 0,
      frenzyActive: false,
      level: 0,
      xp: 0,
      xpNext: 0,
      hp: 0,
      maxHp: 0,
      gold: 0,
      cutsLeft: 0,
      paused: false,
      boss: null,
    };
    run._hudSnapshot = snap;
  }

  const lt = run.clock?.layerT ?? 0;
  const frenzySec = constants.frenzyStartSec ?? 420;
  const warnWindow = constants.frenzyWarningSec ?? 10;
  const preRageSecLeft =
    run.phase === 'RUN' && !run.frenzyActive && lt >= frenzySec - warnWindow && lt < frenzySec
      ? Math.max(1, Math.ceil(frenzySec - lt))
      : 0;
  const totalLayers = run.totalLayers ?? 3;

  snap.layerText = `第 ${run.layerIndex}/${totalLayers} 层`;
  snap.layerName = layersData?.layers[run.layerIndex - 1]?.nameZh ?? snap.layerText;
  snap.timerText = formatClockMmSs(lt);
  snap.preRageSecLeft = preRageSecLeft;
  snap.frenzyActive = Boolean(run.frenzyActive);
  snap.level = run.player.level;
  snap.xp = run.player.xp;
  snap.xpNext = run.player.xpNext;
  snap.hp = Math.ceil(run.player.hp);
  snap.maxHp = Math.ceil(run.player.maxHp);
  snap.gold = run.gold;
  snap.cutsLeft = run.cutsLeft;
  snap.paused = Boolean(run.pauseManager?.isPaused());

  if (run.boss) {
    let bs = snap.boss;
    if (!bs) {
      bs = { nameZh: '', hp: 0, maxHp: 0, activeCutIndex: -1, cuts: [] };
      snap.boss = bs;
    }
    bs.nameZh = run.boss.nameZh;
    bs.hp = Math.ceil(run.boss.hp);
    bs.maxHp = Math.ceil(run.boss.maxHp);
    bs.activeCutIndex = run.boss.activeCutIndex;
    bs.cuts = run.boss.carriedCuts || [];
  } else {
    snap.boss = null;
  }

  return snap;
}

/**
 * Update HUD DOM elements, only writing textContent / styles when values actually change.
 * lastDomValues map tracks the last-written value per element id + property.
 */
function setDomValue(cache, id, prop, value) {
  const key = `${id}::${prop}`;
  if (cache.lastDomValues.get(key) === value) return;
  cache.lastDomValues.set(key, value);
  return true; // caller knows to update
}

export function syncHudDom(doc, hud, run, { nearPortal = false, nearMerchant = false, viewport = null } = {}) {
  let cache = HUD_CACHE_BY_DOC.get(doc);
  if (!cache) {
    cache = { els: new Map(), lastCutsKey: '', lastDomValues: new Map() };
    HUD_CACHE_BY_DOC.set(doc, cache);
  }
  const byId = (id) => {
    if (!cache.els.has(id)) {
      cache.els.set(id, doc.getElementById(id));
    }
    return cache.els.get(id);
  };

  // 状态栏跟着画面一起缩放
  const hudLayer = byId('hud-layer');
  if (viewport && hudLayer && setDomValue(cache, 'hud-layer', 'scale', viewport.scale)) {
    hudLayer.style.setProperty?.('--u', `${Math.max(0.55, viewport.scale)}px`);
  }

  const xpFill = byId('hud-xp-fill');
  const levelEl = byId('hud-level');
  if (xpFill) {
    const pctStr = `${Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpNext)) * 100)).toFixed(1)}%`;
    if (setDomValue(cache, 'hud-xp-fill', 'width', pctStr)) xpFill.style.width = pctStr;
  }
  const levelStr = `LV ${hud.level}`;
  if (levelEl && setDomValue(cache, 'hud-level', 'textContent', levelStr)) levelEl.textContent = levelStr;

  const layerEl = byId('hud-layer-name');
  const timerEl = byId('hud-timer');
  const goldEl = byId('hud-gold');
  const cutsEl = byId('hud-cuts');
  if (layerEl && setDomValue(cache, 'hud-layer-name', 'textContent', hud.layerName)) {
    layerEl.textContent = hud.layerName;
  }
  if (timerEl && setDomValue(cache, 'hud-timer', 'textContent', hud.timerText)) {
    timerEl.textContent = hud.timerText;
  }
  const goldStr = String(hud.gold);
  if (goldEl && setDomValue(cache, 'hud-gold', 'textContent', goldStr)) {
    goldEl.textContent = goldStr;
  }
  const cutsStr = `×${hud.cutsLeft}`;
  if (cutsEl && setDomValue(cache, 'hud-cuts', 'textContent', cutsStr)) {
    cutsEl.textContent = cutsStr;
  }

  const rageBadge = byId('hud-rage-badge');
  if (rageBadge) {
    let badgeText, shouldShow;
    if (hud.frenzyActive) {
      badgeText = '狂暴中';
      shouldShow = true;
    } else if (hud.preRageSecLeft > 0) {
      badgeText = `距离狂暴 ${hud.preRageSecLeft}s`;
      shouldShow = true;
    } else {
      shouldShow = false;
    }
    rageBadge.classList.toggle('hidden', !shouldShow);
    if (badgeText && setDomValue(cache, 'hud-rage-badge', 'textContent', badgeText)) {
      rageBadge.textContent = badgeText;
    }
  }

  const pausedBadge = byId('hud-paused-badge');
  if (pausedBadge) {
    pausedBadge.classList.toggle('hidden', !hud.paused);
  }

  const bossWidget = byId('hud-boss-widget');
  if (bossWidget) {
    if (hud.boss) {
      bossWidget.classList.remove('hidden');
      const nameEl = byId('hud-boss-name');
      const hpFillEl = byId('hud-boss-hp-fill');
      const cutsContainer = byId('hud-boss-cuts');
      if (nameEl && setDomValue(cache, 'hud-boss-name', 'textContent', hud.boss.nameZh)) {
        nameEl.textContent = hud.boss.nameZh;
      }
      if (hpFillEl) {
        const bPct = Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100));
        const bPctStr = `${bPct.toFixed(1)}%`;
        if (setDomValue(cache, 'hud-boss-hp-fill', 'width', bPctStr)) {
          hpFillEl.style.width = bPctStr;
        }
      }
      const cutsKey = `${hud.boss.cuts.map((c) => `${c.cutIndex}:${c.cardId}`).join(',')}:${hud.boss.activeCutIndex ?? 'none'}`;
      if (cutsContainer && cache.lastCutsKey !== cutsKey) {
        cache.lastCutsKey = cutsKey;
        cutsContainer.innerHTML = '';
        for (const c of hud.boss.cuts) {
          const span = doc.createElement('span');
          span.className = `boss-cut-chip${hud.boss.activeCutIndex === c.cutIndex ? ' active' : ''}`;
          span.textContent = c.nameZh;
          cutsContainer.appendChild(span);
        }
      }
      if (viewport && run.boss) placeBossPlate(bossWidget, run.boss, run.player, viewport);
    } else {
      cache.lastCutsKey = '';
      bossWidget.classList.add('hidden');
    }
  }

  const btnMerchant = byId('btn-interact-merchant');
  const btnPortal = byId('btn-interact-portal');
  if (btnMerchant) btnMerchant.classList.toggle('hidden', !nearMerchant);
  if (btnPortal) btnPortal.classList.toggle('hidden', !nearPortal);

  updateEdgeIndicator(byId('portal-indicator'), run.portal && run.phase === 'RUN' ? run.portal : null, run.player, viewport, '传送门');
  updateEdgeIndicator(byId('merchant-indicator'), run.merchant && run.phase === 'RUN' ? run.merchant : null, run.player, viewport, '商人');
}

// BOSS 名牌跟在它头顶；BOSS 跑出画面时名牌贴在画面边缘
function placeBossPlate(el, boss, player, viewport) {
  const s = viewport.scale;
  const x = viewport.offsetX + (boss.x - player.x + viewport.logicalWidth / 2) * s;
  const y = viewport.offsetY + (boss.y - player.y + viewport.logicalHeight / 2 - boss.radius * 1.3) * s;
  const u = Math.max(0.55, s);
  el.style.left = `${Math.max(150 * u, Math.min(viewport.cssWidth - 150 * u, x)).toFixed(0)}px`;
  el.style.top = `${Math.max(180 * u, Math.min(viewport.cssHeight - 20, y)).toFixed(0)}px`;
}

function updateEdgeIndicator(el, target, player, viewport, label) {
  if (!el || !target || !viewport) {
    if (el) el.classList.add('hidden');
    return;
  }
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.round(Math.hypot(dx, dy));
  if (dist < 420) {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');
  const ang = Math.atan2(dy, dx);
  const padX = viewport.cssWidth * 0.42;
  const padY = viewport.cssHeight * 0.4;
  const sx = viewport.cssWidth * 0.5 + Math.cos(ang) * padX;
  const sy = viewport.cssHeight * 0.5 + Math.sin(ang) * padY;
  el.style.left = `${Math.max(40, Math.min(viewport.cssWidth - 130, sx)).toFixed(0)}px`;
  el.style.top = `${Math.max(54, Math.min(viewport.cssHeight - 54, sy)).toFixed(0)}px`;
  el.textContent = `${label} ${dist}m`;
}
