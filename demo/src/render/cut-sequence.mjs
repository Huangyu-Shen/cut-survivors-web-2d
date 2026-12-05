// 剪卡演出：剪刀剪开卡牌 → 图案旋转着飞到本层 BOSS 的纸偶上 → 墨色横幅点名。
// 只负责画面和跳过；剪卡结果在确认时已经结算完毕。
// 时间轴基于 design/art/mockups/art-direction.html 的剪卡段，压到约 3 秒。
import { B, SH, xf, box, reg } from './paper.mjs';
import { cardLook } from './looks.mjs';

// 完整版时间轴（秒，总长见 constants.cutAnimDurationSec = 3.0）
const T = {
  enter: [0, 0.22], approach: [0.15, 0.45], cut: [0.45, 0.95], split: [0.95, 1.2],
  drop: [1.25, 1.85], boss: [1.0, 1.35], fly: [1.3, 2.15],
};
const LAND = T.fly[1];
const CARD = { x: 330, y: 190, w: 390, h: 560, left: 282, right: 130 };
const SLOT_X = [120, 605, 1090];
const BOSS = { x: 1140, y: 410, radius: 170 };
const MAT = '#2B241E';
const SERIF = '"Noto Serif SC","SimSun",serif';
const NUM = 'Bahnschrift,"Noto Sans SC",sans-serif';

const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t, [a, b]) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const eOut = (k) => 1 - Math.pow(1 - k, 3);
const eIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const eBack = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/**
 * Start the cut presentation for a cut that has already been applied.
 * @param {object} vfx effect state
 * @param {object} info {card, entry, cardIndex, levelLabel, typeZh, boss, carriedCuts, reducedMotion, constants}
 */
export function startCutSequence(vfx, { card, entry, cardIndex = 1, levelLabel = '', typeZh = '', boss, carriedCuts, reducedMotion = false, constants = {} }) {
  vfx.cutAnim = {
    card,
    entry,
    cardIndex,
    levelLabel,
    typeZh,
    boss,
    carriedCuts: carriedCuts.slice(),
    reducedMotion,
    elapsedSec: 0,
    durationSec: reducedMotion ? constants.cutAnimReducedSec ?? 0.6 : constants.cutAnimDurationSec ?? 3.0,
  };
}

/**
 * While the presentation runs, every key press belongs to it: a fresh press skips,
 * an auto-repeat of a held key does nothing.
 * @returns {boolean} true when the key must not reach the game or the next screen
 */
export function consumeCutSequenceKey(vfx, ev) {
  if (!vfx.cutAnim) return false;
  if (!ev.repeat) vfx.cutAnim = null;
  return true;
}

/** Banner lines shown when the card lands on the BOSS. */
export function cutBannerText(entry) {
  const gold = entry.goldRepaid ? `金币 +${entry.goldAdded}（先还债 ${entry.goldRepaid}）` : `金币 +${entry.goldAdded}`;
  return [`BOSS 学会了「${entry.nameZh}」`, `你得到：${entry.elixirText} · ${gold}`];
}

function path(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function fill(ctx, pts, color) {
  path(ctx, pts);
  ctx.fillStyle = color;
  ctx.fill();
}

function text(ctx, str, x, y, size, color, { font = SERIF, weight = 700, align = 'left' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

// 中文逐字换行
function wrap(ctx, str, x, y, maxWidth, size, color, options = {}, maxLines = 3) {
  ctx.font = `${options.weight ?? 700} ${size}px ${options.font ?? SERIF}`;
  const lines = [''];
  for (const ch of String(str ?? '')) {
    const next = lines[lines.length - 1] + ch;
    const width = ctx.measureText?.(next)?.width ?? next.length * size;
    if (width > maxWidth && lines[lines.length - 1]) lines.push(ch);
    else lines[lines.length - 1] = next;
  }
  lines.slice(0, maxLines).forEach((line, i) => text(ctx, line, x, y + i * size * 1.45, size, color, options));
}

function drawIcon(ctx, look, x, y, angle, size) {
  for (const poly of look.polys) fill(ctx, xf(xf(poly.pts, 0, 0, 0, size), x, y, angle), poly.color);
}

function drawCardFace(ctx, kit, anim, x, y, withIcon) {
  const { card } = anim;
  const { w, h } = CARD;
  const look = cardLook(card);
  kit.paper(ctx, box(x, y, w, h), B.card, 14, 2);
  text(ctx, String(anim.cardIndex + 1), x + 34, y + 76, 50, B.ink, { font: NUM });
  text(ctx, anim.typeZh, x + w - 34, y + 50, 16, B.mid, { align: 'right' });
  text(ctx, anim.levelLabel, x + w - 34, y + 78, 19, B.ink, { align: 'right' });
  kit.paper(ctx, xf(box(-78, -78, 156, 156), x + w / 2, y + 180, -0.04), look.color, 4, 2);
  if (withIcon) drawIcon(ctx, look, x + w / 2, y + 180, -0.08, 62);
  text(ctx, card.nameZh, x + w / 2, y + 322, 44, B.ink, { weight: 900, align: 'center' });
  wrap(ctx, card.coreZh, x + w / 2, y + 360, w - 70, 18, B.ink, { weight: 400, align: 'center' }, 2);
  kit.paper(ctx, box(x + 28, y + 418, w - 56, 122), B.ink, 3, 2.4);
  text(ctx, '若剪掉 · BOSS 会', x + 48, y + 450, 17, '#FF8A6E', { weight: 900 });
  wrap(ctx, card.bossDescZh, x + 48, y + 478, w - 96, 16, B.card);
}

function drawScissors(ctx, kit, x, y, angle, size, open) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  for (const k of [-1, 1]) {
    ctx.save();
    ctx.rotate(k * open);
    kit.paper(ctx, [[0, -5 * k], [150, 2 * k], [154, 6 * k], [0, 11 * k]], '#C4C1B8', 7, 0.1);
    ctx.strokeStyle = B.ink;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(0, 4 * k);
    ctx.lineTo(-36, -24 * k);
    ctx.stroke();
    ctx.lineWidth = 12;
    path(ctx, xf(reg(8, 27), -57, -39 * k, 0.3));
    ctx.stroke();
    ctx.restore();
  }
  fill(ctx, reg(6, 7), B.ink);
  ctx.restore();
}

// 卡牌沿斜线分成上下两半：上半弹开，下半脱落
function drawCard(ctx, kit, anim, t) {
  const { w, h, left, right, y } = CARD;
  const enter = eOut(span(t, T.enter));
  const x = lerp(SLOT_X[anim.cardIndex] ?? SLOT_X[1], CARD.x, enter);
  const split = eOut(span(t, T.split));
  const drop = eIO(span(t, T.drop));
  const flying = t >= T.fly[0];
  if (split === 0) {
    drawCardFace(ctx, kit, anim, x, y, !flying);
    const progress = eIO(span(t, T.cut));
    if (progress > 0) {
      ctx.strokeStyle = MAT;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x + w, y + right);
      ctx.lineTo(x + w - w * progress, y + right + (left - right) * progress);
      ctx.stroke();
    }
    return;
  }
  const halves = [
    { clip: [[x - 40, y - 40], [x + w + 40, y - 40], [x + w + 40, y + right - 15], [x - 40, y + left + 15]], dx: -26 * split - 60 * drop, dy: -34 * split + 40 * drop, turn: -0.07 * split },
    { clip: [[x - 40, y + left + 15], [x + w + 40, y + right - 15], [x + w + 40, y + h + 40], [x - 40, y + h + 40]], dx: 22 * split + 40 * drop, dy: 30 * split + 700 * drop, turn: 0.1 * split + 0.5 * drop },
  ];
  const fade = 1 - span(t, T.drop);
  for (const half of halves) {
    if (fade <= 0) break;
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.translate(x + w / 2 + half.dx, y + h / 2 + half.dy);
    ctx.rotate(half.turn);
    ctx.translate(-(x + w / 2), -(y + h / 2));
    path(ctx, half.clip);
    ctx.clip();
    drawCardFace(ctx, kit, anim, x, y, !flying);
    ctx.restore();
  }
  // 剪下来的碎纸
  const age = t - T.split[0];
  if (age < 0.8) {
    for (let i = 0; i < 14; i++) {
      const along = i / 13;
      const px = x + w - w * along + Math.cos(i * 2.3) * 140 * age;
      const py = y + right + (left - right) * along + Math.sin(i * 1.7) * 90 * age + 520 * age * age;
      const r = 5 + (i % 4) * 2;
      fill(ctx, xf([[r, 0], [-r * 0.5, -r * 0.6], [-r * 0.4, r * 0.5]], px, py, age * (i - 7)), [B.card, B.orange, B.card, B.blue][i % 4]);
    }
  }
}

function drawBanner(ctx, kit, anim, k) {
  const [title, reward] = cutBannerText(anim.entry);
  const y = 690 + (1 - eOut(k)) * 30;
  ctx.save();
  ctx.globalAlpha = clamp(k * 1.5);
  kit.paper(ctx, box(BOSS.x - 300, y, 600, 66), B.ink, 7, 2);
  text(ctx, title, BOSS.x, y + 44, 30, B.card, { weight: 900, align: 'center' });
  kit.paper(ctx, box(BOSS.x - 300, y + 80, 600, 46), B.card, 6, 1.6);
  text(ctx, reward, BOSS.x, y + 111, 19, B.ink, { align: 'center' });
  ctx.restore();
}

/**
 * Draw the running presentation over the whole logical screen.
 * kit supplies the paper kernel and the BOSS puppet: {paper, tape, drawBoss, cardSlotPose}.
 */
export function drawCutSequence(ctx, kit, anim, width, height) {
  // 减弱动效：直接给出落定后的静止画面
  const t = anim.reducedMotion ? LAND + 0.6 : anim.elapsedSec * (3.0 / Math.max(0.1, anim.durationSec));
  const landed = t >= LAND;
  const since = t - LAND;

  ctx.save();
  ctx.globalAlpha = anim.reducedMotion ? 1 : clamp(t / 0.15);
  ctx.fillStyle = MAT;
  ctx.fillRect(0, 0, width, height);
  ctx.translate((width - 1600) / 2, 0);
  if (landed && !anim.reducedMotion && since < 0.35) {
    const power = 12 * (1 - since / 0.35);
    ctx.translate(Math.sin(t * 71) * power * 0.6, Math.cos(t * 87) * power * 0.6);
  }

  // 本层 BOSS 纸偶：落定前不带新卡
  const carried = landed ? anim.carriedCuts : anim.carriedCuts.slice(0, -1);
  const appear = anim.reducedMotion ? 1 : span(t, T.boss);
  const boss = { ...anim.boss, x: BOSS.x, y: BOSS.y, radius: BOSS.radius, hitFlashUntil: -1, carriedCuts: carried, activeCutIndex: null };
  const slotIndex = anim.carriedCuts.length - 1;
  if (appear > 0) {
    const slap = landed && !anim.reducedMotion ? 1 + 1.1 * (1 - eOut(clamp(since / 0.35))) : 1;
    ctx.save();
    ctx.translate(BOSS.x, BOSS.y);
    const scale = Math.max(0.05, eBack(appear));
    ctx.scale(scale, scale);
    ctx.translate(-BOSS.x, -BOSS.y);
    kit.drawBoss(ctx, boss, t, landed ? { index: slotIndex, scale: slap } : null);
    ctx.restore();
  }

  if (!anim.reducedMotion) {
    drawCard(ctx, kit, anim, t);

    const approach = eOut(span(t, T.approach));
    if (approach > 0 && t < T.drop[1]) {
      const progress = eIO(span(t, T.cut));
      const out = eIO(span(t, T.split));
      const angle = Math.atan2(CARD.left - CARD.right, -(CARD.w + 60));
      const bx = lerp(CARD.x + CARD.w + 30, CARD.x - 30, progress);
      const by = lerp(CARD.y + CARD.right, CARD.y + CARD.left, progress) - 20;
      const snap = progress > 0 && progress < 1 ? 0.05 + Math.abs(Math.sin(progress * Math.PI * 4.5)) * 0.33 : progress >= 1 ? 0.05 : 0.38;
      ctx.save();
      ctx.globalAlpha *= clamp(1 - out * 1.6);
      drawScissors(ctx, kit, bx - Math.cos(angle) * 52 + (1 - approach) * 780 - out * 240, by - Math.sin(angle) * 52 - (1 - approach) * 120 + out * 90, angle, 1.25, snap);
      ctx.restore();
    }

    // 图案旋转着飞向 BOSS，带残影
    if (t >= T.fly[0] && !landed) {
      const k = span(t, T.fly);
      const look = cardLook(anim.entry);
      const from = [CARD.x + CARD.w / 2, CARD.y + 180];
      const target = kit.cardSlotPose(boss, slotIndex, t);
      const at = (v) => [lerp(from[0], target.x, v), lerp(from[1], target.y, v) - Math.sin(v * Math.PI) * 210];
      for (let i = 6; i >= 1; i--) {
        const v = eIO(clamp(k - i * 0.03));
        const [gx, gy] = at(v);
        ctx.save();
        ctx.globalAlpha *= 0.34 - i * 0.045;
        fill(ctx, xf(SH.shardStar(40), gx, gy, v * Math.PI * 4), look.color);
        ctx.restore();
      }
      const e = eIO(k);
      const lift = Math.sin(k * Math.PI);
      const [px, py] = at(e);
      const s = lerp(2.6, target.scale, e) * (1 + lift * 0.35);
      const angle = lerp(0, target.angle, e) + e * Math.PI * 2;
      kit.paper(ctx, xf(box(-23, -29, 46, 58), px, py, angle, s), B.card, 8 + lift * 22, 1.4);
      drawIcon(ctx, look, px, py - 5 * s, angle, 15 * s);
    }
  }

  if (landed) drawBanner(ctx, kit, anim, anim.reducedMotion ? 1 : clamp(since / 0.25));
  text(ctx, '按任意键或点击跳过', 800, 870, 18, '#E9DFC9', { align: 'center' });
  ctx.restore();
}
