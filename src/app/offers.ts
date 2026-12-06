// Turns the game's level-up offers into what the choice screen shows. Names for
// schools, prototypes and card numbers live here because they are presentation.
import { MAX_LEVEL, type Card, type Row } from '../content';
import { SHAPES, type ShapeName } from '../core';
import type { OfferChoice, Run } from '../game';
import type { OfferView } from '../ui';

export const SCHOOL: Readonly<Record<string, string>> = {
  precision: '点杀', barrage: '弹幕', melee: '近战', element: '元素', summon: '召唤', guard: '护盾', functional: '通用',
};
const PROTOTYPE: Readonly<Record<string, string>> = {
  projectile: '射出弹幕', aoe: '范围爆发', dash: '冲撞', summon: '召唤帮手', zone: '铺开区域', debuff: '施加减益', trigger: '触发反击',
};
const STAT: Readonly<Record<string, string>> = {
  damage: '伤害', cooldown: '冷却', count: '数量', range: '射程', speed: '弹速', pierce: '穿透', radius: '范围', duration: '持续', tick: '间隔', hit_interval: '命中间隔', armorPenBonus: '破甲', stackDamage: '叠层伤害',
};
const SHAPE_NAMES = (Object.keys(SHAPES) as ShapeName[]).filter(name => name !== 'hero' && name !== 'boss');
const hashId = (id: string): number => [...id].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** The shape a card is drawn with; cards carry no art of their own yet, so it follows the id. */
export function cardShape(id: string): ShapeName {
  return SHAPE_NAMES[hashId(id) % SHAPE_NAMES.length]!;
}

/** "伤害 14→17、冷却 1.1→1" for the numbers that change between two rows. */
function changes(from: Row, to: Row): string {
  const parts = Object.keys(to).filter(key => from[key] !== to[key]).slice(0, 3).map(key => `${STAT[key] ?? key} ${from[key]}→${to[key]}`);
  return parts.length > 0 ? parts.join('、') : '数值不变';
}

/** What the BOSS does with a card after it is cut, in one line. */
export function bossLine(card: Card): string {
  const damage = card.boss.params.damage;
  return `${PROTOTYPE[card.boss.prototype] ?? card.boss.prototype}${damage === undefined ? '' : `，伤害 ${damage}`}`;
}

function describe(choice: OfferChoice, run: Run): OfferView {
  if (choice.kind !== 'card') {
    const text = choice.kind === 'heal' ? `回复 ${choice.amount} 点生命` : choice.kind === 'gold' ? `获得 ${choice.amount} 金币` : `获得 ${choice.amount} 点${SCHOOL[choice.school] ?? ''}精华`;
    return { name: choice.kind === 'heal' ? '回血' : choice.kind === 'gold' ? '金币' : '精华', kind: '补给', levelText: '', core: text, next: '', shape: 'plus', boss: '不能被剪', owned: false };
  }
  const card: Card = choice.card;
  const state = run.cardStates.find(s => s.card.id === card.id);
  const level = state?.level ?? -1;
  const next = card.levels[level + 1];
  return {
    name: card.name,
    kind: `${card.slot === 'attack' ? '攻击' : '辅助'}·${SCHOOL[card.school] ?? card.school}`,
    levelText: state ? `Lv${level + 1} → Lv${level + 2}（满级 Lv${MAX_LEVEL}）` : '新卡 Lv1',
    core: card.text,
    next: state ? (next ? changes(card.levels[level]!, next) : '已满级') : (card.levels[1] ? `Lv2：${changes(card.levels[0]!, card.levels[1])}` : '只有一级'),
    shape: cardShape(card.id),
    boss: bossLine(card),
    owned: state !== undefined,
  };
}

/** The three offers as the choice screen takes them. */
export function offerViews(choices: readonly OfferChoice[], run: Run): OfferView[] {
  return choices.map(choice => describe(choice, run));
}
