import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { hexHueDeg, hueDistanceDeg, assertHueGuard } from '../src/render/palette.mjs';
import { renderCardSvg, entityLook, cardLook, renderEntitySvg, COLORS, CARD_COLOR_NAMES, PART_NAMES } from '../src/render/looks.mjs';
import { spawnEnemyFromDef } from '../src/sim/enemies.mjs';
import { settleKilledEnemy, FX_EVENT_CAP } from '../src/sim/enemy-settle.mjs';
import { orbitGeometry } from '../src/sim/weapons.mjs';
import { bossDashLanding } from '../src/sim/boss.mjs';
import { createVfxState, stepVfx, consumeFxEvents } from '../src/render/vfx.mjs';
import { startCutSequence, consumeCutSequenceKey } from '../src/render/cut-sequence.mjs';
import { computeViewportLayout, renderWorld, HOSTILE_PROJECTILE_SHAPE, ITEM_RENDER_SPECS } from '../src/render/renderer.mjs';
import { B, SH, rough, xf, makePaperContext, LEGACY_HEXES } from '../src/render/paper.mjs';
import { formatHudState } from '../src/render/hud.mjs';
import { createSfxEngine } from '../src/audio/sfx.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const constants = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8'));
const cardsData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'), 'utf8'));

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test('all 131 cards render distinct non-empty vector SVGs with zero circles and zero emoji', () => {
  const svgs = new Set();
  for (const card of cardsData.cards) {
    const svg = renderCardSvg(card);
    assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'), `${card.id} invalid SVG`);
    assert.equal(svg.includes('<circle'), false, `${card.id} SVG must not use <circle>`);
    assert.equal(EMOJI_RE.test(svg), false, `${card.id} SVG must not contain emoji`);
    svgs.add(svg);
  }
  assert.equal(svgs.size, 131, 'all 131 cards must produce distinct SVGs');

  const elite = entityLook('enemy', { shape: 'notched_octagon' });
  assert.ok(elite.layers[0].pts(22).length >= 8);
});

test('hue guard (Spec Mode 2026-12-05: B 裁纸台 palette, hueGuardMinDeg=0 跳过检查)', () => {
  const diff = hueDistanceDeg(hexHueDeg(constants.palette.hostileProjectile), hexHueDeg(constants.palette.gold));
  // B 裁纸台色盘里 red(#D8381F) 和 gold(#E3A81B) hue diff 不一定 >= 45
  // hueGuardMinDeg=0 时 assertHueGuard 直接返回（不抛）
  assert.doesNotThrow(() => assertHueGuard(constants.palette));
  // hueGuardMinDeg>0 且冲突时抛
  assert.throws(
    () => assertHueGuard({ ...constants.palette, hueGuardMinDeg: 45, hostileProjectile: '#FF9A4A' }),
    /hue/i
  );
});

function startedCut(reducedMotion = false) {
  const card = cardsData.cards.find((c) => c.id === 'w_homing');
  const entry = { cardId: card.id, cutIndex: 1, nameZh: card.nameZh, lookSpec: card.lookSpec, elixirText: '追踪剑 → Lv2', goldAdded: 25, goldRepaid: 0 };
  const vfx = createVfxState();
  startCutSequence(vfx, { card, entry, cardIndex: 0, boss: enemiesData.bosses[0], carriedCuts: [entry], reducedMotion, constants });
  return { vfx, entry, card };
}

test('the cut presentation lasts three seconds, or 0.6 seconds with reduced motion, then ends', () => {
  for (const [reduced, seconds] of [[false, 3.0], [true, 0.6]]) {
    const { vfx } = startedCut(reduced);
    assert.equal(vfx.cutAnim.durationSec, seconds);
    let elapsed = 0;
    while (vfx.cutAnim && elapsed < 10) {
      stepVfx(vfx, 1 / 60);
      elapsed += 1 / 60;
    }
    assert.ok(Math.abs(elapsed - seconds) < 0.05, `ended after ${elapsed}s`);
  }
});

test('the first fresh key press only skips the presentation; held-key repeats do nothing', () => {
  const { vfx } = startedCut();
  assert.equal(consumeCutSequenceKey(vfx, { code: 'Digit1', repeat: true }), true);
  assert.ok(vfx.cutAnim, 'an auto-repeat of the confirming key must not skip');
  assert.equal(consumeCutSequenceKey(vfx, { code: 'Digit1', repeat: false }), true);
  assert.equal(vfx.cutAnim, null);
  assert.equal(consumeCutSequenceKey(vfx, { code: 'Digit1', repeat: false }), false);
});

test('the presentation draws at every moment and names the learned move and the reward', () => {
  for (const reduced of [false, true]) {
    const { vfx, entry } = startedCut(reduced);
    const before = JSON.stringify(entry);
    const words = [];
    while (vfx.cutAnim) {
      const rec = recordingCtx();
      rec.ctx.fillText = (s) => words.push(s);
      renderWorld(rec.ctx, bareRun(), vfx, computeViewportLayout(1600, 900, 1, constants), {}, constants);
      assert.ok(rec.shapes.every((s) => s.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
      stepVfx(vfx, 0.05);
    }
    assert.ok(words.includes('BOSS 学会了「追踪剑」'));
    assert.ok(words.includes('你得到：追踪剑 → Lv2 · 金币 +25'));
    assert.equal(JSON.stringify(entry), before);
  }
});

test('viewport projection fits 1600x900 up to 21:9 with HiDPI scaling and formats HUD fields cleanly', () => {
  const layout169 = computeViewportLayout(1280, 720, 2, constants);
  assert.equal(layout169.logicalWidth, 1600);
  assert.equal(layout169.logicalHeight, 900);
  assert.equal(layout169.backingWidth, 2560);
  assert.equal(layout169.backingHeight, 1440);

  const layout219 = computeViewportLayout(2560, 1080, 1, constants);
  assert.ok(layout219.logicalWidth > 1600);
  assert.equal(layout219.logicalHeight, 900);

  const hud = formatHudState(
    {
      phase: 'RUN',
      layerIndex: 2,
      clock: { layerT: 414.2 },
      gold: 88,
      cutsLeft: 4,
      frenzyActive: false,
      player: { level: 5, xp: 20, xpNext: 70, hp: 60, maxHp: 100, shield: 10 },
      pauseManager: { isPaused: () => true },
      boss: null,
    },
    constants
  );
  assert.equal(hud.layerText, '第 2/3 层');
  assert.equal(hud.timerText, '06:54');
  assert.equal(hud.preRageSecLeft, 6);
  assert.equal(hud.paused, true);
  assert.equal(hud.cutsLeft, 4);
});

test('Web Audio SFX synth enforces per-category cooldown throttling under rapid burst calls', () => {
  let oscCreated = 0;
  let nowSec = 1.0;
  const mockCtx = {
    state: 'running',
    currentTime: nowSec,
    destination: {},
    resume() {},
    createOscillator() {
      oscCreated += 1;
      return {
        type: 'triangle',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
      };
    },
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    },
  };

  const sfx = createSfxEngine({ createContext: () => mockCtx, nowMs: () => nowSec * 1000 });
  for (let i = 0; i < 20; i++) {
    nowSec += 0.01;
    mockCtx.currentTime = nowSec;
    sfx.play('hit');
    sfx.play('shoot');
  }
  assert.ok(oscCreated < 12, `expected throttling under 20x2 calls at 10ms, got ${oscCreated}`);

  sfx.setMuted(true);
  const beforeMuted = oscCreated;
  nowSec += 1.0;
  sfx.play('cut');
  assert.equal(oscCreated, beforeMuted);
});

test('hostile projectiles use distinct silhouette from XP orbs/gold/items and BOSS activeCast draws warning telegraph', () => {
  const pickupShapes = new Set(['rhombus', 'layered_hexagon', ...Object.values(ITEM_RENDER_SPECS).map((s) => s.shape)]);
  assert.equal(pickupShapes.has(HOSTILE_PROJECTILE_SHAPE), false, 'hostile projectiles must not share silhouette with any pickup');

  const ops = [];
  const noop = () => {};
  const ctx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      setLineDash: (arr) => ops.push({ op: 'setLineDash', arr }),
      stroke: () => ops.push({ op: 'stroke', strokeStyle: ctx.strokeStyle }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
    }
  );

  const viewport = computeViewportLayout(1280, 720, 1, constants);
  const baseRun = {
    phase: 'BOSS_ACTIVE',
    clock: { t: 12 },
    player: { x: 0, y: 0, hitRadius: 12, shield: 0, hitFlashUntil: -1 },
    cutsHistory: [],
    boss: {
      x: 200,
      y: 0,
      radius: 36,
      hitFlashUntil: -1,
      activeCast: { move: { prototype: 'aoe', params: { radius: 90 } }, targetX: 0, targetY: 0 },
    },
  };
  renderWorld(ctx, baseRun, { screenShake: null }, viewport, {}, constants);
  assert.ok(ops.some((o) => o.strokeStyle === constants.palette.hostileProjectile), 'aoe telegraph should stroke in hostileProjectile color');

  ops.length = 0;
  baseRun.boss.activeCast = { move: { prototype: 'projectile', params: {} }, targetX: 0, targetY: 0 };
  renderWorld(ctx, baseRun, { screenShake: null }, viewport, {}, constants);
  assert.ok(ops.some((o) => o.op === 'setLineDash'), 'projectile telegraph should draw dashed aim line');
});

test('paper kernel: B palette, SH factory, deterministic rough edges, Node-safe grain', () => {
  assert.equal(B.paper, '#EDE6D6');
  assert.equal(B.ink, '#201B17');
  // SH 厂返回中心点在原点的多边形
  assert.equal(SH.tri(10).length, 3);
  assert.equal(SH.player(10).length, 8);
  assert.equal(SH.boss(10).length, 14); // star(7) = 14 点
  // rough 确定性：同输入同输出（纸片移动旋转时边缘不变）
  const pts = SH.dart(10);
  const a = rough(pts, 1.4);
  const b2 = rough(pts, 1.4);
  assert.deepEqual(a, b2);
  // 大纸片边长超过 22 时按 L/22 细分（原版 L320）
  const big = SH.hex(30);
  assert.ok(rough(big, 1.4).length > big.length, 'rough 应细分长边');
  // xf 保持点数且为刚性变换
  const moved = xf(pts, 100, 50, 0, 1);
  assert.equal(moved.length, pts.length);
  assert.ok(Math.abs(moved[0][0] - (100 + pts[0][0])) < 1e-9);
  // Node 环境无 document：grain 返回 null 但 paper 渲染不抛
  const pc = makePaperContext();
  assert.equal(pc.grainPatternOrNull({}), null);
  const noopCtx = new Proxy({}, { get: () => () => {} });
  assert.doesNotThrow(() => pc.paper(noopCtx, a, B.red, 5, 1.2));
  // 旧色板黑名单存在且含本次事故的代表色
  assert.ok(LEGACY_HEXES.includes('#7CE8FF'));
  assert.ok(LEGACY_HEXES.includes('#090D16'));
});

test('paper renderer: maps entities to SH vocabulary and never uses legacy hexes', () => {
  const noop = () => {};
  const fills = [];
  const ctx = new Proxy(
    { fillStyle: '', strokeStyle: '', lineWidth: 1, setLineDash: noop },
    {
      get(t, p) { if (p in t) return t[p]; return noop; },
      set(t, p, v) { if (p === 'fillStyle') fills.push(v); t[p] = v; return true; },
    }
  );
  const viewport = computeViewportLayout(1280, 720, 1, constants);
  const run = {
    phase: 'RUN', clock: { t: 1 },
    player: { x: 800, y: 450, angle: 0, hitRadius: 12, visualRadius: 16, hp: 80, maxHp: 100, hitFlashUntil: -1, shape: 'blade_chevron' },
    enemies: [
      { id: 1, x: 700, y: 400, radius: 14, angle: 0, shape: 'triangle', colorRole: 'enemyNormal', hitFlashUntil: -1 },
      { id: 2, x: 900, y: 400, radius: 20, angle: 0, shape: 'layered_hexagon', colorRole: 'enemyHeavy', hitFlashUntil: -1 },
      { id: 3, x: 800, y: 350, radius: 13, angle: 0, shape: 'rhombus', colorRole: 'enemyRanged', hitFlashUntil: -1 },
    ],
    friendlyProjectiles: [{ x: 820, y: 450, vx: 1, vy: 0 }],
    enemyProjectiles: [{ x: 760, y: 450, vx: -1, vy: 0, radius: 8 }],
    xpOrbs: [{ x: 800, y: 500 }],
    goldPickups: [{ x: 830, y: 500, a: 0 }],
    itemPickups: [], summons: [], zones: [], cutsHistory: [],
  };
  assert.doesNotThrow(() => renderWorld(ctx, run, { hitSparks: [] }, viewport, {}, constants));
  // B 色板代表性颜色确实被使用
  assert.ok(fills.includes(B.red));
  assert.ok(fills.includes(B.wine));
  assert.ok(fills.includes(B.orange));
  assert.ok(fills.includes(B.ink));
  assert.ok(fills.includes(B.blue));
  assert.ok(fills.includes(B.gold));
  // 旧色板零残留（渲染 fillStyle 维度）
  for (const hex of LEGACY_HEXES) assert.equal(fills.includes(hex), false, `legacy hex leaked: ${hex}`);
});

test('card SVG and src tree contain zero legacy palette hexes', () => {
  for (const card of cardsData.cards) {
    const svg = renderCardSvg(card);
    for (const hex of LEGACY_HEXES) {
      assert.equal(svg.includes(hex), false, `${card.id} leaks legacy ${hex}`);
    }
  }
  const srcRoot = path.join(PLAYTEST_ROOT, 'src');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
  const offenders = [];
  for (const file of walk(srcRoot)) {
    if (!/\.(mjs|css|html)$/.test(file)) continue;
    // paper.mjs 是 LEGACY_HEXES 黑名单的定义处，豁免
    if (file.endsWith(path.join('render', 'paper.mjs'))) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const hex of LEGACY_HEXES) {
      if (text.includes(hex)) offenders.push(`${path.relative(srcRoot, file)} -> ${hex}`);
    }
  }
  assert.equal(offenders.length, 0, 'legacy hexes remain:\n' + offenders.join('\n'));
});

const enemiesData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'enemies.json'), 'utf8'));
const charactersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8'));

function silhouetteKey(look) {
  return look.layers.map((l) => `${l.color}:${l.pts(20).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}`).join('|');
}

test('every existing enemy, elite, BOSS and character resolves to its own paper silhouette', () => {
  const groups = [
    ['enemy', [...enemiesData.normalEnemies, ...enemiesData.normalEnemies.map((e) => e.splitChild).filter((c) => c?.shape), enemiesData.elite]],
    ['boss', enemiesData.bosses],
    ['character', charactersData.characters],
  ];
  for (const [kind, entries] of groups) {
    const keys = entries.map((entry) => {
      const look = entityLook(kind, entry);
      assert.equal(look.part, entry.shape, `${kind} ${entry.shape} must have its own paper part`);
      return silhouetteKey(look);
    });
    assert.equal(new Set(keys).size, keys.length, `${kind} silhouettes must be pairwise distinct`);
  }
});

test('data entries without a known look fall back to defaults and can name an existing part or colour', () => {
  assert.equal(entityLook('enemy', {}).part, 'default');
  assert.equal(entityLook('enemy', { shape: 'no_such_part' }).part, 'default');
  assert.equal(entityLook('boss', { shape: 'toString' }).part, 'default');
  assert.equal(entityLook('enemy', { shape: 'no_such_part', colorRole: 'enemyHeavy' }).layers[0].color, COLORS.wine);
  assert.ok(PART_NAMES.enemy.includes('dart'));
  assert.equal(entityLook('enemy', { shape: 'dart', look: { color: 'plum' } }).layers[0].color, COLORS.plum);
  assert.equal(entityLook('enemy', { shape: 'dart', look: { color: 'nope' } }).layers[0].color, COLORS.red);
  const spawned = spawnEnemyFromDef({ id: 'x', hp: 1, speed: 1, damage: 1, shape: 'dart', look: { color: 'plum' } }, null, { x: 0, y: 0 });
  assert.deepEqual(spawned.look, { color: 'plum' });
  assert.ok(renderEntitySvg('character', { shape: 'hex_star_sigil' }).includes('<polygon'));
});

test('a card keeps one colour and icon everywhere and never uses a threat colour', () => {
  const threat = [COLORS.red, COLORS.wine];
  for (const name of CARD_COLOR_NAMES) assert.equal(threat.includes(COLORS[name]), false);
  for (const card of cardsData.cards) {
    const look = cardLook(card);
    const fromHistory = cardLook({ cardId: card.id, lookSpec: card.lookSpec });
    assert.deepEqual(fromHistory, look, `${card.id} must look the same in cut history`);
    assert.equal(threat.includes(look.color), false);
    const svg = renderCardSvg(card);
    assert.ok(svg.includes(`fill="${look.color}"`), `${card.id} DOM tile colour`);
    const [x, y] = look.polys[0].pts[0];
    assert.ok(svg.includes(`${(24 + x * 17).toFixed(2)},${(24 + y * 17).toFixed(2)}`), `${card.id} DOM points match canvas points`);
  }
  const forced = cardLook({ ...cardsData.cards[0], look: { color: 'sky', icon: 'shardPlus' } });
  assert.equal(forced.color, COLORS.sky);
  assert.equal(forced.polys.length, 1);
});

/** Records every filled and stroked polygon, so tests can check what was actually drawn. */
function recordingCtx() {
  const shapes = [];
  let path = [];
  const ctx = new Proxy(
    {
      fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      beginPath: () => { path = []; },
      moveTo: (x, y) => path.push([x, y]),
      lineTo: (x, y) => path.push([x, y]),
      fill: () => shapes.push({ op: 'fill', style: ctx.fillStyle, pts: path.slice() }),
      stroke: () => shapes.push({ op: 'stroke', style: ctx.strokeStyle, pts: path.slice() }),
    },
    { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } }
  );
  return { ctx, shapes };
}

function bareRun(extra = {}) {
  return {
    phase: 'RUN', clock: { t: 5 },
    player: { x: 0, y: 0, hitRadius: 11, visualRadius: 15, hp: 100, maxHp: 100, shield: 0, hitFlashUntil: -1, shape: 'blade_chevron' },
    enemies: [], friendlyProjectiles: [], enemyProjectiles: [], xpOrbs: [], goldPickups: [], itemPickups: [], summons: [], zones: [],
    ...extra,
  };
}

function draw(run, vfx = createVfxState()) {
  const rec = recordingCtx();
  renderWorld(rec.ctx, run, vfx, computeViewportLayout(1600, 900, 1, constants), {}, constants);
  return rec.shapes;
}

test('spawned enemies with text ids are drawn at real coordinates', () => {
  const enemy = spawnEnemyFromDef(enemiesData.normalEnemies[0], null, { x: 100, y: 40, idx: 7 });
  const shapes = draw(bareRun({ enemies: [enemy] }));
  assert.ok(shapes.every((s) => s.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
});

test('cutting-mat ruler ticks stay at the screen edge wherever the camera is', () => {
  const run = bareRun();
  Object.assign(run.player, { x: 12345, y: 678 });
  const shapes = draw(run);
  assert.ok(shapes.some((s) => s.op === 'stroke' && s.pts.some(([x, y]) => x === 100 && y === 900)));
});

test('orbit weapons draw as many blades as the simulation hits with', () => {
  const card = cardsData.cards.find((c) => c.playerSpec?.template === 'orbit'
    && Object.values(c.playerSpec.milestones).some((m) => m.count >= 3));
  const level = 8;
  const run = bareRun({ ownedCards: new Map(), orbitStats: { areaPct: 0.5, amountBonus: 2 } });
  const inkFills = () => draw(run).filter((s) => s.op === 'fill' && s.style === B.ink).length;
  const without = inkFills();
  const entry = { cardId: card.id, card, level };
  run.ownedCards.set(card.id, entry);
  const geo = orbitGeometry(entry, run.orbitStats, run.clock.t);
  assert.ok(geo.angles.length >= 5);
  assert.equal(inkFills() - without, geo.angles.length);
});

test('dash warning is drawn at the landing point with the radius that hurts', () => {
  const boss = { x: 400, y: 0, radius: 100, hitFlashUntil: -1, activeHazards: [], carriedCuts: [], shape: 'crowned_heptagon',
    activeCast: { move: { prototype: 'dash', params: { radius: 30 } }, startedAt: 4.5, fireAt: 5.5, targetX: 0, targetY: 0 } };
  const landing = bossDashLanding(boss, 0, 0, constants);
  const shapes = draw(bareRun({ phase: 'BOSS_ACTIVE', boss }));
  const warning = shapes.find((s) => s.op === 'stroke' && s.style === constants.palette.hostileProjectile && s.pts.length === 8);
  assert.ok(warning, 'dash warning outline');
  for (const [x, y] of warning.pts) assert.ok(Math.abs(Math.hypot(x - landing.x, y - landing.y) - landing.radius) < 0.01);
});

test('a kill emits one effect event and the queue stops growing at its cap', () => {
  const run = { killsTotal: 0, fxEventsQueue: [], rng: { next: () => 0.99 } };
  const e = spawnEnemyFromDef(enemiesData.normalEnemies[0], null, { x: 5, y: 6, idx: 1 });
  const settle = () => settleKilledEnemy({ run, e: { ...e, xp: 0 }, constants, nextEnemies: [], spawnXpOrb: () => {}, spawnGoldDrop: () => {}, maybeSpawnItemDrop: () => {} });
  settle();
  assert.equal(run.fxEventsQueue.length, 1);
  assert.equal(run.fxEventsQueue[0].kind, 'death');
  for (let i = 0; i < 500; i++) settle();
  assert.equal(run.fxEventsQueue.length, FX_EVENT_CAP);
  const vfx = createVfxState();
  consumeFxEvents(vfx, run.fxEventsQueue);
  assert.equal(run.fxEventsQueue.length, 0);
  assert.ok(vfx.scraps.length > 0 && vfx.scraps.length <= 240);
  for (let i = 0; i < 60; i++) stepVfx(vfx, 1 / 30);
  assert.equal(vfx.scraps.length, 0);
});

test('the BOSS shows its four carried cards taped on and highlights the one being cast', () => {
  const carriedCuts = cardsData.cards.slice(0, 4).map((c, i) => ({ cutIndex: i + 1, cardId: c.id, lookSpec: c.lookSpec }));
  const boss = { x: 300, y: 0, radius: 100, hitFlashUntil: -1, activeHazards: [], carriedCuts, activeCast: null, shape: 'crowned_heptagon' };
  const plain = draw(bareRun({ phase: 'BOSS_ACTIVE', boss }));
  assert.equal(plain.filter((s) => s.style === B.tape).length, 4);
  const casting = draw(bareRun({ phase: 'BOSS_ACTIVE', boss: { ...boss, activeCutIndex: 2 } }));
  assert.equal(casting.filter((s) => s.op === 'stroke').length, plain.filter((s) => s.op === 'stroke').length + 1);
});

test('XP and pickups never use the threat colour', () => {
  const run = bareRun({
    xpOrbs: [{ x: 50, y: 0 }], goldPickups: [{ x: 80, y: 0 }],
    itemPickups: [{ kind: 'heal', x: 0, y: 80 }, { kind: 'magnet', x: 0, y: 120 }, { kind: 'nuke', x: 0, y: 160 }],
  });
  assert.equal(draw(run).some((s) => s.style === B.red || s.style === constants.palette.hostileProjectile), false);
});
