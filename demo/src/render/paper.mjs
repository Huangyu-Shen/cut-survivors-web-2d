// B · 裁纸台纸片渲染内核
// 1:1 移植自 design/art/mockups/art-direction.html L40-91 / L303-349（themeB）
// Node 环境（无 document）下 grain/背景 pattern 优雅降级，纯几何绘制照常工作。

export const B = {
  paper: '#EDE6D6', ink: '#201B17', mid: '#7D7264',
  red: '#D8381F', wine: '#8F2230', orange: '#EF7D16',
  blue: '#2447A6', gold: '#E3A81B', card: '#FBF7EC',
  tape: 'rgba(214,190,130,.75)',
};

// 本次重构废弃的旧霓虹色板（守护测试黑名单：src 下任何文件不得再出现）
export const LEGACY_HEXES = [
  '#090D16', '#0F1624', '#162033', '#7CE8FF', '#4CD9FF', '#9AF0FF',
  '#FF6A3D', '#FF4D6D', '#B8412C', '#FF9A4A', '#FFD66B', '#9BF5C8',
  '#A9B8FF', '#F4FAFF', '#120B0E', '#131C2E', '#101727', '#1B2840',
  '#17382C', '#3D1724', '#230F12',
];

const TAU = Math.PI * 2;

// 固定哈希：同一个下标永远得到同一个值，纸边和纸屑才不会每帧抖动（原版 L44）
const hs = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// 确定性 LCG（原版 L41），背景纹理/纸屑用，避免每帧闪烁
function makeLcg(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export const reg = (n, r, a0 = -Math.PI / 2) =>
  Array.from({ length: n }, (_, i) => [Math.cos(a0 + TAU * i / n) * r, Math.sin(a0 + TAU * i / n) * r]);

export const star = (n, R, r, a0 = -Math.PI / 2) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const q = i % 2 ? r : R;
    const a = a0 + Math.PI * i / n;
    return [Math.cos(a) * q, Math.sin(a) * q];
  });

// 形状工厂（原版 L55-66；shot/bolt/xp 为原版 L364/383/384 内联多边形的参数化版本）
export const SH = {
  tri: (r) => [[r * 1.35, 0], [-r * .75, -r * .95], [-r * .75, r * .95]],
  dart: (r) => [[r * 1.6, 0], [-r * .9, -r * .95], [-r * .25, 0], [-r * .9, r * .95]],
  diamond: (r) => [[r * 1.55, 0], [0, -r * .75], [-r * 1.55, 0], [0, r * .75]],
  hex: (r) => reg(6, r * 1.1, 0),
  player: (r) => [
    [r * 1.35, -r * .35], [r * .45, 0], [r * 1.35, r * .35], [r * .35, r * 1.2],
    [-r, r * .85], [-r * 1.15, 0], [-r, -r * .85], [r * .35, -r * 1.2],
  ],
  boss: (r) => star(7, r * 1.12, r * .76),
  shardStar: (r) => star(4, r * 1.35, r * .5, 0),
  shardPlus: (r) => {
    const a = r * .38;
    return [[-a, -r], [a, -r], [a, -a], [r, -a], [r, a], [a, a], [a, r], [-a, r], [-a, a], [-r, a], [-r, -a], [-a, -a]];
  },
  shardArrow: (r) => [[r * 1.2, 0], [0, -r], [0, -r * .4], [-r, -r * .4], [-r, r * .4], [0, r * .4], [0, r]],
  shardPent: (r) => reg(5, r * 1.1),
  // 友方墨针（原版 [[27,0],[-22,-4],[-18,1],[-22,4]]，以 r=12 为基准缩放）
  shot: (r) => [[27, 0], [-22, -4], [-18, 1], [-22, 4]].map(([x, y]) => [x * r / 12, y * r / 12]),
  // 敌方红楔（原版 [[18,0],[-6,-10],[-13,-3],[-7,0],[-13,3],[-6,10]]，以 r=8 为基准）
  bolt: (r) => [[18, 0], [-6, -10], [-13, -3], [-7, 0], [-13, 3], [-6, 10]].map(([x, y]) => [x * r / 8, y * r / 8]),
  // XP 瘦菱形（原版 [[-4,-10],[4,-8],[3,10],[-4,8]]，以 r=8 为基准）
  xp: (r) => [[-4, -10], [4, -8], [3, 10], [-4, 8]].map(([x, y]) => [x * r / 8, y * r / 8]),
};

// 世界变换（原版 L67）
export const xf = (pts, x, y, a = 0, s = 1) => {
  const c = Math.cos(a) * s;
  const n = Math.sin(a) * s;
  return pts.map(([px, py]) => [x + px * c - py * n, y + px * n + py * c]);
};

// 轴对齐矩形点列（原版 L68，x/y 为左上角）
export const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function path(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}
function fill(ctx, pts, c) {
  path(ctx, pts);
  ctx.fillStyle = c;
  ctx.fill();
}

// 手剪边（原版 L318-322）：抖动量只取决于边长和下标，移动/旋转时边缘不变
export function rough(pts, j = 1.4) {
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(L / 22 + .01));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const h = i * 31 + k * 7 + Math.round(L / 3) * 13;
      out.push([
        p[0] + (q[0] - p[0]) * t + (hs(h) - .5) * 2 * j,
        p[1] + (q[1] - p[1]) * t + (hs(h + 1) - .5) * 2 * j,
      ]);
    }
  });
  return out;
}

/**
 * 纸片内核工厂。
 * 浏览器：grain tile + 背景 tile 按 ctx WeakMap/闭包缓存；Node：grain 返回 null。
 * 所有绘制函数接收世界坐标点列（调用方先用 xf 变换）。
 */
export function makePaperContext() {
  let grainTile = null;
  const grainPatterns = new WeakMap();

  // grain 纸纤维（原版 L306-316，seed=23）
  function buildGrainTile() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 300;
    const c = tile.getContext('2d');
    const rnd = makeLcg(23);
    const rr = (a, b2) => a + rnd() * (b2 - a);
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = rnd() < .5 ? `rgba(90,70,45,${rr(.03, .11)})` : `rgba(255,255,255,${rr(.2, .6)})`;
      c.fillRect(rr(0, 300), rr(0, 300), rr(.6, 2.2), rr(.6, 1.2));
    }
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = 'rgba(110,90,60,.09)';
      c.beginPath();
      const x = rr(0, 280), y = rr(0, 280);
      c.moveTo(x, y);
      c.quadraticCurveTo(x + rr(-14, 14), y + rr(-14, 14), x + rr(-18, 18), y + rr(-18, 18));
      c.stroke();
    }
    return tile;
  }

  function grainPatternOrNull(ctx) {
    if (typeof document === 'undefined') return null;
    let p = grainPatterns.get(ctx);
    if (!p) {
      if (!grainTile) grainTile = buildGrainTile();
      p = ctx.createPattern(grainTile, 'repeat');
      grainPatterns.set(ctx, p);
    }
    return p;
  }

  // 纸片（原版 L323-329）：双层投影 → 主体 → 大纸片 grain clip
  function paper(ctx, pts, color, lift = 5, j = 1.2) {
    const p = rough(pts, j);
    fill(ctx, p.map(([x, y]) => [x + lift * .75, y + lift]), 'rgba(55,38,18,.20)');
    if (lift > 4) fill(ctx, p.map(([x, y]) => [x + lift * .5, y + lift * .68]), 'rgba(55,38,18,.11)');
    fill(ctx, p, color);
    if (Math.abs(pts[0][0] - pts[1][0]) + Math.abs(pts[0][1] - pts[1][1]) > 40) {
      const pat = grainPatternOrNull(ctx);
      if (pat) {
        ctx.save();
        path(ctx, p);
        ctx.clip();
        ctx.globalAlpha *= .55;
        ctx.fillStyle = pat;
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 折痕纸片（原版 L330-333）
  function fold(ctx, shape, x, y, a, color, lift, sc = 1) {
    paper(ctx, xf(shape, x, y, a, sc), color, lift, .8);
    fill(
      ctx,
      xf([shape[0], ...shape.filter((q) => q[1] > 0), [shape[Math.floor(shape.length / 2)][0] * .4, 0]], x, y, a, sc),
      'rgba(40,8,0,.22)'
    );
  }

  // 胶带（原版 L334）
  function tape(ctx, x, y, w, a = 0) {
    fill(ctx, rough(xf(box(-w / 2, -9, w, 18), x, y, a), 1.6), B.tape);
  }

  // 背景 tile：米纸 + grain + 散落纸屑（原版 cached('b') 的可滚动版本，seed=11）
  const TILE = 640;
  let bgTile = null;
  function buildBgTile() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = TILE;
    const c = tile.getContext('2d');
    const rnd = makeLcg(11);
    const rr = (a, b2) => a + rnd() * (b2 - a);
    c.fillStyle = B.paper;
    c.fillRect(0, 0, TILE, TILE);
    const gp = c.createPattern(buildGrainTile(), 'repeat');
    c.fillStyle = gp;
    c.fillRect(0, 0, TILE, TILE);
    // 每 tile 9 片碎纸（原版 60 片/1600×900 的密度折算）
    for (let i = 0; i < 9; i++) {
      fill(c, xf([[rr(5, 12), 0], [-4, rr(-5, -2)], [-3, rr(2, 5)]], rr(0, TILE), rr(0, TILE), rr(0, 6)), 'rgba(120,96,64,.20)');
    }
    return tile;
  }

  // 整屏纸底：pattern 随镜头滚动 + 世界坐标 320 虚线（原版 L357-358）
  function paintBackground(ctx, camX, camY, viewW, viewH) {
    if (typeof document === 'undefined') {
      ctx.fillStyle = B.paper;
      ctx.fillRect(camX, camY, viewW, viewH);
      return;
    }
    if (!bgTile) bgTile = buildBgTile();
    const pat = ctx.createPattern(bgTile, 'repeat');
    ctx.save();
    ctx.fillStyle = pat;
    ctx.fillRect(camX, camY, viewW, viewH);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(90,72,48,.10)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 9]);
    const step = 320;
    for (let x = Math.floor(camX / step) * step; x < camX + viewW; x += step) {
      ctx.beginPath(); ctx.moveTo(x, camY); ctx.lineTo(x, camY + viewH); ctx.stroke();
    }
    for (let y = Math.floor(camY / step) * step; y < camY + viewH; y += step) {
      ctx.beginPath(); ctx.moveTo(camX, y); ctx.lineTo(camX + viewW, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 裁纸垫刻度：固定在屏幕下边和左边，不随镜头移动
  function paintMatRuler(ctx, width, height) {
    ctx.strokeStyle = 'rgba(80,64,40,.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let x = 0; x <= width; x += 20) {
      ctx.moveTo(x, height);
      ctx.lineTo(x, height - (x % 100 === 0 ? 18 : 8));
    }
    for (let y = 0; y <= height; y += 20) {
      ctx.moveTo(0, y);
      ctx.lineTo(y % 100 === 0 ? 18 : 8, y);
    }
    ctx.stroke();
  }

  return { paper, fold, tape, grainPatternOrNull, paintBackground, paintMatRuler };
}
