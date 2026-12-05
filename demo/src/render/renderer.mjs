// B · 裁纸台世界渲染器：游戏状态 → paper.mjs 纸片内核调用
// 视觉基准：design/art/mockups/art-direction.html themeB.battle()
import { B, SH, xf, box, reg, star, makePaperContext } from './paper.mjs';
import { entityLook, cardLook } from './looks.mjs';
import { orbitGeometry } from '../sim/weapons.mjs';
import { bossDashLanding, bossVolleyAngles } from '../sim/boss.mjs';
import { drawCutSequence } from './cut-sequence.mjs';

const { paper, fold, tape, paintBackground, paintMatRuler } = makePaperContext();

// ===== 对外契约（测试与 main.mjs 依赖，勿改名） =====
export const HOSTILE_PROJECTILE_SHAPE = 'hostile_bolt';
export const ITEM_RENDER_SPECS = {
  heal: { shape: 'aura_pentagon' },
  magnet: { shape: 'split_trapezoid' },
  nuke: { shape: 'volatile_star' },
};

// BOSS 身上贴卡的四个位置（角度、倾斜），以样张的 96 半径为基准
const CARD_SLOTS = [[1.35, 0.18], [2.85, -0.12], [4.4, 0.24], [-0.3, -0.2]];
const SLOT_BASE_RADIUS = 96;
const SPAWN_POP_SEC = 0.35;
const TURN_RATE = 7;

const lookCache = new Map();
function cachedLayers(kind, entity, radius) {
  const key = `${kind}|${entity.shape}|${entity.colorRole}|${entity.look?.color}|${radius}`;
  let layers = lookCache.get(key);
  if (!layers) {
    layers = entityLook(kind, entity).layers.map((l) => ({ ...l, shape: l.pts(radius) }));
    if (lookCache.size < 256) lookCache.set(key, layers);
  }
  return layers;
}

const easeOutBack = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

// 从第一次出现起弹出到原大小
function spawnScale(vfx, entity, t, settings) {
  if (!vfx?.firstSeen || settings.reducedMotion) return 1;
  let seen = vfx.firstSeen.get(entity);
  if (seen === undefined) {
    seen = t;
    vfx.firstSeen.set(entity, seen);
  }
  return Math.max(0.05, easeOutBack(Math.max(0, Math.min(1, (t - seen) / SPAWN_POP_SEC))));
}

// 每只敌人固定的摆动相位
function phaseOf(id) {
  const text = String(id ?? '');
  let n = 0;
  for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) % 628;
  return n / 100;
}

// 主角朝移动方向平滑转身，停下时保持原方向
function playerHeading(vfx, player, t) {
  const prev = vfx?.heading;
  if (!prev) {
    if (vfx) vfx.heading = { x: player.x, y: player.y, t, angle: -0.35 };
    return -0.35;
  }
  const dt = t - prev.t;
  if (dt > 0) {
    const dx = player.x - prev.x;
    const dy = player.y - prev.y;
    if (Math.hypot(dx, dy) > 0.01) {
      const diff = Math.atan2(dy, dx) - prev.angle;
      prev.angle += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * TURN_RATE);
    }
    Object.assign(prev, { x: player.x, y: player.y, t });
  }
  return prev.angle;
}

// 预警：整圈浅红，内圈随施放进度填满
function drawWarningArea(ctx, x, y, radius, progress, color) {
  const outline = xf(reg(8, radius, Math.PI / 8), x, y);
  fillPts(ctx, outline, 'rgba(216,56,31,.07)');
  fillPts(ctx, xf(reg(8, radius * progress, Math.PI / 8), x, y), 'rgba(216,56,31,.15)');
  strokePts(ctx, outline, color, 2.5, [14, 9]);
}

function drawAimLine(ctx, x1, y1, x2, y2, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawBossWarning(ctx, boss, t, constants) {
  const cast = boss.activeCast;
  const proto = cast.move?.prototype || 'projectile';
  const params = cast.move?.params || {};
  const color = constants.palette?.hostileProjectile || B.red;
  const span = (cast.fireAt ?? 0) - (cast.startedAt ?? 0);
  const progress = span > 0 ? Math.max(0, Math.min(1, (t - cast.startedAt) / span)) : 1;
  const aim = Math.atan2(cast.targetY - boss.y, cast.targetX - boss.x);

  if (proto === 'dash') {
    const landing = bossDashLanding(boss, cast.targetX, cast.targetY, constants);
    drawAimLine(ctx, boss.x, boss.y, landing.x, landing.y, color);
    drawWarningArea(ctx, landing.x, landing.y, landing.radius, progress, color);
  } else if (proto === 'projectile' || proto === 'trigger') {
    const reach = params.range || 600;
    for (const ang of bossVolleyAngles(cast.move, aim, constants)) {
      drawAimLine(ctx, boss.x, boss.y, boss.x + Math.cos(ang) * reach, boss.y + Math.sin(ang) * reach, color);
    }
  } else if (proto === 'debuff') {
    // 只作用于自己：绕身体的虚线圈
    strokePts(ctx, xf(reg(16, (boss.radius || 38) * 1.35, t), boss.x, boss.y), color, 2.5, [14, 9]);
  } else {
    drawWarningArea(ctx, cast.targetX, cast.targetY, params.radius || 70, progress, color);
  }
}

// BOSS 身上第 index 张卡的位置、倾斜和大小
function cardSlotPose(boss, index, t) {
  const scale = (boss.radius || 38) / SLOT_BASE_RADIUS;
  const [slot, tilt] = CARD_SLOTS[index % CARD_SLOTS.length];
  const around = slot + Math.sin(t * 0.6) * 0.08;
  return {
    x: boss.x + Math.cos(around) * 58 * scale,
    y: boss.y + Math.sin(around) * 58 * scale,
    angle: tilt + Math.sin(t * 4 + index) * 0.035,
    scale,
  };
}

function drawBoss(ctx, boss, t, slap = null) {
  const radius = boss.radius || 38;
  const breathe = 1 + Math.sin(t * 1.8) * 0.025 + Math.sin(t * 5.1) * 0.012;
  const flash = t < boss.hitFlashUntil;
  const layers = cachedLayers('boss', boss, radius);
  layers.forEach((l, i) => {
    paper(ctx, xf(l.shape, boss.x, boss.y, t * (i === 0 ? 0.2 : l.spin), breathe), flash && i < 2 ? B.card : l.color, l.lift, 1.7);
  });

  // 剪掉的卡：胶带固定在身上，正在施放的那张放大并圈出
  (boss.carriedCuts || []).slice(-CARD_SLOTS.length).forEach((cut, i) => {
    const { x, y, angle, scale } = cardSlotPose(boss, i, t);
    const active = boss.activeCutIndex === cut.cutIndex;
    const s = scale * (active ? 1.2 : 1) * (slap?.index === i ? slap.scale : 1);
    const look = cardLook(cut);
    paper(ctx, xf(box(-23, -29, 46, 58), x, y, angle, s), B.card, 6, 1.4);
    fillPts(ctx, xf(box(-18, -23, 36, 36), x, y, angle, s), look.color);
    for (const poly of look.polys) {
      fillPts(ctx, xf(xf(poly.pts, 0, -5, 0, 15), x, y, angle, s), poly.color);
    }
    tape(ctx, x + Math.sin(angle) * 28 * s, y - 29 * s, 34 * scale, angle + (i % 2 === 0 ? 0.16 : -0.16));
    if (active) strokePts(ctx, xf(reg(12, 44 * s), x, y, t * 1.5), B.ink, 2.5, [8, 6]);
  });
}

function drawEnemy(ctx, e, player, vfx, t, settings) {
  const r = e.radius || 14;
  const layers = cachedLayers('enemy', e, r);
  const dashing = e.dashState === 'dash' && e.dashDir;
  const facing = dashing ? Math.atan2(e.dashDir.y, e.dashDir.x) : Math.atan2(player.y - e.y, player.x - e.x);
  const angle = facing + Math.sin(t * 9 + phaseOf(e.id)) * 0.09;
  const scale = spawnScale(vfx, e, t, settings);
  const flash = t < e.hitFlashUntil;
  fold(ctx, layers[0].shape, e.x, e.y, angle, flash ? B.card : layers[0].color, layers[0].lift, scale);
  for (let i = 1; i < layers.length; i++) {
    const l = layers[i];
    paper(ctx, xf(l.shape, e.x, e.y, angle + t * l.spin, scale), l.color, l.lift, 0.4);
  }
  if (e.isElite && e.eliteCuts?.length) {
    for (let i = 0; i < e.eliteCuts.length; i++) {
      const a = t * 1.4 + (Math.PI * 2 * i) / e.eliteCuts.length;
      paper(ctx, xf(SH.diamond(6), e.x + Math.cos(a) * (r + 12), e.y + Math.sin(a) * (r + 12), a), B.blue, 2, 0.3);
    }
  }
}

function inViewport(x, y, camX, camY, viewW, viewH, margin = 80) {
  return x >= camX - margin && x <= camX + viewW + margin && y >= camY - margin && y <= camY + viewH + margin;
}

function fillPts(ctx, pts, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

function strokePts(ctx, pts, color, width = 2, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Compute 16:9-baseline logical viewport (expanding horizontally up to 21:9) and HiDPI backing size.
 */
export function computeViewportLayout(cssWidth, cssHeight, devicePixelRatio = 1, constants = {}) {
  const baseW = constants.cameraWidth || 1600;
  const baseH = constants.cameraHeight || 900;
  const maxRatio = constants.maxAspectRatio || 21 / 9;
  const w = Math.max(320, cssWidth || baseW);
  const h = Math.max(180, cssHeight || baseH);
  const dpr = Math.max(1, Math.min(3, devicePixelRatio || 1));

  const actualRatio = w / h;
  const clampedRatio = Math.min(maxRatio, Math.max(baseW / baseH, actualRatio));
  const logicalHeight = baseH;
  const logicalWidth = Math.round(baseH * clampedRatio);

  const scale = Math.min(w / logicalWidth, h / logicalHeight);
  const drawWidth = logicalWidth * scale;
  const drawHeight = logicalHeight * scale;
  const offsetX = (w - drawWidth) * 0.5;
  const offsetY = (h - drawHeight) * 0.5;

  return {
    logicalWidth, logicalHeight,
    cssWidth: w, cssHeight: h,
    drawWidth, drawHeight,
    backingWidth: Math.round(w * dpr), backingHeight: Math.round(h * dpr),
    dpr, scale, offsetX, offsetY,
  };
}

/**
 * Render the complete B · 裁纸台 paper world onto a 2D canvas context.
 * 签名保持不变：renderWorld(ctx, run, vfx, viewport, settings, constants)
 */
export function renderWorld(ctx, run, vfx, viewport, settings = {}, constants = {}) {
  const t = run.clock?.t || 0;
  const w = viewport.cssWidth;
  const h = viewport.cssHeight;

  ctx.save();
  ctx.scale(viewport.dpr, viewport.dpr);

  let shakeX = 0, shakeY = 0;
  if (vfx?.shakeTimeLeft > 0 && settings.shake !== false && !settings.reducedMotion) {
    shakeX = Math.sin(t * 70) * vfx.shakeIntensity;
    shakeY = Math.cos(t * 85) * vfx.shakeIntensity;
  }

  ctx.translate(viewport.offsetX, viewport.offsetY);
  ctx.scale(viewport.scale, viewport.scale);
  ctx.beginPath();
  ctx.rect(0, 0, viewport.logicalWidth, viewport.logicalHeight);
  ctx.clip();

  const camX = run.player.x - viewport.logicalWidth * 0.5 + shakeX;
  const camY = run.player.y - viewport.logicalHeight * 0.5 + shakeY;
  const viewW = viewport.logicalWidth;
  const viewH = viewport.logicalHeight;

  ctx.save();
  ctx.translate(-camX, -camY);

  // ===== 纸底：grain 整铺 + mat 裁纸垫刻度 + 纸屑 + 320 虚线（pattern 随镜头滚动） =====
  paintBackground(ctx, camX, camY, viewW, viewH);

  // ===== zone 标记（蓝色虚线纸片区域） =====
  for (const z of run.zones || []) {
    const pts = xf(reg(8, z.radius, Math.PI / 8), z.x, z.y);
    fillPts(ctx, pts, 'rgba(36,71,166,.07)');
    strokePts(ctx, pts, B.blue, 2, [14, 9]);
    paper(ctx, xf(SH.diamond(6), z.x, z.y, 0), B.blue, 2, 0.4);
  }

  // ===== BOSS 持续区域（按实际命中半径画） =====
  for (const hz of run.boss?.activeHazards || []) {
    const outline = xf(reg(8, hz.radius, Math.PI / 8), hz.x, hz.y);
    fillPts(ctx, outline, `rgba(216,56,31,${0.14 + 0.05 * Math.sin(t * 8)})`);
    strokePts(ctx, outline, B.red, 2 + 0.6 * Math.sin(t * 12), [12, 9]);
  }

  // ===== 爆炸星 =====
  for (const q of vfx?.blasts || []) {
    const k = q.age / q.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k);
    paper(ctx, xf(star(10, q.radius * (1 + k * 0.15), q.radius * 0.72), q.x, q.y, 0.2), B.red, 12, 3);
    ctx.restore();
  }

  // ===== orbit 武器：墨色环 + 公转 dart + 三层拖影（数量和轨道与判定共用） =====
  for (const entry of run.ownedCards?.values() || []) {
    if (entry.card?.playerSpec?.template !== 'orbit') continue;
    const orbit = orbitGeometry(entry, run.orbitStats, t);
    const { x: px, y: py } = run.player;
    strokePts(ctx, xf(reg(24, orbit.radius), px, py), 'rgba(32,27,23,.25)', 1.2, []);
    for (const ang of orbit.angles) {
      for (let k = 3; k >= 1; k--) {
        const v = ang - k * 0.15;
        fillPts(ctx, xf(SH.dart(8), px + Math.cos(v) * orbit.radius, py + Math.sin(v) * orbit.radius, v + Math.PI / 2), `rgba(32,27,23,${0.2 - k * 0.05})`);
      }
      paper(ctx, xf(SH.dart(11), px + Math.cos(ang) * orbit.radius, py + Math.sin(ang) * orbit.radius, ang + Math.PI / 2), B.ink, 9, 0.4);
    }
  }

  // ===== XP 靛蓝瘦菱形纸片 =====
  for (const orb of run.xpOrbs || []) {
    if (!inViewport(orb.x, orb.y, camX, camY, viewW, viewH, 32)) continue;
    const ang = Math.sin(t * 3 + orb.x) * 0.15;
    paper(ctx, xf(SH.xp(orb.merged ? 10 : 8), orb.x, orb.y, ang), B.blue, 3, 0.5);
  }

  // ===== 暗金方片金币 + 纸色内芯 =====
  for (const g of run.goldPickups || []) {
    if (!inViewport(g.x, g.y, camX, camY, viewW, viewH, 32)) continue;
    const a = g.a ?? t * 0.8;
    paper(ctx, xf(box(-8, -8, 16, 16), g.x, g.y, a), B.gold, 3, 0.5);
    fillPts(ctx, xf(box(-2.5, -2.5, 5, 5), g.x, g.y, a), B.paper);
  }

  // ===== 道具：heal→靛蓝五边 / magnet→墨菱 / nuke→暗金星形 =====
  for (const item of run.itemPickups || []) {
    if (!inViewport(item.x, item.y, camX, camY, viewW, viewH, 48)) continue;
    if (item.kind === 'heal') paper(ctx, xf(reg(5, 13), item.x, item.y, t * 0.8), B.blue, 6, 1.0);
    else if (item.kind === 'magnet') paper(ctx, xf(SH.diamond(13), item.x, item.y, t * 0.8), B.ink, 6, 1.0);
    else paper(ctx, xf(star(5, 15, 7), item.x, item.y, t * 0.8), B.gold, 6, 1.0);
  }

  // ===== Portal：靛蓝八角星纸片 =====
  if (run.portal && run.phase === 'RUN') {
    paper(ctx, xf(star(8, 30, 17), run.portal.x, run.portal.y, t * 0.6), B.blue, 8, 2.5);
  }

  // ===== Merchant：暗金六边纸片 + 胶带 =====
  if (run.merchant && run.phase === 'RUN') {
    paper(ctx, xf(SH.hex(22), run.merchant.x, run.merchant.y, 0), B.gold, 10, 2.0);
    tape(ctx, run.merchant.x, run.merchant.y - 24, 30, -0.08);
  }

  // ===== Summons：墨色 dart 纸片 =====
  for (const s of run.summons || []) {
    paper(ctx, xf(SH.dart(10), s.x, s.y, s.orbitAngle || 0), B.ink, 5, 0.5);
  }

  // ===== 敌人：面向主角的折痕纸片 =====
  for (const e of run.enemies || []) {
    spawnScale(vfx, e, t, settings); // 画面外出生的也从现在开始计时
    if (inViewport(e.x, e.y, camX, camY, viewW, viewH, 60)) drawEnemy(ctx, e, run.player, vfx, t, settings);
  }

  // ===== 击杀纸屑 =====
  for (const f of vfx?.scraps || []) {
    if (!inViewport(f.x, f.y, camX, camY, viewW, viewH, 16)) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, 1.4 * (1 - f.age / f.life)));
    paper(ctx, xf([[f.size, 0], [-f.size * 0.6, -f.size * 0.6], [-f.size * 0.4, f.size * 0.5]], f.x, f.y, f.angle), f.color, 5, 0.6);
    ctx.restore();
  }

  // ===== BOSS：预警 → 多层纸偶 + 贴卡 =====
  if (run.boss) {
    if (run.boss.activeCast) drawBossWarning(ctx, run.boss, t, constants);
    drawBoss(ctx, run.boss, t);
  }

  // ===== 敌方投射物：红色短粗楔纸片 =====
  for (const ep of run.enemyProjectiles || []) {
    if (!inViewport(ep.x, ep.y, camX, camY, viewW, viewH, 48)) continue;
    paper(ctx, xf(SH.bolt(ep.radius || 8), ep.x, ep.y, Math.atan2(ep.vy, ep.vx)), B.red, 8, 0.5);
  }

  // ===== 友方投射物：墨色细针 + 半透明拖尾 =====
  for (const p of run.friendlyProjectiles || []) {
    if (!inViewport(p.x, p.y, camX, camY, viewW, viewH, 48)) continue;
    const ang = Math.atan2(p.vy, p.vx);
    ctx.save();
    ctx.strokeStyle = 'rgba(32,27,23,.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(ang) * 18, p.y - Math.sin(ang) * 18);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    paper(ctx, xf(SH.shot(12), p.x, p.y, ang), B.ink, 6, 0.3);
  }

  // ===== 命中火花：墨色十字短线 =====
  for (const sp of vfx?.hitSparks || []) {
    const ratio = 1 - sp.elapsed / sp.duration;
    ctx.save();
    ctx.strokeStyle = sp.color || B.ink;
    ctx.globalAlpha = Math.max(0, ratio);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * i) / 2 + 0.35;
      ctx.beginPath();
      ctx.moveTo(sp.x + Math.cos(a) * 4, sp.y + Math.sin(a) * 4);
      ctx.lineTo(sp.x + Math.cos(a) * (14 * (1.2 - ratio * 0.5)), sp.y + Math.sin(a) * (14 * (1.2 - ratio * 0.5)));
      ctx.stroke();
    }
    ctx.restore();
  }

  // ===== 玩家：纸白衬边纸偶 =====
  const pl = run.player;
  const hurt = t < pl.hitFlashUntil;
  const heading = playerHeading(vfx, pl, t);
  cachedLayers('character', pl, pl.visualRadius || 15).forEach((l, i) => {
    paper(ctx, xf(l.shape, pl.x, pl.y, heading + t * l.spin), hurt && i === 0 ? B.red : l.color, l.lift, 0.5);
  });

  // ===== 玩家 HP 条：纸白底 + 墨色填充 =====
  const hpRatio = Math.max(0, Math.min(1, pl.hp / Math.max(1, pl.maxHp)));
  paper(ctx, box(pl.x - 30, pl.y + 42, 60, 7), B.card, 3, 0.4);
  ctx.save();
  ctx.fillStyle = B.ink;
  ctx.fillRect(pl.x - 28, pl.y + 44, 56 * hpRatio, 3.5);
  ctx.restore();

  ctx.restore(); // 退出世界坐标变换
  paintMatRuler(ctx, viewW, viewH);

  // ===== 剪卡演出（屏幕空间，盖住战场） =====
  if (vfx?.cutAnim) drawCutSequence(ctx, { paper, tape, drawBoss, cardSlotPose }, vfx.cutAnim, viewW, viewH);

  ctx.restore();
}
