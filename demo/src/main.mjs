import { createRunState } from './sim/state.mjs';
import { runHeadlessThreeLayerSimulation } from './sim/headless.mjs';
import { createInputState, screenToLogicalCenter } from './sim/input.mjs';
import { getCharacterCatalog, buyCharacter } from './sim/characters.mjs';
import { buildRunCardPool, installCard } from './sim/cards.mjs';
import { rollLevelUpOffers, rerollOffers, rollFreeWeaponOffers } from './sim/upgrade.mjs';
import { executeCutCard, bossCarriedCuts } from './sim/cut.mjs';
import { isPlayerNearMerchant, buyMerchantCard, buyMerchantHeal, refreshMerchantShelf } from './sim/merchant.mjs';
import { ensurePortalSpawned, isPlayerNearPortal, resolveInteractAction } from './sim/portal.mjs';
import { stepWorld } from './sim/world.mjs';
import { assertHueGuard } from './render/palette.mjs';
import { createVfxState, triggerHitSpark, triggerScreenShake, stepVfx, consumeFxEvents } from './render/vfx.mjs';
import { startCutSequence, consumeCutSequenceKey } from './render/cut-sequence.mjs';
import { computeViewportLayout, renderWorld } from './render/renderer.mjs';
import { formatHudState, syncHudDom } from './render/hud.mjs';
import { createSfxEngine } from './audio/sfx.mjs';
import { createSaveStore } from './storage/save.mjs';
import {
  buildCharacterSelectViewModel,
  buildPauseViewModel,
  renderCharacterGridDom,
  renderPauseOverlayDom,
  syncSettingsControlsDom,
} from './ui/screens.mjs';
import { buildLevelUpViewModel, renderLevelUpModalDom, TYPE_ZH } from './ui/levelup.mjs';
import { buildMerchantViewModel, renderMerchantModalDom } from './ui/merchant-ui.mjs';
import { createOnboardingController, layerEnterText, cutRuleLines } from './ui/onboarding.mjs';
import { formatPlaytestReport, copyReportWithFallback } from './ui/report.mjs';
import { finalizeAndPresentSettlement, syncStorageBannerDom } from './ui/settlement.mjs';

export { runHeadlessThreeLayerSimulation };

/**
 * Create and mount the browser single-file application controller.
 */
export function createGameApp({ doc, win, canvas, data, storage = null, clipboard = null, sfxEngine = null }) {
  const { constants, enemiesData, layersData, charactersData, cardsData } = data;
  assertHueGuard(constants.palette);

  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const charMap = getCharacterCatalog(charactersData);
  const saveStore = createSaveStore({ storage, maxHistory: constants.maxHistoryEntries || 10 });
  let saveState = saveStore.load();

  const sfx = sfxEngine || createSfxEngine();
  sfx.setVolume(saveState.settings.volume);
  sfx.setMuted(saveState.settings.muted);

  const vfx = createVfxState();
  const onboarding = createOnboardingController({
    seenFlags: saveState.seenOnboarding,
    portalDelaySec: constants.onboardingPortalDelaySec || 8,
  });

  let selectedCharId = saveState.unlockedCharacters[0] || 'swordmaster';
  let run = null;
  let input = createInputState();
  let viewport = computeViewportLayout(win.innerWidth, win.innerHeight, win.devicePixelRatio, constants);

  let activeModal = null;
  let modalOffers = [];
  let cutMode = false;
  let settlementRecorded = false;
  let quickRefPrevModal = null;
  let lastBossCastStartedAt = null;

  // Task 4: onboarding state-change trackers — 检测 sim 层状态变化以触发指引
  let _prevLayerIndex = 0;
  let _prevFrenzyActive = false;
  let _prevPreRageSecLeft = 0;
  let _prevBossExists = false;
  let _eliteNotified = false;

  const MODAL_IDS = ['modal-levelup', 'modal-merchant', 'modal-pause', 'modal-quickref', 'modal-settlement', 'report-fallback-box'];

  function closeAllModals() {
    for (const id of MODAL_IDS) {
      doc.getElementById(id)?.classList.add('hidden');
    }
    activeModal = null;
    quickRefPrevModal = null;
    cutMode = false;
    onboarding.clearModalTip();
  }

  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    viewport = computeViewportLayout(win.innerWidth, win.innerHeight, win.devicePixelRatio, constants);
    canvas.width = viewport.backingWidth;
    canvas.height = viewport.backingHeight;
  }

  const cutRulesEl = doc.getElementById('qr-cut-rules');
  if (cutRulesEl) cutRulesEl.innerHTML = cutRuleLines(layersData, constants).map((line) => `<p>${line}</p>`).join('');

  function persistOnboardingIfNeeded() {
    saveState.seenOnboarding = onboarding.getSeenFlags();
    saveStore.save(saveState);
  }

  function updateSettings(patch) {
    saveState.settings = { ...saveState.settings, ...patch };
    sfx.setVolume(saveState.settings.volume);
    sfx.setMuted(saveState.settings.muted);
    syncSettingsControlsDom(doc, saveState.settings);
    saveStore.save(saveState);
  }

  function refreshTitleScreen() {
    const unlockToggle = doc.getElementById('toggle-unlock-all');
    if (unlockToggle) unlockToggle.checked = Boolean(saveState.unlockAllDemo);
    let vm = buildCharacterSelectViewModel({
      charactersData,
      saveState,
      unlockAll: Boolean(saveState.unlockAllDemo),
      selectedCharacterId: selectedCharId,
    });
    const selectedVm = vm.cards.find((c) => c.id === selectedCharId);
    if (!selectedVm || !selectedVm.playable) {
      selectedCharId = vm.cards.find((c) => c.playable)?.id || 'swordmaster';
      vm = buildCharacterSelectViewModel({
        charactersData,
        saveState,
        unlockAll: Boolean(saveState.unlockAllDemo),
        selectedCharacterId: selectedCharId,
      });
    }
    renderCharacterGridDom(doc, vm, {
      onSelect: (id) => {
        selectedCharId = id;
        refreshTitleScreen();
      },
      onBuy: (id) => {
        const bought = buyCharacter({
          id,
          metaGold: saveState.metaGold,
          unlockedIds: saveState.unlockedCharacters,
          charactersData,
        });
        if (bought.ok) {
          saveState.metaGold = bought.metaGold;
          saveState.unlockedCharacters = bought.unlockedIds;
          selectedCharId = id;
          saveStore.save(saveState);
          refreshTitleScreen();
        }
      },
    });
    const historyEl = doc.getElementById('title-history');
    if (historyEl) {
      historyEl.textContent = saveState.history.length
        ? `最近战绩：${saveState.history[0].characterNameZh} · ${saveState.history[0].outcome === 'WON' ? '胜利' : '失败'} (第${saveState.history[0].layerIndex}层)`
        : '尚无历史战绩';
    }
    syncSettingsControlsDom(doc, saveState.settings);
    syncStorageBannerDom(doc, saveStore);
  }

  function startNewRun(charId = selectedCharId) {
    sfx.unlock();
    selectedCharId = charId;
    settlementRecorded = false;
    lastBossCastStartedAt = null;
    closeAllModals();
    input = createInputState();
    run = createRunState({
      seed: Math.floor((Date.now() % 100000000) || 1),
      characterId: charId,
      constants,
      charactersData,
      layersData,
    });
    // #25 periodicCardStates alias for cross-module consistency.
    run.periodicCardStates = run.passiveTriggersState ?? new Map();
    // #24 Object pool initialization for enemies and enemyProjectiles.
    run._enemyFree = [];
    run._projFree = [];
    // #10c HUD DOM write gating tracker.
    run._hudLastDomValues = {};
    // #10c SFX hit counter for throttling.
    run._totalHitsPlayedSfx = 0;
    // #15 Clear stale onboarding state from previous run.
    onboarding.resetRunState();
    run.pauseManager.remove('blur');
    const charDef = charMap.get(charId) || charMap.get('swordmaster');
    run.cardPool = buildRunCardPool({
      allCards: cardsData.cards,
      startingWeaponId: charDef.startingWeaponId,
      rng: run.rng,
      constants,
    });
    installCard(run, cardById.get(charDef.startingWeaponId));

    doc.getElementById('screen-title')?.classList.add('hidden');
    doc.getElementById('hud-layer')?.classList.remove('hidden');

    if (onboarding.trigger('move')) {
      persistOnboardingIfNeeded();
    }

    // Task 4: 每层进入指引 — 重置跟踪器 + 触发 layer_enter tip
    _prevLayerIndex = run.layerIndex;
    _prevFrenzyActive = false;
    _prevPreRageSecLeft = 0;
    _prevBossExists = false;
    _eliteNotified = false;
    if (run.layerIndex >= 1 && run.layerIndex <= 3) {
      if (onboarding.trigger(`layer_enter_${run.layerIndex}`, layerEnterText(layersData, run.layerIndex))) {
        persistOnboardingIfNeeded();
      }
    }
  }

  function returnToTitle() {
    // #12 Clear all pause reasons before nulling run.
    if (run) run.pauseManager.clearAll();
    run = null;
    lastBossCastStartedAt = null;
    closeAllModals();
    doc.getElementById('hud-layer')?.classList.add('hidden');
    doc.getElementById('screen-title')?.classList.remove('hidden');
    refreshTitleScreen();
  }

  function closeModal(reason, domId) {
    doc.getElementById(domId)?.classList.add('hidden');
    if (run && reason) run.pauseManager.remove(reason);
    activeModal = null;
    cutMode = false;
    onboarding.clearModalTip();
  }

  // 选中的牌升起并盖章，其余两张被撕走，约 0.7 秒后才真正装上。减弱动效时直接装上。
  const PICK_ANIM_MS = 700;
  let pickLock = false;

  function pickModalOffer(idx) {
    const picked = modalOffers[idx];
    if (!picked || pickLock) return;
    const modal = doc.getElementById('modal-levelup');
    const cards = modal?.querySelectorAll ? Array.from(modal.querySelectorAll('.offer-card')) : [];
    const finish = () => {
      pickLock = false;
      modal?.classList.remove('picking');
      if (!run || !activeModal) return;
      installCard(run, picked);
      closeModal(activeModal, 'modal-levelup');
    };
    if (saveState.settings.reducedMotion || cards.length === 0 || !cards[idx]?.classList) {
      finish();
      return;
    }
    pickLock = true;
    modal.classList.add('picking');
    cards.forEach((el, i) => el.classList.add(i === idx ? 'chosen' : 'dropped'));
    win.setTimeout(finish, PICK_ANIM_MS);
  }

  function cutModalOffer(idx) {
    const target = modalOffers[idx];
    if (!target) return;
    const shown = buildLevelUpViewModel({ run, mode: activeModal, offers: modalOffers, cutMode: true, constants }).offers[idx];
    const result = executeCutCard(run, target, { constants });
    if (!result.ok) return;
    sfx.play('cut');
    startCutSequence(vfx, {
      card: target,
      entry: result.entry,
      cardIndex: idx,
      levelLabel: shown.levelLabel,
      typeZh: TYPE_ZH[target.type] || '卡牌',
      boss: enemiesData.bosses.find((b) => b.layerIndex === run.layerIndex) || enemiesData.bosses[0],
      carriedCuts: bossCarriedCuts(run, constants),
      reducedMotion: Boolean(saveState.settings.reducedMotion),
      constants,
    });
    run.pauseManager.add('cut_anim');
    syncCutOverlay();
    closeModal(activeModal, 'modal-levelup');
  }

  // 演出期间盖一层接住点击，并藏起状态栏
  function syncCutOverlay() {
    const playing = Boolean(vfx.cutAnim);
    doc.getElementById('cut-overlay')?.classList.toggle('hidden', !playing);
    doc.getElementById('game-shell')?.classList.toggle('in-cut', playing);
  }

  function skipCutByPointer(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    vfx.cutAnim = null;
    syncCutOverlay();
  }

  function rerollModalOffers() {
    if (pickLock) return;
    const res = rerollOffers(run, { constants, currentOffers: modalOffers });
    if (res.ok) {
      modalOffers = res.offers;
      drawLevelUpDom();
    }
  }

  function openLevelUpModal(mode) {
    // #16 Unified guard matching openPauseModal.
    if (!run || activeModal || run.phase === 'WON' || run.phase === 'LOST') return;
    activeModal = mode;
    cutMode = false;
    run.rerollCountThisModal = 0;
    modalOffers = mode === 'free_weapon' ? rollFreeWeaponOffers(run) : rollLevelUpOffers(run);
    run.pauseManager.add(mode);
    if (mode === 'levelup' && run.cutsLeft > 0 && run.phase !== 'BOSS_ACTIVE') {
      if (onboarding.trigger('cut_cost')) persistOnboardingIfNeeded();
      // Task 4 / F-2: 动态剪卡次数 toast（用 cutsLeft 替换模板里的 N）
      const dynamicText = `本层还能剪 ${run.cutsLeft} 张：按 X 拿起剪刀，再点要剪的牌，BOSS 会学它的招。`;
      if (onboarding.trigger('cut_charge_hint', dynamicText)) persistOnboardingIfNeeded();
    }
    drawLevelUpDom();
    sfx.play('levelup');
  }

  function drawLevelUpDom() {
    const vm = buildLevelUpViewModel({ run, mode: activeModal, offers: modalOffers, cutMode, constants });
    onboarding.renderDom(doc);
    renderLevelUpModalDom(doc, vm, {
      onPickCard: pickModalOffer,
      onCutCard: cutModalOffer,
      onToggleCut: () => {
        if (pickLock) return;
        cutMode = !cutMode;
        drawLevelUpDom();
      },
      onReroll: rerollModalOffers,
      onEmptyContinue: () => closeModal(activeModal, 'modal-levelup'),
    });
  }

  function openMerchantModal() {
    // #16 Unified guard matching openPauseModal + merchant-specific null checks.
    if (!run || activeModal || !run.merchant || run.phase === 'WON' || run.phase === 'LOST') return;
    run.pendingModalQueue = run.pendingModalQueue.filter((m) => m !== 'merchant');
    activeModal = 'merchant';
    run.pauseManager.add('merchant');
    sfx.play('merchant');
    drawMerchantDom();
  }

  function drawMerchantDom() {
    const vm = buildMerchantViewModel({ run, constants });
    renderMerchantModalDom(doc, vm, {
      onBuyCard: (slot) => {
        if (buyMerchantCard(run, slot).ok) {
          sfx.play('pickup');
          drawMerchantDom();
        }
      },
      onHeal: () => {
        if (buyMerchantHeal(run, constants, run.player.maxHp).ok) {
          sfx.play('pickup');
          drawMerchantDom();
        }
      },
      onRefresh: () => {
        if (refreshMerchantShelf(run, cardsData.cards, constants).ok) {
          sfx.play('merchant');
          drawMerchantDom();
        }
      },
      onLeave: () => closeModal('merchant', 'modal-merchant'),
    });
  }

  function openPauseModal() {
    if (!run || activeModal || run.phase === 'WON' || run.phase === 'LOST') return;
    activeModal = 'pause';
    run.pauseManager.add('manual_pause');
    renderPauseOverlayDom(doc, buildPauseViewModel(run));
    syncSettingsControlsDom(doc, saveState.settings);
    doc.getElementById('modal-pause')?.classList.remove('hidden');
  }

  function toggleQuickRef() {
    // #5 Bail when settlement is open or run is in terminal phases.
    if (run?.phase === 'WON' || run?.phase === 'LOST' || activeModal === 'settlement') return;
    const modal = doc.getElementById('modal-quickref');
    if (!modal) return;
    if (activeModal === 'quickref') {
      modal.classList.add('hidden');
      if (run) run.pauseManager.remove('quick_ref');
      activeModal = quickRefPrevModal;
      quickRefPrevModal = null;
      return;
    }
    quickRefPrevModal = activeModal;
    activeModal = 'quickref';
    if (run) run.pauseManager.add('quick_ref');
    modal.classList.remove('hidden');
  }

  function handleLevelUpKeydown(code) {
    if (pickLock) return;
    if (code === 'Escape' || code === 'KeyX') {
      if (activeModal === 'levelup' && cutMode) {
        cutMode = false;
        drawLevelUpDom();
      } else if (code === 'KeyX' && activeModal === 'levelup') {
        cutMode = true;
        drawLevelUpDom();
      }
      return;
    }
    if (code === 'KeyR' && activeModal === 'levelup') {
      rerollModalOffers();
      return;
    }
    const keyMap = { Digit1: 0, Digit2: 1, Digit3: 2 };
    const idx = keyMap[code];
    if (idx === undefined || !modalOffers[idx]) return;
    if (cutMode) cutModalOffer(idx);
    else pickModalOffer(idx);
  }

  function updateMouseLogicalPos(ev) {
    const rawRect = canvas.getBoundingClientRect();
    const adjRect = viewport?.drawWidth > 0 && viewport?.drawHeight > 0
      ? {
          left: (rawRect.left || 0) + (viewport.offsetX || 0),
          top: (rawRect.top || 0) + (viewport.offsetY || 0),
          width: viewport.drawWidth,
          height: viewport.drawHeight,
        }
      : rawRect;
    const pos = screenToLogicalCenter(
      ev.clientX,
      ev.clientY,
      adjRect,
      viewport.logicalWidth,
      viewport.logicalHeight
    );
    input.mouseLogicalX = pos.x;
    input.mouseLogicalY = pos.y;
  }

  function bindSettingsHandlers() {
    const bindInput = (id, fn) => {
      const el = doc.getElementById(id);
      if (el) el.addEventListener('input', fn);
      if (el && el.type === 'checkbox') el.addEventListener('change', fn);
    };

    for (const prefix of ['title', 'pause']) {
      bindInput(`${prefix}-volume`, (ev) => updateSettings({ volume: Number(ev.target.value) / 100 }));
      bindInput(`${prefix}-mute`, (ev) => updateSettings({ muted: Boolean(ev.target.checked) }));
      bindInput(`${prefix}-shake`, (ev) => updateSettings({ shake: Boolean(ev.target.checked) }));
      bindInput(`${prefix}-hold-move`, (ev) => updateSettings({ holdMouseMove: Boolean(ev.target.checked) }));
      bindInput(`${prefix}-reduced-motion`, (ev) => updateSettings({ reducedMotion: Boolean(ev.target.checked) }));
    }
  }

  function bindDomEvents() {
    doc.getElementById('toggle-unlock-all')?.addEventListener('change', (ev) => {
      saveState.unlockAllDemo = Boolean(ev.target.checked);
      saveStore.save(saveState);
      refreshTitleScreen();
    });

    doc.getElementById('btn-start-run')?.addEventListener('click', () => startNewRun(selectedCharId));
    doc.getElementById('btn-title-help')?.addEventListener('click', toggleQuickRef);
    doc.getElementById('btn-quickref-close')?.addEventListener('click', toggleQuickRef);
    doc.getElementById('btn-hud-help')?.addEventListener('click', toggleQuickRef);
    doc.getElementById('btn-hud-pause')?.addEventListener('click', openPauseModal);
    doc.getElementById('btn-hud-mute')?.addEventListener('click', () => {
      updateSettings({ muted: !saveState.settings.muted });
    });

    doc.getElementById('btn-pause-resume')?.addEventListener('click', () => closeModal('manual_pause', 'modal-pause'));
    doc.getElementById('btn-pause-help')?.addEventListener('click', toggleQuickRef);
    doc.getElementById('btn-pause-restart')?.addEventListener('click', returnToTitle);

    doc.getElementById('btn-interact-merchant')?.addEventListener('click', () => {
      if (run && !activeModal && resolveInteractAction({ run, constants, enemiesData, layersData, actionType: 'merchant' }) === 'merchant') {
        openMerchantModal();
      }
    });
    doc.getElementById('btn-interact-portal')?.addEventListener('click', () => {
      if (run) {
        resolveInteractAction({ run, constants, enemiesData, layersData, actionType: 'portal' });
      }
    });

    doc.getElementById('btn-copy-report')?.addEventListener('click', () => {
      if (!run) return;
      copyReportWithFallback({ text: formatPlaytestReport(run), clipboard, doc });
    });
    doc.getElementById('btn-retry-same')?.addEventListener('click', () => startNewRun(selectedCharId));
    doc.getElementById('btn-back-title')?.addEventListener('click', returnToTitle);

    bindSettingsHandlers();

    canvas.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0 || ev.target !== canvas) return;
      sfx.unlock();
      input.mouseDown = true;
      if (run) run.pauseManager.notifyMouseDown();
      updateMouseLogicalPos(ev);
    });

    win.addEventListener('mousemove', (ev) => {
      if (!input.mouseDown) return;
      updateMouseLogicalPos(ev);
    });

    win.addEventListener('mouseup', () => {
      input.mouseDown = false;
      if (run) run.pauseManager.notifyMouseReleased();
    });

    win.addEventListener('blur', () => {
      input.keys = Object.create(null);
      input.mouseDown = false;
      if (run) {
        run.pauseManager.notifyMouseReleased();
        run.pauseManager.add('blur');
      }
    });
    win.addEventListener('focus', () => {
      if (run) run.pauseManager.remove('blur');
    });

    win.addEventListener('resize', resizeCanvas);

    doc.getElementById('cut-overlay')?.addEventListener('pointerdown', skipCutByPointer);

    win.addEventListener('keydown', (ev) => {
      if (consumeCutSequenceKey(vfx, ev)) {
        ev.preventDefault();
        syncCutOverlay();
        return;
      }
      input.keys[ev.code] = true;
      if (ev.repeat) return;
      if (ev.code === 'KeyM') {
        updateSettings({ muted: !saveState.settings.muted });
        return;
      }
      if (ev.code === 'KeyH' || (ev.code === 'Slash' && ev.shiftKey)) {
        toggleQuickRef();
        return;
      }
      if (ev.code === 'Escape' && activeModal === 'quickref') {
        toggleQuickRef();
        return;
      }
      if (!run) return;

      if (activeModal === 'levelup' || activeModal === 'free_weapon') {
        handleLevelUpKeydown(ev.code);
        return;
      }
      if (activeModal === 'merchant' && (ev.code === 'Escape' || ev.code === 'KeyE')) {
        closeModal('merchant', 'modal-merchant');
        return;
      }
      if (ev.code === 'Escape' || ev.code === 'KeyP') {
        if (activeModal === 'quickref') toggleQuickRef();
        else if (activeModal === 'pause') closeModal('manual_pause', 'modal-pause');
        else if (!activeModal && run.phase !== 'WON' && run.phase !== 'LOST') openPauseModal();
        return;
      }
      if (ev.code === 'KeyE' && !activeModal) {
        const res = resolveInteractAction({ run, constants, enemiesData, layersData, actionType: 'auto' });
        if (res === 'merchant') {
          run.pendingModalQueue = run.pendingModalQueue.filter((m) => m !== 'merchant');
          openMerchantModal();
        }
      }
    });

    win.addEventListener('keyup', (ev) => {
      input.keys[ev.code] = false;
    });
  }

  let lastFrameMs = null;
  let accumSec = 0;

  function frame(nowMs) {
    if (lastFrameMs === null) lastFrameMs = nowMs;
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    stepVfx(vfx, rawDt);
    syncCutOverlay();
    if (run && !vfx.cutAnim && run.pauseManager.has('cut_anim')) {
      run.pauseManager.remove('cut_anim');
    }

    if (run && (run.phase === 'RUN' || run.phase === 'BOSS_ACTIVE')) {
      onboarding.step(rawDt, run.clock.t);
      if (onboarding.canShowPortalAtStart({ elapsedSec: run.clock.t }) && onboarding.trigger('portal')) {
        persistOnboardingIfNeeded();
      }
      if (run.merchant && onboarding.trigger('merchant')) {
        persistOnboardingIfNeeded();
      }
      if (run.boss && run.boss.activeCutIndex && onboarding.trigger('boss_shard')) {
        persistOnboardingIfNeeded();
      }

      // Task 4: 状态变化检测 — 每层进入、狂暴、BOSS 降临、精英出现
      // preRageSecLeft 从 hud.mjs 复制的逻辑（避免依赖 hud 模块计算整份 HUD）
      const layerT = run.clock?.layerT ?? 0;
      const frenzySec = constants.frenzyStartSec ?? 420;
      const warnWindow = constants.frenzyWarningSec ?? 10;
      const preRageSecLeft =
        run.phase === 'RUN' && !run.frenzyActive && layerT >= frenzySec - warnWindow && layerT < frenzySec
          ? Math.max(1, Math.ceil(frenzySec - layerT))
          : 0;

      // 层切换检测
      if (run.layerIndex !== _prevLayerIndex && run.layerIndex >= 1 && run.layerIndex <= 3) {
        if (onboarding.trigger(`layer_enter_${run.layerIndex}`, layerEnterText(layersData, run.layerIndex))) persistOnboardingIfNeeded();
        _prevLayerIndex = run.layerIndex;
        _eliteNotified = false; // 新层重置精英通知
      }
      // 狂暴开始检测（false → true）
      if (run.frenzyActive && !_prevFrenzyActive) {
        if (onboarding.trigger('frenzy_start')) persistOnboardingIfNeeded();
      }
      _prevFrenzyActive = run.frenzyActive;
      // 狂暴预警检测（0 → 正值）
      if (preRageSecLeft > 0 && _prevPreRageSecLeft === 0) {
        if (onboarding.trigger('frenzy_warn')) persistOnboardingIfNeeded();
      }
      _prevPreRageSecLeft = preRageSecLeft;
      // BOSS 降临检测（不存在 → 存在）
      const bossExists = Boolean(run.boss);
      if (bossExists && !_prevBossExists) {
        if (onboarding.trigger('boss_arrival')) persistOnboardingIfNeeded();
      }
      _prevBossExists = bossExists;
      // 精英怪首次出现检测
      if (!_eliteNotified) {
        const hasElite = run.enemies?.some((e) => e.isElite) ?? false;
        if (hasElite) {
          _eliteNotified = true;
          if (onboarding.trigger('elite_spawn')) persistOnboardingIfNeeded();
        }
      }

      if (!run.pauseManager.isPaused() && !activeModal && run.pendingModalQueue.length > 0) {
        const nextModal = run.pendingModalQueue.shift();
        if (nextModal === 'merchant') openMerchantModal();
        else openLevelUpModal(nextModal);
      }

      if (!run.pauseManager.isPaused()) {
        accumSec += rawDt;
        const stepDt = 1 / (constants.fixedHz || 60);
        while (accumSec >= stepDt && (run.phase === 'RUN' || run.phase === 'BOSS_ACTIVE') && !run.pauseManager.isPaused()) {
          accumSec -= stepDt;
          const prevHp = run.player.hp;
          let stepRes;
          try {
            stepRes = stepWorld(run, input, data, { holdMouseMove: saveState.settings.holdMouseMove }, stepDt);
          } catch (e) {
            // #17 Crash recovery: demote to LOST so settlement shows the error.
            console.error('stepWorld crashed', e);
            run.phase = 'LOST';
            run.lastDeathSummary = { phaseAtDeath: 'crash', error: e.message };
            break;
          }
          if (run.player.hp < prevHp) {
            sfx.play('hurt');
            triggerScreenShake(vfx, 6, 0.16, {
              shakeEnabled: saveState.settings.shake !== false,
              reducedMotion: Boolean(saveState.settings.reducedMotion),
            });
          }
          consumeFxEvents(vfx, run.fxEventsQueue);
          if (run.hitSparksQueue.length > 0) {
            const sparkCount = run.hitSparksQueue.length;
            sfx.play('hit');
            run._totalHitsPlayedSfx += sparkCount;
            for (const sp of run.hitSparksQueue) {
              triggerHitSpark(vfx, sp.x, sp.y, sp.isCrit ? constants.palette.gold : constants.palette.friendlyPrimary);
            }
            run.hitSparksQueue.length = 0;
          }
          if (run.boss?.activeCast && run.boss.activeCast.startedAt !== lastBossCastStartedAt) {
            lastBossCastStartedAt = run.boss.activeCast.startedAt;
            sfx.play('boss_warn');
          }
          if (stepRes.event === 'WON' || stepRes.event === 'LOST') {
            sfx.play(stepRes.event === 'WON' ? 'win' : 'lose');
            break;
          }
        }
      }

      if ((run.phase === 'WON' || run.phase === 'LOST') && !settlementRecorded) {
        settlementRecorded = true;
        activeModal = 'settlement';
        // #12 Clear all previous pause reasons, then hold settlement pause until modal closes.
        run.pauseManager.clearAll();
        run.pauseManager.add('settlement');
        saveState = finalizeAndPresentSettlement({ doc, run, saveStore, constants }).nextState;
      }

      renderWorld(ctx, run, vfx, viewport, saveState.settings, constants);
      const hud = formatHudState(run, constants, layersData);
      syncHudDom(doc, hud, run, {
        nearPortal: isPlayerNearPortal(run, constants),
        nearMerchant: isPlayerNearMerchant(run, constants),
        viewport,
      });
      onboarding.renderDom(doc);
    }

    win.requestAnimationFrame(frame);
  }

  resizeCanvas();
  bindDomEvents();
  refreshTitleScreen();

  if (typeof win !== 'undefined') {
    win.__CUT_PLAYTEST__ = {
      getState: () => ({
        phase: run?.phase || 'TITLE',
        layerIndex: run?.layerIndex || 0,
        gold: run?.gold || 0,
        cutsLeft: run?.cutsLeft || 0,
        storageOk: saveStore.storageOk,
      }),
    };
    win.requestAnimationFrame(frame);
  }

  return { startNewRun, returnToTitle, saveStore };
}

function autoBootstrapIfBrowser() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (typeof DATA_CONSTANTS === 'undefined') return;
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  createGameApp({
    doc: document,
    win: window,
    canvas,
    data: {
      constants: DATA_CONSTANTS,
      enemiesData: DATA_ENEMIES,
      layersData: DATA_LAYERS,
      charactersData: DATA_CHARACTERS,
      cardsData: DATA_CARDS,
    },
  });
}

autoBootstrapIfBrowser();
