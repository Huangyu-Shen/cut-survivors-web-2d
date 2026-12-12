// Puts the modules together: title/stance/play scenes, the fixed-step loop,
// DOM sheets and the checks' hook. Game rules stay in src/game.

import { createSfx, createSound, playEventsFrom } from '../audio';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, FIELD_TUNING, GUIDE_IDS, LAYERS, LOOT, MAIN_ATTACK_GUARANTEE_LEVEL, MAX_LEVEL_CAP,
  MERCHANT, MERCHANT_PRICES, OFFER_TUNING, PICKUP_TUNING, REFRESH_PRICES, RUN_LOG, SCHOOLS, SEED, SETTLEMENT_TUNING, SLOT_CAPS, STATS_VIEW,
  SUMMON_TUNING, TRIGGER_TUNING, UI_TEXT, VOLUME, XP_CURVE, XP_EXTRAPOLATION, ZONE_TUNING, allCards, cutMark,
  type CutMark, type GuideId,
} from '../content';
import { DAMAGE_PANEL_MODES, STEP, makeFixedStep } from '../core';
import {
  EVT_CUT, bossDef, applyOffer, buildOffers, buildShelf, buyCard, buyDelete, buyHeal,
  cardPrice, cardReadout, createRun, damageBreakdown, deleteCandidates, deletePrice, dismissPortal, enterPortal, healPrice, refreshPrice, refreshShelf, currentLayer, priceScale, rerollCost,
  cutCandidate, finishChoice, pasteAffix, pasteTargets, shelfBook, stepRun, restockShelf, undoPaste, type Run,
} from '../game';
import { audioContext, clock, install, manual, params, seedFrom } from '../hook';
import { DEFAULT_PREFS, copyText, createKeyboard, createPointerMove, downloadText, runStore, loadCodex, loadPrefs, resetSeenGuides, savePrefs, unlockCodex } from '../platform';
import { createStage, type Screen } from '../render';
import {
  banner, createCurtain, createGuideStrip, makeHud, makeStage, showCharts, showChoice, showCodex, showPaste, showCopyFallback, showDamage, showSettings, showSheet, showSettlement, showStance,
  type CodexTab, type DamageRow, type DamageTotals, type HudView, type SettlementRow, type SettlementView, type Setting, type SheetCard,
} from '../ui';
import { codexTabs, seenFromRun } from './codex';
import { createGuides, guideNodesFor } from './guides';
import type { PasteChoice } from '../ui';
import { battleHudView, createDamageHud, cutMarks, damageSourceFace, damageSourceName } from './battle-hud';
import { pauseSummary } from './hud-view';
import { chartTabs, damageViews, type ChartWords } from './chart-view';
import { createPerfMonitor } from './perf';
import { createRecorder, type Recorder } from './recorder';
import { runFileText } from './run-file';
import { SCHOOL, offerViews } from './offers';
import { buildReport, mmss, reportText, type Report } from './report';
import { buildRunConfig } from './run-config';

// npm run package sets it, so a friend's feedback can be matched to a file.
const BUILD: string = import.meta.env.VITE_BUILD_LABEL || 'dev';
const CARDS_TABLE = allCards();
/** The ranking's styles as the settings sheet names them. */
const PANEL_OPTIONS = [['icons', '图标条'], ['names', '名称榜'], ['values', '数值榜'], ['hidden', '隐藏']] as const;
/** How close the hero must come for the stall to open, in world units. */
const MERCHANT_REACH = FIELD_TUNING.merchantReach;
/** Thousands separators for the damage numbers (plan U8). */
const NUMBER = new Intl.NumberFormat('en-US');
/** Fills `{name}` slots in a word from `data/ui_text.json`, leaving unknown slots alone. */
const fillText = (template: string, values: Readonly<Record<string, string | number>>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
/** Card lookup by id for the damage panel and the report (plan U8/U9). */
const CARDS_BY_ID = new Map(CARDS_TABLE.map(card => [card.id, card]));
/** What the charts and the data file call a damage source or a hit kind. */
const WORDS: ChartWords = {
  source: key => damageSourceName({ key, ...(CARDS_BY_ID.has(key) ? { cardId: key } : {}) }),
  kind: kind => UI_TEXT.deaths[kind] ?? kind,
};
/**
 * Dev/E2E only: `?build=w_fireball,w_boomerang` hands every fresh run those
 * cards at start, the same way `?scene=`/`?seed=` pick a page for the checks.
 */
const DEBUG_BUILD = (params.get('build') ?? '').split(',').map(id => id.trim()).filter(Boolean);

/**
 * Starts the game on the page's #game canvas. With ?manual=1 the loop stays
 * stopped, and window.game.step() moves the game one fixed step at a time.
 */
export async function startGame(): Promise<void> {
  document.documentElement.dataset.build = BUILD;
  const prefs = loadPrefs({ ...DEFAULT_PREFS, volume: VOLUME });
  const sound = createSound(audioContext);
  const sfx = createSfx(sound, prefs.volume);
  sfx.setMuted(prefs.muted);
  addEventListener('pointerdown', () => sound.unlock());
  const keys = createKeyboard(() => sound.unlock());
  const ui = makeStage(document.body);
  const hud = makeHud(ui.root);
  const damageHud = createDamageHud(hud.root);
  const perf = createPerfMonitor(STATS_VIEW.perf);
  // Frames are always counted; the setting only shows the corner readout (R4).
  perf.setEnabled(true, 0);
  let showFps = prefs.perfMonitor;
  hud.root.style.display = 'none';
  const guideStrip = createGuideStrip(hud.root);
  // Between the battle and the sheets, so sheet-to-sheet swaps never flash the
  // canvas (Area F U3).
  const curtain = createCurtain(ui.root);
  const guides = createGuides({
    nodes: GUIDE_IDS.map(id => ({ id, text: UI_TEXT.guides.nodes[id], seconds: UI_TEXT.guides.displaySeconds })),
    seen: () => loadPrefs().seenGuides,
    markSeen: id => savePrefs({ seenGuides: [...new Set([...loadPrefs().seenGuides, id])] }),
    gapSeconds: UI_TEXT.guides.gapSeconds,
  });

  const seed = seedFrom(SEED);
  const runConfig = buildRunConfig(seed);
  let run = createRun({ character: CHARACTERS[0]!, ...runConfig });
  let scene: Screen = 'title';
  let modal = false;
  /** The settings sheet's switch; on by default (R27). */
  let holdMove = prefs.holdMove;
  /** True from the moment the shop closes until the hero walks away, so it does not reopen at once. */
  let shopLatch = false;
  /** Level-ups already answered with a choice, and rerolls spent in this run. */
  let handledLevel = 1;
  let handledLayer = 0;
  /** The layer the guide layer-entry trigger has already seen. */
  let observedLayer = 0;
  /** Nodes already offered this run, so standing states do not re-read prefs at 60Hz. */
  const firedGuides = new Set<GuideId>();
  let rerolls = 0;
  /** The record of the run being played; null before the first one starts. */
  let recorder: Recorder | null = null;
  let runInfo = { id: '', startedAt: '', stamp: '' };
  /** Game seconds at which the run in progress is next saved. */
  let nextSave = RUN_LOG.autosave_seconds;
  /** Increments whenever navigation invalidates a sheet still animating out. */
  let generation = 0;

  function newRun(character = CHARACTERS[0]!): Run {
    run = createRun({ character, ...runConfig });
    damageHud.reset();
    perf.reset();
    perf.setEnabled(true, 0);
    // The E2E address may ask for a specific build (see DEBUG_BUILD above).
    for (const id of DEBUG_BUILD) {
      const card = CARDS_BY_ID.get(id);
      if (card) applyOffer(run, { kind: 'card', card, isUpgrade: false }, CARDS_TABLE);
    }
    handledLevel = 1;
    handledLayer = 0;
    observedLayer = 0;
    firedGuides.clear();
    rerolls = 0;
    recorder = createRecorder(RUN_LOG, () => clock.now());
    const now = new Date();
    const two = (n: number): string => String(n).padStart(2, '0');
    runInfo = {
      id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      startedAt: now.toLocaleString('zh-CN', { hour12: false }),
      stamp: `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`,
    };
    nextSave = RUN_LOG.autosave_seconds;
    recorder.observe(run, 0, perf.take);
    return run;
  }

  /** The report with the screen it was measured on. */
  function makeReport(): Report {
    const measured = perf.summary();
    const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
    return buildReport(run, BUILD, UI_TEXT, measured === null ? null : {
      ...measured,
      gpu: stage.gpu(),
      canvas: { width: canvas.width, height: canvas.height },
    });
  }

  /** Writes the run's data file into this machine's recent runs (R9). */
  function keepRun(finished: boolean): string | null {
    if (!recorder) return null;
    const report = makeReport();
    if (!finished) report.outcome = 'unfinished';
    const text = runFileText(report, recorder.record, {
      id: runInfo.id, startedAt: runInfo.startedAt, finished, browser: navigator.userAgent,
      intervalSeconds: RUN_LOG.interval_seconds, heatCell: RUN_LOG.heat_cell,
    }, WORDS.source, WORDS.kind);
    runStore.put({
      id: runInfo.id, startedAt: runInfo.startedAt, finished, text,
      label: `${report.stance} · ${mmss(report.survived)} · Lv${report.level}`,
    }, RUN_LOG.keep_runs);
    return text;
  }

  /** Saves the run in progress, so a closed page does not lose it. */
  function keepUnfinished(): void {
    if (recorder && run.phase !== 'settlement' && run.t > 0) keepRun(false);
  }

  /** Downloads one run's data as a file the friend can send. */
  function saveFile(text: string, stamp: string): void {
    const saved = downloadText(`剪纸幸存者-数据-${BUILD}-${stamp}.txt`, text);
    if (saved) void banner(ui.root, '已保存', '把下载的这个文件发给黄鱼就行');
    else void showCopyFallback(ui.root, text);
  }

  const pointer = createPointerMove({
    canvas: document.querySelector<HTMLCanvasElement>('#game')!,
    window,
    enabled: () => holdMove && !modal && scene === 'play' && !run.clock.paused && run.phase !== 'settlement',
  });

  /** The ranking's two prefs, kept so no frame reads storage. */
  let ranking = prefs;

  /** The HUD plus the damage ranking's reach, so left arrows stay clear of it. */
  function hudView(): HudView {
    const fps = showFps ? perf.displayFps() : null;
    return {
      ...battleHudView(run),
      leftInset: damageHud.reach(ranking.damagePanel),
      ...(fps === null ? {} : { fps }),
    };
  }

  function showDamageHud(): void {
    damageHud.update(run, ranking.damagePanel, ranking.panelOpacity);
  }

  function draw(alpha = 1): void {
    const inRun = scene === 'play' || scene === 'choice' || scene === 'shop' || scene === 'pause'
      || scene === 'damage' || scene === 'settlement';
    // While any modal screen is up the curtain covers the battle underneath, so
    // one sheet leaving and the next arriving never flash the canvas (Area F U3).
    curtain.setHeld(modal || scene !== 'play');
    hud.root.style.display = inRun && run.phase !== 'settlement' ? '' : 'none';
    if (inRun) { hud.update(hudView()); showDamageHud(); }
    stage?.show(scene, run, cutMarks(run), alpha);
    guideStrip.update(guides.current()?.text ?? '');
  }

  /** The detailed page: every source's figures and their sums. */
  function damageSheet(): { rows: DamageRow[]; total: DamageTotals } {
    const stats = damageHud.stats(run);
    const top = stats[0]?.effective ?? 0;
    const whole = (value: number) => NUMBER.format(Math.round(value));
    const figures = (s: { effective: number; overkill: number; hits: number; kills: number; dps: number; recentDps: number }) => ({
      value: whole(s.effective),
      overkill: whole(s.overkill),
      overkillShare: `${Math.round((s.overkill / Math.max(1, s.effective + s.overkill)) * 100)}%`,
      hits: whole(s.hits),
      average: whole(s.effective / Math.max(1, s.hits)),
      kills: whole(s.kills),
      dps: whole(s.dps),
      recentDps: whole(s.recentDps),
    });
    const sum = { effective: 0, overkill: 0, hits: 0, kills: 0 };
    let recent = 0;
    for (const stat of stats) {
      for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += stat[key];
      recent += stat.recentDps * Math.min(Math.max(1, run.t - stat.since), STATS_VIEW.recent_seconds);
    }
    return {
      rows: stats.map(stat => ({
        name: damageSourceName(stat),
        face: damageSourceFace(stat),
        level: stat.level === null ? '—' : `Lv${stat.level}`,
        share: top > 0 ? stat.effective / top : 0,
        percent: `${Math.round(stat.share * 100)}%`,
        sealed: stat.sealed,
        ...figures(stat),
      })),
      // Totals are over the whole run and window, not a sum of per-card rates.
      total: figures({ ...sum, dps: sum.effective / Math.max(1, run.t), recentDps: recent / Math.min(Math.max(1, run.t), STATS_VIEW.recent_seconds) }),
    };
  }

  /**
   * The damage breakdown from the pause menu or the settlement screen.
   * It freezes the clock and returns to whichever screen opened it (plan U8/KTD9).
   */
  async function openDamage(from: 'pause' | 'settlement'): Promise<void> {
    const ticket = generation;
    scene = 'damage';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    const { rows, total } = damageSheet();
    await showDamage(ui.root, rows, total, STATS_VIEW.recent_seconds, recorder ? damageViews(recorder.upTo(run), WORDS, RUN_LOG) : []);
    if (ticket !== generation) return;
    scene = from;
    // The Tab or Escape that closed the panel must not fire again on the next step,
    // whichever screen opened it (review P2).
    keys.endStep();
    draw();
  }

  /** Removes any leftover sheets when navigation is invalidated. */
  function clearSheets(): void {
    ui.root.querySelectorAll('.screen').forEach(node => node.remove());
    curtain.setHeld(modal || scene !== 'play');
  }

  async function showTitle(): Promise<void> {
    const ticket = ++generation;
    clearSheets();
    guides.clear();
    firedGuides.clear();
    scene = 'title';
    modal = true;
    run.clock.paused = true;
    pointer.release();
    draw();
    for (;;) {
      const pick = await showSheet(ui.root, {
        title: 'Cut Survivor',
        subtitle: '剪纸幸存者 · 第一次朋友试玩',
        buttons: ['开始游戏', '图鉴', '最近对局'],
        rows: [
          ['操作', 'WASD / 方向键 · 按住左键朝光标移动'],
          ['暂停', 'P / Esc　·　M 静音'],
          ['伤害榜', 'Tab 切换样式或隐藏'],
          ['图标', UI_TEXT.credits.icons],
          ['版本', BUILD],
        ],
      });
      if (ticket !== generation || !('button' in pick)) return;
      if (pick.button === 1) {
        await showCodex(ui.root, codexView());
        if (ticket !== generation) return;
        continue;
      }
      if (pick.button === 2) {
        await showRuns(ticket);
        if (ticket !== generation) return;
        continue;
      }
      break;
    }
    modal = false;
    await chooseStance();
  }

  /** The runs kept on this machine; picking one downloads its file again (F2). */
  async function showRuns(ticket: number): Promise<void> {
    for (;;) {
      const runs = runStore.list();
      const pick = await showSheet(ui.root, {
        title: '最近对局',
        subtitle: runs.length === 0 ? '还没有打过的局' : '点哪一局，就把那一局的数据文件存下来',
        cards: runs.map(kept => ({
          title: kept.finished ? '已结束' : '未完成',
          lines: [kept.startedAt, kept.label],
          tag: '保存数据',
          face: { kind: 'shape', shape: 'plus' } as const,
        })),
        buttons: ['返回'],
      });
      if (ticket !== generation || 'button' in pick) return;
      const kept = runs[pick.card]!;
      saveFile(kept.text, kept.startedAt.replace(/\D+/g, '-'));
    }
  }

  async function chooseStance(): Promise<void> {
    const ticket = ++generation;
    scene = 'stance';
    modal = true;
    run.clock.paused = true;
    pointer.release();
    const character = await showStance(ui.root, CHARACTERS);
    if (ticket !== generation) return;
    modal = false;
    newRun(character);
    syncCodex(run);
    guides.clear();
    firedGuides.clear();
    scene = 'play';
    triggerGuide('move');
    run.clock.paused = false;
    sfx.play('pickup');
    draw();
  }

  /** Closes the pause sheet through the same path as its Continue button. */
  async function resumeGame(): Promise<void> {
    if (scene !== 'pause' || !modal) return;
    // The newest screen only: a sheet sliding away may still hold its old buttons
    // while the next screen is already up (P2-2).
    const screens = ui.root.querySelectorAll<HTMLElement>('.screen');
    const button = screens[screens.length - 1]?.querySelector<HTMLButtonElement>('button');
    button?.click();
  }

  function pauseSheet(): ReturnType<typeof showSheet> {
    const summary = pauseSummary(run, CARDS_TABLE);
    return showSheet(ui.root, {
      title: '先歇一下',
      subtitle: '战斗已经停住',
      buttons: ['继续', '伤害构成', '图鉴', '设置', '结束这一局'],
      rows: [
        ['姿态', run.character.name], ['层级', currentLayer(run).name], ['存活时间', hudView().clock],
        ['攻击卡', summary.attack], ['辅助卡', summary.support], ['已归 BOSS', summary.sealed], ['最高伤害', summary.topDamage],
      ],
    });
  }

  /** Writes any newly met card or BOSS into the cross-run codex (plan KTD11). */
  function syncCodex(current: Run): void {
    const seen = seenFromRun(current);
    if (seen.cards.length === 0 && seen.bosses.length === 0) return;
    unlockCodex({ seenCards: seen.cards, seenBosses: seen.bosses });
  }

  /** Offers a guide once per run; the queue still skips it when it was already read. */
  function triggerGuide(id: GuideId): void {
    if (firedGuides.has(id)) return;
    firedGuides.add(id);
    guides.trigger(id);
  }

  /** The codex's eight tabs, read fresh from the persisted collection. */
  function codexView(): CodexTab[] {
    const seen = loadCodex();
    return codexTabs({
      cards: CARDS_TABLE, bosses: BOSSES, layers: LAYERS,
      seenCards: seen.seenCards, seenBosses: seen.seenBosses,
    });
  }

  /** The settings rows, read from the live state each time the sheet opens. */
  function settingsView(): Setting[] {
    const now = loadPrefs();
    return [
      { key: 'volume', name: '音量', note: '0 为无声', kind: 'level', value: sfx.getLevel() },
      { key: 'muted', name: '静音', note: '快捷键 M', kind: 'switch', value: sfx.isMuted() },
      { key: 'holdMove', name: '按住左键移动', note: '关掉后只用键盘移动', kind: 'switch', value: holdMove },
      { key: 'screenShake', name: '震屏', note: '受击与爆炸时的画面抖动', kind: 'switch', value: now.screenShake },
      { key: 'damageNumbers', name: '伤害数字', note: '命中时飘出的数字', kind: 'switch', value: now.damageNumbers },
      { key: 'damagePanel', name: '伤害榜样式', note: '战斗中按 Tab 切换', kind: 'choice', value: now.damagePanel, options: PANEL_OPTIONS },
      { key: 'panelOpacity', name: '榜单底板', note: '越少越透明', kind: 'level', value: Math.round(now.panelOpacity * 10), min: Math.round(STATS_VIEW.panel.opacity_min * 10) },
      { key: 'perfMonitor', name: '性能监测', note: '左上角显示帧数', kind: 'switch', value: now.perfMonitor },
      { key: 'guides', name: '重置指引', note: '重新显示新手指引', kind: 'action', action: '重置' },
    ];
  }

  /** Applies one settings change now and saves it. */
  function changeSetting(key: string, value: boolean | number | string): void {
    if (key === 'volume' && typeof value === 'number') { sfx.setLevel(value); savePrefs({ volume: sfx.getVolume() }); }
    else if (key === 'muted') { sfx.setMuted(value === true); savePrefs({ muted: sfx.isMuted() }); }
    else if (key === 'holdMove') { holdMove = value === true; savePrefs({ holdMove }); }
    else if (key === 'screenShake') { savePrefs({ screenShake: value === true }); stage.configure({ screenShake: value === true, damageNumbers: loadPrefs().damageNumbers }); }
    else if (key === 'damageNumbers') { savePrefs({ damageNumbers: value === true }); stage.configure({ screenShake: loadPrefs().screenShake, damageNumbers: value === true }); }
    else if (key === 'damagePanel') ranking = savePrefs({ damagePanel: DAMAGE_PANEL_MODES.find(mode => mode === value) ?? 'icons' });
    else if (key === 'panelOpacity' && typeof value === 'number') ranking = savePrefs({ panelOpacity: Math.max(STATS_VIEW.panel.opacity_min, value / 10) });
    else if (key === 'perfMonitor') {
      const on = value === true;
      savePrefs({ perfMonitor: on });
      showFps = on;
    }
    else if (key === 'guides') { resetSeenGuides(); guides.clear(); firedGuides.clear(); }
  }

  async function pauseGame(): Promise<void> {
    if (scene !== 'play' || modal) return;
    const ticket = ++generation;
    scene = 'pause';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    recorder?.note(run, '暂停');
    keepUnfinished();
    let pick = await pauseSheet();
    while (ticket === generation && 'button' in pick && (pick.button === 1 || pick.button === 2 || pick.button === 3)) {
      if (pick.button === 1) await openDamage('pause');
      else if (pick.button === 2) await showCodex(ui.root, codexView());
      else await showSettings(ui.root, settingsView(), changeSetting);
      pick = await pauseSheet();
    }
    if (ticket !== generation) return;
    recorder?.note(run, '离开暂停');
    modal = false;
    if ('button' in pick && pick.button === 4) endRun();
    else {
      scene = 'play';
      run.clock.paused = false;
      pointer.release();
      draw();
    }
  }

  /**
   * The battle report, built once per ending so the settlement page and the
   * clipboard show exactly the same numbers (plan U9/KTD10).
   */
  function settlementView(report: Report): SettlementView {
    const stats: SettlementRow[] = [
      { name: '版本', value: report.build },
      { name: '种子', value: String(report.seed) },
      { name: '姿态', value: report.stance },
      { name: '主 / 副流派', value: `${report.mainSchool} / ${report.subSchool}` },
      { name: '等级', value: `${report.level}（升级 ${report.levelUps} 次）` },
      { name: '总击杀', value: NUMBER.format(report.kills) },
      { name: '生存时间', value: mmss(report.survived) },
      { name: '总有效伤害', value: NUMBER.format(Math.round(report.totalEffective)) },
      { name: '总承伤', value: NUMBER.format(Math.round(report.damageTaken)) },
    ];
    // 结余与分数相邻两行，标签写出换算出处；结余为 0 时两行都不出现（KTD4）。
    if (report.gold > 0) {
      stats.push({ name: UI_TEXT.settlement.gold, value: `${NUMBER.format(report.gold)} 金` });
      if (SETTLEMENT_TUNING.scorePerGold > 0) {
        stats.push({
          name: fillText(UI_TEXT.settlement.score, { ratio: SETTLEMENT_TUNING.scorePerGold }),
          value: NUMBER.format(report.score),
        });
      }
    }
    if (report.deathSource) stats.push({ name: '死亡来源', value: report.deathSource });
    const lists: SettlementRow[] = report.layers.map(layer => ({
      name: layer.name,
      value: `召唤 ${layer.summonSeconds === null ? '未召唤' : mmss(layer.summonSeconds)} · `
        + `BOSS 战 ${layer.bossSeconds === null ? '未开始' : mmss(layer.bossSeconds)} · `
        + `狂暴 ${layer.frenzied ? '是' : '否'}`,
    }));
    lists.push({ name: '持卡', value: report.cards.length === 0 ? '暂无' : `${report.cards.length} 张` });
    for (const card of report.cards) lists.push({ name: `· ${card.name}`, value: `Lv${card.level}` });
    lists.push({ name: '已剪卡', value: report.cuts.length === 0 ? '暂无' : `${report.cuts.length} 张` });
    for (const cut of report.cuts) lists.push({ name: `· ${cut.name}`, value: cut.took ? `取走「${cut.took}」` : cut.school });
    lists.push({ name: '首领学会的招式', value: report.bossLearned.length === 0 ? '暂无' : report.bossLearned.join('、') });
    return {
      title: run.result === 'victory' ? `${bossDef(run)?.name ?? 'BOSS'}倒下了` : '这一局先到这里',
      subtitle: `生存 ${hudView().clock}　·　${currentLayer(run).name}`,
      stats,
      lists,
    };
  }

  /** Copies the report; success shows a banner, refusal opens the manual fallback (plan U10). */
  async function copyReport(report: Report): Promise<void> {
    // A slow clipboard rejection must never land a fallback on a newer screen (review P2).
    const ticket = generation;
    // The copied summary stays as it was: frames only for those who asked to see them (R8).
    const text = reportText(showFps ? report : { ...report, perf: null });
    const copied = await copyText(text, () => navigator.clipboard);
    if (ticket !== generation) return;
    if (copied) {
      void banner(ui.root, '已复制', '战报已在剪贴板里');
      return;
    }
    await showCopyFallback(ui.root, text);
  }

  function endRun(): void {
    const ticket = ++generation;
    scene = 'settlement';
    modal = true;
    run.phase = 'settlement';
    run.clock.paused = true;
    pointer.release();
    draw();
    recorder?.close(run, perf.take);
    const report = makeReport();
    const file = keepRun(true);
    const stamp = runInfo.stamp, record = recorder?.record;
    void showSettlement(ui.root, settlementView(report), {
      damage: () => openDamage('settlement'),
      copy: () => copyReport(report),
      charts: () => (record ? showCharts(ui.root, chartTabs(record, report, WORDS, RUN_LOG)) : undefined),
      save: () => (file ? saveFile(file, stamp) : undefined),
    }).then(pick => {
      if (ticket !== generation) return;
      modal = false;
      if (pick.button === 0) void chooseStance();
      else void showTitle();
    });
  }

  /** A floor's BOSS has fallen: say so, show the next floor, and go on when the player is ready. */
  async function nextFloor(): Promise<void> {
    const ticket = ++generation;
    const beaten = LAYERS[handledLayer]!, floor = currentLayer(run);
    handledLayer = run.layerIndex;
    scene = 'pause';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    await showSheet(ui.root, {
      title: floor.name,
      subtitle: `${beaten.name.split('·')[1]?.trim() ?? '上一层'}已过　·　生命回复了一部分，卡和金币都带着`,
      buttons: ['继续'],
      rows: [['等级', String(run.level)], ['已剪卡牌', String(run.cards.sealed.length)], ['金币', String(run.gold)]],
    });
    if (ticket !== generation) return;
    modal = false;
    scene = 'play';
    run.clock.paused = false;
    pointer.release();
    draw();
  }

  /** The first-run notes for a choice sheet; each is marked read as it is shown (plan KTD13). */
  function takeHints(canCut: boolean): { upgrade?: string; cut?: string } {
    const now = loadPrefs();
    const read = new Set(now.seenGuides);
    const hints: { upgrade?: string; cut?: string } = {};
    if (!read.has('upgrade')) hints.upgrade = UI_TEXT.guides.nodes.upgrade;
    if (canCut && !read.has('cut')) hints.cut = UI_TEXT.guides.nodes.cut;
    if (!hints.upgrade && !hints.cut) return hints;
    if (hints.upgrade) read.add('upgrade');
    if (hints.cut) read.add('cut');
    savePrefs({ seenGuides: [...read] });
    return hints;
  }

  /** Whether a candidate can still be cut this choice: not in a boss fight, and none cut yet. */
  function canCutNow(): boolean {
    return run.phase !== 'boss' && run.cutOffer === null;
  }

  /** The sentence on the choice screen after a cut: what was pasted where, or that nothing was. */
  function pasteReceipt(cutName: string): string {
    const line = run.cutOffer ? run.telemetry.cutsHistory[run.cutOffer.historyIndex] : undefined;
    if (!line?.affixId || !line.targetId) return `已剪掉「${cutName}」，词条没有贴上。`;
    const affix = run.affixTable.find(a => a.id === line.affixId)!;
    const card = run.cardStates.find(state => state.card.id === line.targetId)!.card;
    return `已剪掉「${cutName}」，把「${affix.name}」贴到了「${card.name}」上。`;
  }

  /** After a cut: lay out the affixes and where they fit; one fit with a free slot is pasted without asking. */
  async function pasteStep(askAlways: boolean): Promise<void> {
    const offer = run.cutOffer;
    if (!offer) return;
    const name = (id: string) => CARDS_TABLE.find(card => card.id === id)?.name ?? id;
    const affixes = offer.affixes.map((affix, i) => {
      const targets = pasteTargets(run, affix).slice(0, CUT_TUNING.pasteTargets).map(target => {
        const state = run.cardStates.find(s => s.card.id === target.cardId)!;
        return { cardId: target.cardId, name: state.card.name, face: { kind: 'card' as const, mark: cutMark(target.cardId) }, has: (state.affixes ?? []).map(a => a.name), replace: target.replaceable.map(a => ({ id: a.id, name: a.name })) };
      });
      return { id: affix.id, name: affix.name, text: affix.text, scrap: i >= offer.ownCount, targets };
    });
    const fits = affixes.filter(a => a.targets.length > 0);
    if (fits.length === 0) return;
    const only = fits.length === 1 && fits[0]!.targets.length === 1 && fits[0]!.targets[0]!.replace.length === 0 && !askAlways;
    let choice: PasteChoice;
    if (only) choice = { affixId: fits[0]!.id, cardId: fits[0]!.targets[0]!.cardId };
    else choice = await showPaste(ui.root, { cutName: name(offer.cardId), affixes });
    if (choice) pasteAffix(run, choice.affixId, choice.cardId, choice.replaceId);
  }

  /** Level-up and elite rewards: pause, offer three cards, and repeat until every pending choice
   *  is answered. Elite rewards come first and never count as a handled level (R21-R23). */
  async function levelUp(): Promise<void> {
    const ticket = ++generation;
    scene = 'choice';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    // One note strip per pending level: a refresh keeps it, an answered level clears it.
    let hints = takeHints(canCutNow());
    // 悟道结果提示（KTD5）：带进下一张选卡纸条；最后一次升级后单独提示。
    let notice: string | undefined;
    // After the one cut of a choice: the two cards left over, and what the cut paid.
    let left: { choices: ReturnType<typeof buildOffers>; cutName: string; receipt: string } | undefined;
    for (;;) {
      const elite = (run.eliteRewards ?? 0) > 0;
      if (!elite && run.level <= handledLevel) break;
      // One answered choice settles exactly one pending item.
      const answered = (): void => {
        if (elite) run.eliteRewards = (run.eliteRewards ?? 0) - 1;
        else handledLevel += 1;
      };
      const choices = left?.choices ?? buildOffers(run, { slotCaps: SLOT_CAPS, mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL, mainSchool: run.character.school, tuning: OFFER_TUNING }, run.rng, CARDS_TABLE);
      const cost = rerollCost(rerolls, REFRESH_PRICES, priceScale(run, MERCHANT_PRICES));
      if (!left) recorder?.note(run, elite ? '精英奖励备选' : '升级备选', offerViews(choices, run).map(offer => offer.name).join('、'));
      const views = offerViews(choices, run);
      const pick = await showChoice(ui.root, { offers: views, canCut: canCutNow(), scraps: run.scraps.length, ...(left ? { cutDone: left.receipt, ...(run.pasteUndo ? { undo: { text: '撤销贴纸', seconds: CUT_TUNING.undoSeconds } } : {}) } : {}), ...(elite ? { elite: true } : {}), gold: run.gold, rerollCost: cost, bossCuts: cutMarks(run), hints: notice ? { ...hints, notice } : hints, ...(elite ? { title: UI_TEXT.titles.eliteReward } : {}) });
      if (ticket !== generation) return;
      if (pick.kind === 'reroll') {
        if (run.gold >= cost) { run.gold -= cost; rerolls += 1; recorder?.note(run, '刷新备选', `${cost} 金`); }
        continue;
      }
      if (pick.kind === 'undo') {
        // The paste is taken back; the player pastes again (or lets the affix go).
        undoPaste(run);
        recorder?.note(run, '撤销贴纸', '');
        await pasteStep(true);
        if (ticket !== generation) return;
        if (left) left.receipt = pasteReceipt(left.cutName);
        continue;
      }
      const choice = choices[pick.index]!;
      if (pick.kind === 'cut') {
        const cut = !left && choice.kind === 'card' ? cutCandidate(run, choice.card) : 'once';
        if (choice.kind === 'card' && typeof cut === 'object') {
          // Cut history is recorded inside the cut primitives, one entry per cut.
          run.events.push(EVT_CUT, run.player.x, run.player.y, 0);
          await pasteStep(false);
          if (ticket !== generation) return;
          const rest = choices.filter((_, i) => i !== pick.index);
          left = { choices: rest, cutName: choice.card.name, receipt: '' };
          left.receipt = pasteReceipt(choice.card.name);
          if (rest.length === 0) { answered(); left = undefined; finishChoice(run); }
          syncCodex(run);
          hints = takeHints(canCutNow());
        }
        continue;
      }
      recorder?.note(run, '选了', offerViews(choices, run)[pick.index]!.name);
      const settled = applyOffer(run, choice, CARDS_TABLE);
      // 上一条提示已经在这张选卡纸条上看过了；只有最后一次选卡的结果才单独弹页。
      notice = undefined;
      if (settled.comprehension) {
        notice = `悟道：「${settled.comprehension.name}」升到 Lv${settled.comprehension.level}`;
        recorder?.note(run, '悟道', settled.comprehension.name);
      }
      answered();
      left = undefined;
      finishChoice(run);
      syncCodex(run);
      hints = takeHints(canCutNow());
    }
    if (notice) {
      await showSheet(ui.root, { title: '悟道', subtitle: notice, buttons: ['继续'] });
      if (ticket !== generation) return;
    }
    modal = false;
    scene = 'play';
    run.clock.paused = false;
    pointer.release();
    draw();
  }

  /** The merchant's stall: buy cards or a heal, refresh the shelf, or walk away. */
  async function shop(): Promise<void> {
    const ticket = ++generation;
    scene = 'shop';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    const merchant = run.merchant;
    // 悟道结果提示（KTD5）：买卡触发时显示在货架副标题上。
    let notice: string | undefined;
    const mmss = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
    /** 删卡：候选分页（一屏五张）→ 确认页；成交后刷新货架，取消回到候选页。 */
    async function deleteFlow(shelf: { cards: ReturnType<typeof buildShelf>['cards'] }): Promise<void> {
      const perPage = 5;
      let page = 0;
      for (;;) {
        const candidates = deleteCandidates(run);
        if (candidates.length === 0) return;
        const price = deletePrice(run, merchant, MERCHANT_PRICES);
        const pages = Math.max(1, Math.ceil(candidates.length / perPage));
        const shown = candidates.slice(page * perPage, (page + 1) * perPage);
        const cards: SheetCard[] = shown.map(card => {
          const state = run.cardStates.find(s => s.card.id === card.id);
          return {
            title: card.name,
            lines: [
              card.text.length > 22 ? `${card.text.slice(0, 21)}…` : card.text,
              fillText(UI_TEXT.shop.candidateLevel, { level: (state?.level ?? 0) + 1 }),
            ],
            tag: fillText(UI_TEXT.shop.candidatePrice, { price }),
            face: ({ kind: 'card', mark: cutMark(card.id) } as const),
            disabled: run.gold < price,
          };
        });
        const pick = await showSheet(ui.root, {
          title: UI_TEXT.shop.deleteTitle,
          subtitle: fillText(UI_TEXT.shop.deleteSubtitle, { gold: run.gold }),
          cards,
          buttons: [UI_TEXT.shop.prev, UI_TEXT.shop.next, UI_TEXT.shop.back],
          disabledButtons: [page === 0, page >= pages - 1, false],
        });
        if (ticket !== generation) return;
        if ('button' in pick) {
          if (pick.button === 0 && page > 0) page -= 1;
          else if (pick.button === 1 && page < pages - 1) page += 1;
          else if (pick.button === 2) return;
          continue;
        }
        const card = shown[pick.card]!;
        const confirmed = await showSheet(ui.root, {
          title: UI_TEXT.shop.confirmTitle,
          subtitle: card.name,
          rows: [
            [UI_TEXT.shop.confirmPrice, fillText(UI_TEXT.shop.candidatePrice, { price })],
            [UI_TEXT.shop.confirmEffect, UI_TEXT.shop.confirmConsequence],
          ],
          buttons: [UI_TEXT.shop.cancel, UI_TEXT.shop.confirm],
        });
        if (ticket !== generation) return;
        if (!('button' in confirmed) || confirmed.button !== 1) continue;
        if (buyDelete(run, merchant, card.id, price)) {
          recorder?.note(run, '删卡', `${card.name} ${price} 金`);
          // 牌组变了：被删的卡位与已不能卖的槽位重新上货（KTD2）。
          shelf.cards = restockShelf(run, shelf.cards, undefined, CARDS_TABLE, SLOT_CAPS);
          syncCodex(run);
        }
        // 成交或失败都回到候选页，继续删下一张。
        page = 0;
      }
    }
    for (;;) {
      // The shelf stays on the stall for the whole visit: reopening shows the same goods.
      const shelf = (merchant.shelf ??= buildShelf(run, merchant, shelfBook(run, CARDS_TABLE), SLOT_CAPS));
      // A card cut or topped out since it was set out is replaced.
      shelf.cards = restockShelf(run, shelf.cards, undefined, CARDS_TABLE, SLOT_CAPS);
      const scale = priceScale(run, MERCHANT_PRICES);
      const refresh = refreshPrice(merchant, REFRESH_PRICES, scale), heal = healPrice(merchant, MERCHANT_PRICES, scale);
      const cards: SheetCard[] = shelf.cards.map(card => {
        const price = cardPrice(run, card, merchant, MERCHANT_PRICES), state = run.cardStates.find(s => s.card.id === card.id);
        // 满级卡已被 buildShelf 过滤，这里永远显示可买的下一级（R12：任何界面不出现 Lv6）。
        return { title: card.name, lines: [card.text.length > 22 ? `${card.text.slice(0, 21)}…` : card.text, state ? `买后 Lv${state.level + 2}` : '新卡 Lv1'], tag: `${price} 金`, face: ({ kind: 'card', mark: cutMark(card.id) } as const), disabled: run.gold < price };
      });
      cards.push({ title: '回血', lines: [`回复 ${MERCHANT_PRICES.healAmount} 点生命`], tag: `${heal} 金`, face: ({ kind: 'shape', shape: 'plus' } as const), disabled: run.gold < heal || run.player.hp >= run.player.maxHp });
      const deleteCost = deletePrice(run, merchant, MERCHANT_PRICES);
      const deleteReady = deleteCandidates(run).length > 0 && run.gold >= deleteCost;
      const pick = await showSheet(ui.root, {
        title: '行脚商人',
        subtitle: `还停留 ${mmss(merchant.countdown)}　·　金币 ${run.gold}${notice ? `　·　${notice}` : ''}`,
        cards,
        buttons: ['离开', `刷新 ${refresh} 金`, fillText(UI_TEXT.shop.deleteButton, { price: deleteCost })],
        disabledButtons: [false, false, !deleteReady],
      });
      if (ticket !== generation) return;
      if ('button' in pick) {
        if (pick.button === 0) break;
        if (pick.button === 1) {
          if (refreshShelf(run, merchant, refresh)) { recorder?.note(run, '刷新货架', `${refresh} 金`); }
        } else await deleteFlow(shelf);
      } else if (pick.card < shelf.cards.length) {
        const card = shelf.cards[pick.card]!;
        const price = cardPrice(run, card, merchant, MERCHANT_PRICES);
        if (buyCard(run, card, merchant, price)) {
          recorder?.note(run, '购买', `${card.name} ${price} 金`);
          const settled = applyOffer(run, { kind: 'card', card, isUpgrade: run.cardStates.some(s => s.card.id === card.id) }, CARDS_TABLE);
          if (settled.comprehension) {
            notice = `悟道：「${settled.comprehension.name}」升到 Lv${settled.comprehension.level}`;
            recorder?.note(run, '悟道', settled.comprehension.name);
          }
          // Only the bought slot gets new goods; slots that can no longer be sold are swapped too (R12).
          shelf.cards = restockShelf(run, shelf.cards, pick.card, CARDS_TABLE, SLOT_CAPS);
        }
        syncCodex(run);
      } else if (buyHeal(run, merchant, heal, MERCHANT_PRICES.healAmount)) recorder?.note(run, '购买', `回血 ${heal} 金`);
    }
    modal = false;
    scene = 'play';
    shopLatch = true;
    run.clock.paused = false;
    pointer.release();
    draw();
  }

  /** Confirms whether to enter the portal and summon the floor's BOSS. */
  async function portalConfirm(): Promise<void> {
    if (scene !== 'play' || modal || !run.boss.portalPrompt) return;
    const def = bossDef(run);
    const ticket = ++generation;
    scene = 'pause';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    const eliteWaiting = run.enemies.enemies.some(e => e.reward && e.hp > 0);
    const pick = await showSheet(ui.root, {
      title: '传送门已开启',
      subtitle: `${def ? `挑战本层守卫：${def.name}` : '是否进入 BOSS 战？'}${eliteWaiting ? '　·　还有精英没打，进去会放弃它的奖励' : ''}`,
      buttons: ['立即挑战', '继续发育'],
      rows: [['当前等级', String(run.level)], ['碎纸', String(run.scraps.length)], ['已剪卡牌', String(run.cards.sealed.length)]],
    });
    if (ticket !== generation) return;
    modal = false;
    scene = 'play';
    run.clock.paused = false;
    pointer.release();
    if ('button' in pick && pick.button === 0) enterPortal(run);
    else dismissPortal(run);
    syncCodex(run);
    draw();
  }

  /** Walking up to the stall opens it once; stepping away re-arms it. */
  function nearMerchant(): void {
    const m = run.merchant;
    const near = m.phase === 'present' && Math.hypot(m.x - run.player.x, m.y - run.player.y) < MERCHANT_REACH;
    if (!near) { if (m.phase !== 'present' || Math.hypot(m.x - run.player.x, m.y - run.player.y) > MERCHANT_REACH * 2) shopLatch = false; return; }
    if (!shopLatch) void shop();
  }

  /** Queues the guide lines the current state has earned, once per run (plan KTD13). */
  function guideTriggers(): void {
    if (scene !== 'play' || modal) return;
    const batch = guideNodesFor(run, observedLayer, UI_TEXT.guides.portalDistanceFactor);
    observedLayer = batch.observedLayer;
    for (const id of batch.nodes) triggerGuide(id);
  }

  /** Keyboard activation for the title's only primary button. */
  function activateTitle(): void {
    const button = ui.root.querySelector<HTMLButtonElement>('.screen .hit');
    button?.click();
  }

  function step(): void {
    if (keys.pressed('KeyM')) { sfx.setMuted(!sfx.isMuted()); savePrefs({ muted: sfx.isMuted() }); }
    if (scene === 'title') {
      const active = document.activeElement;
      const onControl = active instanceof Element && !!active.closest('button, a, input, select, textarea');
      // A focused button handles Enter/Space natively; clicking it again here
      // would start two title transitions from one key press.
      if (!onControl && (keys.pressed('Enter') || keys.pressed('Space'))) activateTitle();
    } else if (scene === 'play') {
      if (keys.pressed('Tab')) {
        const at = DAMAGE_PANEL_MODES.indexOf(loadPrefs().damagePanel);
        ranking = savePrefs({ damagePanel: DAMAGE_PANEL_MODES[(at + 1) % DAMAGE_PANEL_MODES.length]! });
      }
      if (keys.pressed('KeyP') || keys.pressed('Escape')) { keys.endStep(); void pauseGame(); return; }
      // Remember where everything stands before this step moves it, so the next
      // draw can glide between the two states (Area F U2).
      stage?.snapshot(run);
      stepRun(run, pointer.input(keys), STEP);
      damageHud.sample(run);
      recorder?.observe(run, STEP, perf.take);
      if (run.t >= nextSave) { nextSave = run.t + RUN_LOG.autosave_seconds; keepUnfinished(); }
      if (!modal && !run.clock.paused) guides.tick(STEP);
      stage?.fire(run);
      playEventsFrom(run.events, sfx);
      run.events.clear();
      if (run.phase === 'settlement') endRun(); // the hero fell
      else if (run.layerIndex > handledLayer) void nextFloor();
      else if ((run.eliteRewards ?? 0) > 0 || run.level > handledLevel) void levelUp();
      else if (run.boss.portalPrompt) void portalConfirm();
      else nearMerchant();
      syncCodex(run);
      guideTriggers();
    } else if (scene === 'pause' && (keys.pressed('KeyP') || keys.pressed('Escape'))) {
      keys.endStep();
      void resumeGame();
      return;
    }
    keys.endStep();
  }

  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const stage = await createStage(canvas);
  stage.configure({ screenShake: prefs.screenShake, damageNumbers: prefs.damageNumbers });
  // The fixed-step clock's alpha (how far the game is between two steps) is what
  // the visuals interpolate on (Area F U2).
  const advance = makeFixedStep(step);
  let lastFrame = clock.now();
  stage.onFrame(() => {
    const now = clock.now();
    const seconds = Math.max(0, now - lastFrame);
    lastFrame = now;
    // The monitor counts the frame before any return below: a frozen screen is a
    // gap in the record, never a still frame (R10).
    const live = !modal && scene === 'play';
    perf.sample({
      now, gameSeconds: run.t, playing: live,
      enemies: run.enemies.enemies.length, layer: currentLayer(run).name, boss: run.phase === 'boss',
    });
    if (manual) return;
    const alpha = advance(seconds);
    // A modal screen is up: keep stepping (so P/Esc still closes it) but stop
    // repainting the battlefield behind it (Area F U2/KTD3).
    const frozen = !live;
    stage.setIdle(frozen);
    if (frozen) return;
    stage.animate(seconds, run);
    draw(run.clock.paused ? 1 : alpha);
  });

  install({
    get scene() { return scene; },
    get state() { return run; },
    get prefs() { return loadPrefs(); },
    press: keys.press,
    hold: keys.hold,
    step(n = 1, shouldDraw = true) {
      for (let i = 0; i < n; i++) step();
      if (shouldDraw) { draw(); stage.render(); }
    },
    stats: () => stage.stats(),
  });

  // Losing focus is an automatic pause, never a silent death while away. The
  // frame monitor forgets its last frame too, so the time away is not one gap (R10).
  window.addEventListener('blur', () => {
    perf.invalidate();
    if (scene !== 'title' && run.phase !== 'settlement') recorder?.note(run, '切走窗口');
    if (scene === 'play' && !modal) void pauseGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { perf.invalidate(); keepUnfinished(); }
  });
  window.addEventListener('pagehide', keepUnfinished);

  // Tab belongs to the damage panel in battle; every other screen keeps native
  // keyboard focus order (plan U8/KTD9).
  addEventListener('keydown', event => {
    if (event.code !== 'Tab') return;
    if (scene === 'damage' || (scene === 'play' && !modal)) event.preventDefault();
  });

  const asked = params.get('scene');
  if (asked === 'play') {
    newRun();
    syncCodex(run);
    scene = 'play';
    modal = false;
    run.clock.paused = false;
    triggerGuide('move');
  } else if (asked === 'pause') {
    newRun();
    syncCodex(run);
    scene = 'play';
    modal = false;
    run.clock.paused = false;
    void pauseGame();
  } else if (asked === 'settlement') {
    newRun();
    syncCodex(run);
    endRun();
  } else if (asked === 'stance') {
    void chooseStance();
  } else {
    void showTitle();
  }

  draw();
  stage.render();
  if (manual) return;
  stage.start();
}
