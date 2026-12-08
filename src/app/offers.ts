// Turns the game's level-up offers into what the choice screen shows. School and
// prototype names live here because they are presentation; metric labels come
// from data/ui_text.json so the offer list and the HUD share one word table.
import { MAX_LEVEL, UI_TEXT, type Card, type Row } from '../content';
import { SHAPES, type ShapeName } from '../core';
import { essencePreview, type EssencePreview, type OfferChoice, type Run } from '../game';
import type { OfferView } from '../ui';

export const SCHOOL: Readonly<Record<string, string>> = {
  precision: '点杀', barrage: '弹幕', melee: '近战', element: '元素', summon: '召唤', guard: '护盾', functional: '通用',
};
const PROTOTYPE: Readonly<Record<string, string>> = {
  projectile: '射出弹幕', aoe: '范围爆发', dash: '冲撞', summon: '召唤帮手', zone: '铺开区域', debuff: '施加减益', trigger: '触发反击',
};
const STAT = UI_TEXT.metrics;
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

function trimmed(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** "暴击率 +20%" / "护甲 +10"; a capped gain stays visible as "+0（已达上限）". */
function essenceLine(preview: EssencePreview): string {
  const label = UI_TEXT.essence[preview.stat] ?? preview.stat;
  const shown = trimmed(preview.stat === 'armor' ? preview.effective : preview.effective * 100);
  if (Number(shown) === 0) return `${label} +0（已达上限）`;
  return preview.stat === 'armor' ? `${label} +${shown}` : `${label} +${shown}%`;
}

/** The confirm dialog's lines for cutting one card (plan U4/KTD5). */
function cutLines(card: Card, state: boolean, run: Run): string[] {
  if (state) return ['失去：以后再也不能升级它（现有效果保留，腾出一格）', '不给金币，也不给精华'];
  const lines = ['不会获得此卡并移出本局卡池'];
  const gold = run.cutTuning?.unownedGold ?? 0;
  if (gold > 0) lines.push(`金币 +${gold}`);
  const preview = essencePreview(run, card.school, run.cutTuning?.unownedEssence ?? 0);
  if (preview.gain > 0) lines.push(essenceLine(preview));
  return lines;
}

function describe(choice: OfferChoice, run: Run): OfferView {
  if (choice.kind !== 'card') {
    const text = choice.kind === 'heal' ? `回复 ${choice.amount} 点生命` : choice.kind === 'gold' ? `获得 ${choice.amount} 金币` : `获得 ${choice.amount} 点${SCHOOL[choice.school] ?? ''}精华`;
    return { name: choice.kind === 'heal' ? '回血' : choice.kind === 'gold' ? '金币' : '精华', kind: '补给', levelText: '', core: text, next: '', shape: 'plus', boss: '不能被剪', owned: false, cutLines: [], cuttable: false };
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
    cutLines: cutLines(card, state !== undefined, run),
    cuttable: true,
  };
}

/** The three offers as the choice screen takes them. */
export function offerViews(choices: readonly OfferChoice[], run: Run): OfferView[] {
  return choices.map(choice => describe(choice, run));
}
