// 纸片外形表：数据条目 → 纸片部件、颜色、图案。画布和网页界面都只从这里取外形。
//
// 给之后写内容的人：
// - 敌人 / 精英 / BOSS / 角色：数据里的 "shape" 填下面 PART_NAMES 里的名字；
//   想换颜色再加 "look": { "color": "<COLOR_NAMES 之一>" }。不写或写错都会得到默认纸片样子。
// - 卡牌：默认由 lookSpec 生成图案、由卡牌编号决定底色；
//   想指定时加 "look": { "color": "<CARD_COLOR_NAMES 之一>", "icon": "<ICON_NAMES 之一>" }。
// - 红色和酒红留给敌方威胁，卡牌底色不能选。
import { B, SH, box, reg, star, xf } from './paper.mjs';

export const COLORS = {
  red: B.red,
  wine: B.wine,
  orange: B.orange,
  blue: B.blue,
  gold: B.gold,
  ink: B.ink,
  card: B.card,
  coral: '#E8664A',
  plum: '#6E3A63',
  brick: '#B0452B',
  sage: '#9DB59A',
  sky: '#9CBAD0',
  lilac: '#C2AFCF',
  sand: '#DCC08E',
  mint: '#A9CDBB',
};

export const COLOR_NAMES = Object.keys(COLORS);
export const CARD_COLOR_NAMES = ['gold', 'orange', 'sage', 'sky', 'lilac', 'sand', 'mint'];

const trapezoid = (r) => [[r * 1.05, -r * 0.6], [r * 1.05, r * 0.6], [-r * 0.9, r * 1.15], [-r * 0.9, -r * 1.15]];
const chargeArrow = (r) => [
  [r * 1.55, 0], [r * 0.1, -r], [r * 0.1, -r * 0.45], [-r * 1.15, -r * 0.6],
  [-r * 0.65, 0], [-r * 1.15, r * 0.6], [r * 0.1, r * 0.45], [r * 0.1, r],
];
const notched = (r) => reg(16, 1, 0).map(([x, y], i) => {
  const k = i % 4 < 2 ? r * 1.15 : r * 0.9;
  return [x * k, y * k];
});

// 每个部件是一叠纸片层，第一层是身体。spin 是绕自身旋转的角速度（弧度/秒）。
const body = (pts, color, lift = 5) => ({ pts, color, lift, spin: 0 });
const bit = (pts, color, spin = 0, lift = 1) => ({ pts, color, lift, spin });

const ENEMY_PARTS = {
  triangle: [body(SH.tri, 'red')],
  shard_triangle: [body((r) => SH.tri(r * 0.95), 'coral')],
  dart: [body(SH.dart, 'red')],
  rhombus: [body(SH.diamond, 'orange'), bit((r) => box(-r * 0.23, -r * 0.23, r * 0.46, r * 0.46), 'card')],
  layered_hexagon: [body(SH.hex, 'wine'), bit((r) => reg(3, r * 0.42, 0), 'card', -1.4)],
  split_trapezoid: [body(trapezoid, 'brick'), bit((r) => box(-r * 0.9, -r * 0.09, r * 1.95, r * 0.18), 'card')],
  charge_arrow: [body(chargeArrow, 'orange'), bit((r) => SH.tri(r * 0.36), 'ink')],
  aura_pentagon: [body((r) => reg(5, r * 1.12, 0), 'plum'), bit((r) => reg(5, r * 0.62, 0), 'card', 0.9), bit((r) => reg(5, r * 0.34, 0), 'plum', 0.9)],
  volatile_star: [body((r) => star(9, r * 1.35, r * 0.72, 0), 'red'), bit((r) => reg(8, r * 0.36), 'ink', 3)],
  notched_octagon: [body(notched, 'ink', 7), bit((r) => notched(r * 0.68), 'wine'), bit((r) => reg(4, r * 0.28), 'card', 1.6)],
  default: [body((r) => reg(4, r * 1.2, 0), 'red')],
};

const BOSS_PARTS = {
  crowned_heptagon: [
    body((r) => SH.boss(r * 1.08), 'wine', 14),
    bit((r) => SH.boss(r * 0.86), 'red', -0.28, 7),
    bit((r) => reg(7, r * 0.65), 'ink', 0.12, 5),
  ],
  split_prism_oct: [
    body((r) => star(8, r * 1.2, r * 0.84), 'plum', 14),
    bit((r) => star(4, r * 1.04, r * 0.5, 0), 'orange', -0.35, 7),
    bit((r) => reg(8, r * 0.62), 'ink', 0.16, 5),
  ],
  imperial_star_core: [
    body((r) => star(12, r * 1.16, r * 0.86), 'ink', 14),
    bit((r) => star(5, r * 1.02, r * 0.56), 'wine', -0.22, 7),
    bit((r) => reg(5, r * 0.6), 'ink', 0.3, 5),
    bit((r) => star(5, r * 0.32, r * 0.14), 'gold', -0.9, 3),
  ],
};
BOSS_PARTS.default = BOSS_PARTS.crowned_heptagon;

// 主角：纸白衬边 + 墨色身体 + 旋转的纸白记号
const hero = (outline, mark) => [
  body((r) => outline(r * 1.8), 'card', 11),
  bit((r) => outline(r * 1.4), 'ink', 0, 2),
  bit(mark, 'card', 2, 1),
];
const CHARACTER_PARTS = {
  blade_chevron: hero(SH.player, (r) => box(-r * 0.4, -r * 0.4, r * 0.8, r * 0.8)),
  hex_star_sigil: hero((r) => star(6, r * 1.28, r * 0.84, 0), (r) => reg(3, r * 0.56)),
  bastion_octagon: hero((r) => notched(r * 1.04), (r) => SH.shardPlus(r * 0.5)),
};
CHARACTER_PARTS.default = CHARACTER_PARTS.blade_chevron;

const TABLES = { enemy: ENEMY_PARTS, boss: BOSS_PARTS, character: CHARACTER_PARTS };
const ROLE_COLORS = { enemyNormal: 'red', enemyRanged: 'orange', enemyHeavy: 'wine' };

export const PART_NAMES = Object.fromEntries(
  Object.entries(TABLES).map(([kind, parts]) => [kind, Object.keys(parts).filter((n) => n !== 'default')])
);

/**
 * Resolve the paper layers for an enemy, elite, BOSS or character data entry (or a live entity copy).
 * Unknown or missing part names fall back to the default look of that kind.
 */
export function entityLook(kind, entity = {}) {
  const parts = TABLES[kind] || ENEMY_PARTS;
  const known = Object.hasOwn(parts, entity.shape ?? '') && entity.shape !== 'default';
  const name = known ? entity.shape : 'default';
  const override = COLORS[entity.look?.color] ? entity.look.color : null;
  const roleColor = !known && kind === 'enemy' ? ROLE_COLORS[entity.colorRole] : null;
  const layers = parts[name].map((layer, i) => ({
    ...layer,
    color: COLORS[i === 0 ? override || roleColor || layer.color : layer.color],
  }));
  return { part: name, layers };
}

const ICON_PARTS = {
  shardStar: SH.shardStar,
  shardPlus: SH.shardPlus,
  shardArrow: SH.shardArrow,
  shardPent: SH.shardPent,
};
export const ICON_NAMES = Object.keys(ICON_PARTS);

function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const STAR_SHAPES = /star|flare|burst|quill|venom|radiant|resonant|sun/;

/**
 * Resolve a card's fixed tile color and icon polygons (unit radius 1, centered).
 * Accepts a card definition or a cut-history entry, so every screen shows the same card the same way.
 */
export function cardLook(card = {}) {
  const id = String(card.cardId ?? card.id ?? '');
  const hash = hashText(id);
  const colorName = CARD_COLOR_NAMES.includes(card.look?.color)
    ? card.look.color
    : CARD_COLOR_NAMES[hash % CARD_COLOR_NAMES.length];

  if (ICON_PARTS[card.look?.icon]) {
    return { colorName, color: COLORS[colorName], polys: [{ pts: ICON_PARTS[card.look.icon](0.8), color: B.blue }] };
  }
  const spec = card.lookSpec;
  if (!spec) {
    return { colorName, color: COLORS[colorName], polys: [{ pts: SH.shardStar(0.75), color: B.blue }] };
  }
  const sides = Math.max(3, Math.min(10, spec.sides || 4));
  const [ax, ay] = spec.aspect || [1, 1];
  const rot = ((spec.rotDeg || 0) * Math.PI) / 180 - Math.PI / 2;
  const fit = 1 / Math.max(1, ax, ay);
  const outer = (STAR_SHAPES.test(spec.shape) ? star(Math.max(4, sides), 1, 0.52, rot) : reg(sides, 1, rot))
    .map(([x, y]) => [x * ax * fit, y * ay * fit]);
  const inner = reg(3 + (sides % 4), 0.36, rot + Math.PI * 0.75).map(([x, y]) => [x * ay * fit, y * ax * fit]);
  // 一道按图案种子切出的纸条，区分轮廓相近的卡
  const seed = hashText(`${id}:${spec.shape}:${spec.inner}`);
  const slit = xf(box(-0.62, -0.055, 1.24, 0.11), ((seed % 7) - 3) * 0.05, (((seed >> 3) % 7) - 3) * 0.05, ((seed >> 6) % 180) * (Math.PI / 180));
  return {
    colorName,
    color: COLORS[colorName],
    polys: [
      { pts: outer, color: B.blue },
      { pts: inner, color: B.card },
      { pts: slit, color: B.ink },
    ],
  };
}

const pointsAttr = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** Inline SVG of a card's paper tile and icon, for DOM screens. */
export function renderCardSvg(card, size = 38) {
  const look = cardLook(card);
  const polys = look.polys
    .map((p) => `<polygon points="${pointsAttr(xf(p.pts, 24, 24, 0, 17))}" fill="${p.color}" />`)
    .join('');
  return (
    `<svg viewBox="0 0 48 48" width="${size}" height="${size}" data-shape="${card.lookSpec?.shape ?? ''}" aria-hidden="true">` +
    `<polygon points="3,4 45,2 46,45 2,46" fill="${look.color}" />${polys}</svg>`
  );
}

/** Inline SVG of an enemy, BOSS or character silhouette, for DOM screens. */
export function renderEntitySvg(kind, entity, size = 48) {
  const polys = entityLook(kind, entity).layers
    .map((l) => `<polygon points="${pointsAttr(xf(l.pts(11), 24, 24, -Math.PI / 2))}" fill="${l.color}" />`)
    .join('');
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${polys}</svg>`;
}
