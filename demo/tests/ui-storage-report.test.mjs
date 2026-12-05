import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createSaveStore, computeMetaPayout } from '../src/storage/save.mjs';
import { createOnboardingController, cutRuleLines, layerEnterText } from '../src/ui/onboarding.mjs';
import { formatPlaytestReport, copyReportWithFallback } from '../src/ui/report.mjs';
import { finalizeAndPresentSettlement } from '../src/ui/settlement.mjs';
import { buildLevelUpViewModel, renderLevelUpModalDom } from '../src/ui/levelup.mjs';
import { buildMerchantViewModel, renderMerchantModalDom } from '../src/ui/merchant-ui.mjs';
import { renderCardSvg } from '../src/render/looks.mjs';
import { buildCharacterSelectViewModel, buildPauseViewModel } from '../src/ui/screens.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const constants = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8'));
const charactersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8'));
const cardsData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'), 'utf8'));

function createMiniDom() {
  const els = new Map();
  function makeEl(id) {
    return {
      id,
      textContent: '',
      innerHTML: '',
      value: '',
      disabled: false,
      focused: false,
      selected: false,
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (this._set.has(c)) this._set.delete(c);
            else this._set.add(c);
          } else if (force) {
            this._set.add(c);
          } else {
            this._set.delete(c);
          }
        },
        contains(c) { return this._set.has(c); },
      },
      focus() { this.focused = true; },
      select() { this.selected = true; },
      children: [],
      appendChild(child) { this.children.push(child); },
    };
  }

  for (const id of [
    'storage-banner',
    'modal-settlement',
    'modal-merchant',
    'merchant-cards',
    'settlement-heading',
    'settlement-subheading',
    'settlement-outcome-badge',
    'settlement-stats',
    'settlement-death-review',
    'btn-retry-same',
    'btn-back-title',
    'report-fallback-box',
    'report-copy-status',
    'report-textarea',
    'levelup-cut-tip',
    'modal-levelup',
    'levelup-title',
    'levelup-subtitle',
    'levelup-cuts-left',
    'btn-levelup-reroll',
    'btn-levelup-cut-mode',
    'levelup-cards',
    'levelup-empty-wrap',
    'btn-levelup-continue',
  ]) {
    els.set(id, makeEl(id));
  }

  return {
    getElementById(id) { return els.get(id) || null; },
    createElement(tag) { return makeEl(tag); },
  };
}

test('storage blocker sets storageOk=false, keeps session memory functional, and renders UI before save', () => {
  const doc = createMiniDom();
  const throwingStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() {
      orderLog.push('save_called');
      assert.equal(doc.getElementById('modal-settlement').classList.contains('hidden'), false);
      assert.ok(doc.getElementById('settlement-heading').textContent.length > 0);
      orderLog.push('ui_verified_before_save');
      throw new Error('QuotaExceededError');
    },
  };

  const store = createSaveStore({ storage: throwingStorage, maxHistory: constants.maxHistoryEntries });
  const initial = store.load();
  assert.equal(store.storageOk, false);
  assert.equal(initial.metaGold, 0);

  const orderLog = [];

  const run = {
    phase: 'LOST',
    characterId: 'formationist',
    characterNameZh: '剑阵师',
    seed: 7,
    layerIndex: 2,
    gold: 120,
    killsTotal: 90,
    bountyEarnedTotal: 60,
    pickupsCount: { heal: 2, magnet: 1, nuke: 0 },
    layerTimesSec: [
      { layerIndex: 1, elapsedSec: 185, frenzied: false },
      { layerIndex: 2, elapsedSec: 210, frenzied: false },
    ],
    cutsHistory: [{ cutIndex: 1, cardId: 'w_volley', nameZh: '飞剑连射', layerIndex: 1 }],
    ownedCards: new Map([[
      'w_orbit',
      { cardId: 'w_orbit', level: 3, card: cardsData.cards.find((c) => c.id === 'w_orbit') },
    ]]),
    lastDeathSummary: {
      layerIndex: 2,
      elapsedLayerSec: 210,
      phaseAtDeath: 'BOSS_ACTIVE',
      killer: '裂阵构筑体',
      damageSource: 'boss_cut_move',
      sourceCard: 'w_volley',
      cutIndex: 1,
      mutualKill: false,
    },
  };

  const settled = finalizeAndPresentSettlement({
    doc,
    run,
    saveStore: store,
    constants,
  });

  assert.equal(orderLog[0], 'save_called');
  assert.equal(orderLog[1], 'ui_verified_before_save');
  assert.equal(settled.payoutGold, 60);
  assert.equal(store.getState().metaGold, 60);
  assert.equal(doc.getElementById('modal-settlement').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('storage-banner').classList.contains('hidden'), false);
  assert.ok(doc.getElementById('settlement-death-review').innerHTML.includes('裂阵构筑体'));
  assert.equal(doc.getElementById('btn-retry-same').disabled, false);
  assert.equal(doc.getElementById('btn-back-title').disabled, false);

  assert.equal(computeMetaPayout(120, 'WON', constants), 120);
  assert.equal(computeMetaPayout(120, 'LOST', constants), 60);
});

test('playtest unlock-all enables Sword Formationist at 0 gold and pause VM carries held cards + cuts', () => {
  const vmLocked = buildCharacterSelectViewModel({
    charactersData,
    saveState: { metaGold: 0, unlockedCharacters: ['swordmaster'] },
    unlockAll: false,
    selectedCharacterId: 'swordmaster',
  });
  const formLocked = vmLocked.cards.find((c) => c.id === 'formationist');
  assert.equal(formLocked.playable, false);
  assert.equal(formLocked.canBuy, false);

  const vmUnlocked = buildCharacterSelectViewModel({
    charactersData,
    saveState: { metaGold: 0, unlockedCharacters: ['swordmaster'] },
    unlockAll: true,
    selectedCharacterId: 'formationist',
  });
  assert.equal(vmUnlocked.cards.find((c) => c.id === 'formationist').playable, true);

  const pauseVm = buildPauseViewModel({
    ownedCards: new Map([[
      'w_homing',
      { cardId: 'w_homing', level: 4, card: cardsData.cards.find((c) => c.id === 'w_homing') },
    ]]),
    cutsHistory: [{ cutIndex: 1, nameZh: '扇射', layerIndex: 1 }],
  });
  assert.equal(pauseVm.heldCards[0].level, 4);
  assert.equal(pauseVm.cutHistory[0].nameZh, '扇射');
});

test('levelup & merchant view models handle cut cancellation, disabled reasons, 0 offers, and sold-out state', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const run = {
    phase: 'RUN',
    gold: 100,
    cutsLeft: 0,
    rerollCountThisModal: 0,
    ownedCards: new Map([['w_homing', { cardId: 'w_homing', level: 2, card: cardById.get('w_homing') }]]),
    player: { hp: 100, maxHp: 100 },
    merchant: {
      offers: [
        { card: cardById.get('w_fan'), price: 60, sold: true },
        { card: cardById.get('w_nway'), price: 140, sold: false },
      ],
    },
  };

  const lvNoCharges = buildLevelUpViewModel({
    run,
    mode: 'levelup',
    offers: [cardById.get('w_homing')],
    cutMode: false,
    constants,
  });
  assert.equal(lvNoCharges.canCut, false);
  assert.equal(lvNoCharges.cutDisabledReason, '剪卡次数已用尽');

  run.cutsLeft = 2;
  run.phase = 'BOSS_ACTIVE';
  const lvBoss = buildLevelUpViewModel({
    run,
    mode: 'levelup',
    offers: [cardById.get('w_homing')],
    cutMode: true,
    constants,
  });
  assert.equal(lvBoss.canCut, false);
  assert.equal(lvBoss.cutDisabledReason, 'BOSS 战期间禁用剪卡');

  const lvEmpty = buildLevelUpViewModel({ run, mode: 'levelup', offers: [], cutMode: false, constants });
  assert.equal(lvEmpty.isEmpty, true);

  const lvCutOwned = buildLevelUpViewModel({
    run: { ...run, phase: 'RUN' },
    mode: 'levelup',
    offers: [cardById.get('w_homing')],
    cutMode: true,
    constants,
  });
  assert.equal(lvCutOwned.offers[0].cutRewardText, '追踪剑 → Lv3 · 金币 +25');
  assert.equal(lvCutOwned.offers[0].typeZh, '武器');
  const doc = createMiniDom();
  renderLevelUpModalDom(doc, lvCutOwned, {});
  const cardHtml = doc.getElementById('levelup-cards').children[0].innerHTML;
  assert.ok(cardHtml.includes('追踪剑 → Lv3') && cardHtml.includes('若剪掉 · BOSS 会') && cardHtml.includes('武器'));
  assert.equal(/丢失|weapon/.test(cardHtml), false);

  const mVm = buildMerchantViewModel({ run, constants });
  assert.equal(mVm.canHeal, false);
  assert.equal(mVm.offers[0].sold, true);
  assert.equal(mVm.offers[1].affordable, false);
});

test('onboarding fires all 5 tips once each via FIFO queue and modal cut-cost anchor', () => {
  const ob = createOnboardingController({ seenFlags: {}, portalDelaySec: 8 });
  assert.equal(ob.trigger('move'), true);
  // Portal queued immediately at t=0 waits until move clears or 8s delay
  assert.equal(ob.canShowPortalAtStart({ elapsedSec: 1.0 }), false);
  assert.equal(ob.canShowPortalAtStart({ elapsedSec: 8.5 }), true);

  assert.equal(ob.trigger('move'), false);
  assert.equal(ob.trigger('cut_cost'), true);
  assert.equal(ob.trigger('portal'), true);
  assert.equal(ob.trigger('merchant'), true);
  assert.equal(ob.trigger('boss_shard'), true);
  assert.equal(ob.getQueueLength() >= 4, true);

  const first = ob.popActiveHudToast();
  assert.equal(first.id, 'move');
});

test('report formatter outputs complete fields and falls back to selected textarea when clipboard rejects', async () => {
  const run = {
    phase: 'LOST',
    characterNameZh: '御剑者',
    seed: 314,
    gold: 42,
    layerTimesSec: [
      { layerIndex: 1, elapsedSec: 140, frenzied: false },
      { layerIndex: 2, elapsedSec: 430, frenzied: true },
    ],
    cutsHistory: [
      { cutIndex: 1, nameZh: '追踪剑', cardId: 'w_homing', layerIndex: 1 },
      { cutIndex: 2, nameZh: '暗球', cardId: 'w_darkorb', layerIndex: 2 },
    ],
    ownedCards: new Map([
      ['w_fan', { cardId: 'w_fan', level: 4, card: cardsData.cards.find((c) => c.id === 'w_fan') }],
    ]),
    lastDeathSummary: {
      layerIndex: 2,
      elapsedLayerSec: 430,
      phaseAtDeath: 'BOSS_ACTIVE',
      killer: '裂阵构筑体',
      damageSource: 'boss_cut_move',
      sourceCard: 'w_darkorb',
      cutIndex: 2,
      mutualKill: false,
    },
  };

  const text = formatPlaytestReport(run);
  assert.ok(text.includes('御剑者'));
  assert.ok(text.includes('失败'));
  assert.ok(text.includes('狂暴'));
  assert.ok(text.includes('#1 追踪剑'));
  assert.ok(text.includes('扇射 Lv.4'));
  assert.ok(text.includes('裂阵构筑体'));
  assert.ok(text.includes('w_darkorb'));

  const doc = createMiniDom();
  const res = await copyReportWithFallback({
    text,
    clipboard: {
      async writeText() { throw new Error('NotAllowedError'); },
    },
    doc,
  });
  assert.equal(res.copiedByApi, false);
  assert.equal(res.fallbackShown, true);
  assert.equal(doc.getElementById('report-fallback-box').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('report-textarea').selected, true);
  assert.ok(doc.getElementById('report-copy-status').textContent.includes('Ctrl+C'));

  // Async clipboard completion after leaving modal-settlement must abort DOM updates
  const hiddenDoc = createMiniDom();
  hiddenDoc.getElementById('modal-settlement').classList.add('hidden');
  hiddenDoc.getElementById('report-fallback-box').classList.add('hidden');
  const abortedRes = await copyReportWithFallback({
    text,
    clipboard: { async writeText() {} },
    doc: hiddenDoc,
  });
  assert.equal(abortedRes.aborted, true);
  assert.equal(hiddenDoc.getElementById('report-fallback-box').classList.contains('hidden'), true);
});

test('level-up screens never mention losing a level or a scissor icon that does not exist', () => {
  for (const file of ['src/main.mjs', 'src/ui/levelup.mjs']) {
    const text = fs.readFileSync(path.join(PLAYTEST_ROOT, file), 'utf8');
    assert.equal(/丢失当前|剪刀图标/.test(text), false, `${file} still shows outdated cut wording`);
  }
});

const layersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'layers.json'), 'utf8'));
const readSrc = (file) => fs.readFileSync(path.join(PLAYTEST_ROOT, 'src', file), 'utf8');

test('the merchant shows a card with the same art as the level-up table and a Chinese type', () => {
  const card = cardsData.cards.find((c) => c.id === 'w_fan');
  const doc = createMiniDom();
  for (const id of ['modal-merchant', 'merchant-cards']) {
    if (!doc.getElementById(id)) throw new Error(`mini DOM is missing ${id}`);
  }
  renderMerchantModalDom(doc, buildMerchantViewModel({ run: { gold: 500, player: { hp: 1, maxHp: 9 }, merchant: { offers: [{ card, price: 60 }] } }, constants }), {});
  const html = doc.getElementById('merchant-cards').children[0].innerHTML;
  assert.ok(html.includes(renderCardSvg(card, 156)));
  assert.ok(html.includes('武器') && !html.includes('weapon'));
});

test('settlement and report describe a death in words and keep all six cuts', () => {
  const cutsHistory = cardsData.cards.slice(0, 6).map((c, i) => ({ cutIndex: i + 1, cardId: c.id, nameZh: c.nameZh, layerIndex: 1 }));
  const run = {
    phase: 'LOST', gold: 10, killsTotal: 3, characterNameZh: '御剑者', cutsHistory, ownedCards: new Map(),
    lastDeathSummary: { layerIndex: 1, phaseAtDeath: 'BOSS_ACTIVE', elapsedLayerSec: 60, killer: '断律巡狩者', damageSource: 'boss_cut_move', sourceCard: cutsHistory[0].cardId, cutIndex: 1 },
  };
  const doc = createMiniDom();
  finalizeAndPresentSettlement({ doc, run, saveStore: { storageOk: true, recordRunOutcome: () => ({ nextState: {} }) }, constants });
  const screen = doc.getElementById('settlement-stats').innerHTML + doc.getElementById('settlement-death-review').innerHTML;
  for (const text of [screen, formatPlaytestReport(run)]) {
    assert.equal(/BOSS_ACTIVE|boss_cut_move/.test(text), false);
    assert.ok(text.includes('BOSS 用出你剪掉的招') && text.includes(cutsHistory[0].nameZh));
  }
  assert.ok(screen.includes('<p>6 / '));
});

test('gold is never used as text colour on paper', () => {
  const css = readSrc('styles.css');
  const goldText = [...css.matchAll(/([^{}]+)\{[^{}]*(?<![-\w])color:\s*(var\(--gold\)|#E3A81B)/gi)].map((m) => m[1].trim());
  assert.deepEqual(goldText, ['.meta-wallet .gold-val'], 'only the gold figure on the ink block may use gold text');
});

test('tutorial and quick reference describe the current cutting rules', () => {
  const lines = cutRuleLines(layersData, constants).join('\n');
  assert.ok(lines.includes(layersData.layers.map((l) => l.cutChargesGranted).join(' / ')));
  assert.ok(lines.includes(`最多存 ${constants.maxCutChargesStored} 次`));
  assert.ok(lines.includes('打 8 折') && lines.includes('每次乘 0.6') && lines.includes('最低 15%'));
  for (const layer of layersData.layers) {
    assert.ok(layerEnterText(layersData, layer.layerIndex).includes(`发 ${layer.cutChargesGranted} 次`));
  }
  for (const file of ['ui/onboarding.mjs', 'template.html', 'main.mjs', 'ui/levelup.mjs', 'ui/merchant-ui.mjs']) {
    assert.equal(/冷青|红粉|暖琥珀|剪刀图标|清空等级|丢失当前|3 \/ 2 \/ 1|上限 6 次|0\.8 衰减/.test(readSrc(file)), false, `${file} has outdated wording`);
  }
});

