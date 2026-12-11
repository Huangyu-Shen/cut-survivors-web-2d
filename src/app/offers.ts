// Turns the game's level-up offers into what the choice screen shows. School and
// prototype names live here because they are presentation; metric labels come
// from data/ui_text.json so the offer list and the HUD share one word table.
import { allCards, cutMark, CUT_MOVES, MAX_LEVEL, UI_TEXT, type Card, type Row } from '../content';
import { buildCutActions, cutScale, essencePreview, READOUT_METRIC_UNITS, settledDamage, settledDashWidth, settledSummonHp, type CutAction, type CutScale, type EssencePreview, type OfferChoice, type Run } from '../game';
import type { OfferView } from '../ui';

export const SCHOOL: Readonly<Record<string, string>> = {
  precision: '点杀', barrage: '弹幕', melee: '近战', element: '元素', summon: '召唤', guard: '护盾', functional: '通用',
};
const DEBUFF: Readonly<Record<string, string>> = {
  slowDebuff: '减速', vulnerableDebuff: '易伤', attackSlowDebuff: '缓速', pullDebuff: '牵引',
};
const SUMMON: Readonly<Record<string, string>> = { melee: '近战帮手', ranged: '远程帮手', turret: '固定炮台' };
const STAT = UI_TEXT.metrics;

/** "伤害 14→17、冷却 1.1→1" for the numbers that change between two rows. */
function changes(from: Row, to: Row): string {
  // Share fields (0.06) read as percentages, the same way the codex shows them.
  const shown = (key: string, value: number | undefined) => READOUT_METRIC_UNITS[key] === 'percent' && value !== undefined
    ? `${Math.round(value * 10000) / 100}%` : `${value}`;
  const parts = Object.keys(to).filter(key => from[key] !== to[key]).slice(0, 3)
    .map(key => `${STAT[key] ?? key} ${shown(key, from[key])}→${shown(key, to[key])}`);
  return parts.length > 0 ? parts.join('、') : '数值不变';
}

function trimmed(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** One settlement line for a compiled cut: concrete numbers and key differences, never a bare
 *  label. With `scale` the numbers are the real settled ones (layer multiplier, summon HP per
 *  layer, caster-inclusive dash corridor); without it they are base values (codex static view). */
function actionLine(action: CutAction, scale?: CutScale): string {
  const dmg = (base: number) => (scale ? settledDamage(base, scale.damageMultiplier) : base);
  switch (action.kind) {
    case 'projectile': {
      const pattern = action.count > 1 && action.fanStep > 0 ? `${action.count} 发散射` : `${action.count} 发连发`;
      const pierce = action.pierce > 0 ? `、穿透 ${action.pierce} 个` : '';
      return `弹幕：${pattern}，每发伤害 ${trimmed(dmg(action.damage))}、射程 ${trimmed(action.range)}${pierce}`;
    }
    case 'dash': {
      const width = scale ? settledDashWidth(action.halfWidth, scale.casterRadius).width : action.halfWidth * 2;
      return `冲撞：${action.count} 段冲撞，每段伤害 ${trimmed(dmg(action.damage))}、冲程 ${trimmed(action.distance)}、走廊宽 ${trimmed(width)}`;
    }
    case 'burst':
      return `爆破：${action.count} 处爆点，每处伤害 ${trimmed(dmg(action.damage))}、半径 ${trimmed(action.radius)}`;
    case 'zone':
      return `落区：${action.count} 处危险区，半径 ${trimmed(action.radius)}、每跳伤害 ${trimmed(dmg(action.damage))}、持续 ${trimmed(action.duration)} 秒`;
    case 'debuff': {
      // Fractional amplitudes read as percentages; raw forces (pull) keep their number.
      const amount = action.amount <= 1 ? `${Math.round(action.amount * 100)}%` : trimmed(action.amount);
      const hit = action.damage > 0 ? `，落点伤害 ${trimmed(dmg(action.damage))}` : '';
      return `减益：${DEBUFF[action.field] ?? action.field} ${amount}（持续 ${trimmed(action.duration)} 秒、半径 ${trimmed(action.radius)}）${hit}`;
    }
    case 'trigger': {
      const t = action.threshold;
      const scope = `半径 ${trimmed(action.radius)}、持续 ${trimmed(action.duration)} 秒`;
      const punish = (action.damage > 0 ? `、惩罚伤害 ${trimmed(dmg(action.damage))}` : '')
        + (action.strike > 0 ? `，另有落点伤害 ${trimmed(dmg(action.strike))}` : '');
      if (action.condition === 'wagerKills') {
        const bounty = `${Math.floor(action.bountyMin)}–${Math.floor(action.bountyMax)}`;
        return `赌注：限时内击杀 ${trimmed(t)} 个得赏金 ${bounty}，未达标且在圈内才受罚（${scope}${punish}）`;
      }
      if (action.condition === 'chestOffset') {
        return `宝箱：走到宝箱得 ${Math.floor(action.bountyGold)} 金币（${scope}）`;
      }
      const condition = action.condition === 'counterOnDamage' ? 'BOSS 受击即触发'
        : action.condition === 'punishStillFor' ? `站定 ${trimmed(t)} 秒即触发`
        : `奔跑 ${trimmed(t)} 秒即触发`;
      return `触发：${condition}（${scope}${punish}）`;
    }
    case 'summon': {
      const hp = scale ? settledSummonHp(action.hp, scale.summonHpByLayer, scale.layerIndex) : action.hp;
      return `召唤：${action.count} 个${SUMMON[action.archetype] ?? action.archetype}（生命 ${trimmed(hp)}、伤害 ${trimmed(dmg(action.damage))}、存活 ${trimmed(action.life)} 秒）`;
    }
  }
}

/** What the BOSS does with a card after it is cut, in one line. Compiled from the real cut
 *  pipeline so the numbers match settlement, prototype decay included; `run` supplies the
 *  current sealed order and live layer/BOSS scale (settled numbers), and a fresh compile
 *  covers codex cards outside any run — labelled as base values there. */
export function bossLine(card: Card, run?: Run): string {
  const table = run && run.boss.cards.length > 0 ? run.boss.cards : allCards();
  const tune = run?.boss.tuning ?? CUT_MOVES;
  const sealed = run ? [...run.cards.sealed, card.id] : [card.id];
  const cast = buildCutActions(sealed, table, tune).find(item => item.cardId === card.id)
    ?? buildCutActions([card.id], table, tune).at(-1)!;
  return actionLine(cast.action, run ? cutScale(run) : undefined) + (run ? '' : '（基础值）');
}

/** "暴击率 +20%" / "护甲 +10"; a capped gain stays visible as "+0（已达上限）". */
function essenceLine(preview: EssencePreview): string {
  const label = UI_TEXT.essence[preview.stat] ?? preview.stat;
  const shown = trimmed(preview.stat === 'armor' ? preview.effective : preview.effective * 100);
  if (Number(shown) === 0) return `${label} +0（已达上限）`;
  return preview.stat === 'armor' ? `${label} +${shown}` : `${label} +${shown}%`;
}

/** What cutting this card pays the player right now, in one line for the card face. */
function cutGain(card: Card, owned: boolean, run: Run): string {
  if (owned) return '剪掉只腾一格，没有金币';
  const gained = cutLines(card, false, run).slice(1);
  return gained.length > 0 ? `剪掉你得 ${gained.join('、')}` : '剪掉只移出卡池';
}

/** The tag on a card of the starting weapon's school; it only claims extra damage while 共鸣 is held. */
function schoolTag(card: Card, run: Run): string | undefined {
  if (card.school !== run.character.school) return undefined;
  const resonating = run.cardStates.some(state => (state.card.levels[state.level]?.resonanceBonus ?? 0) > 0);
  return resonating ? '同流派增伤' : '同流派';
}

/** The confirm dialog's lines for cutting one card (plan U4/KTD5): owned cards are sealed
 *  (effect kept, slot freed), unowned ones leave the pool for good. */
function cutLines(card: Card, state: boolean, run: Run): string[] {
  if (state) return ['已持有 · 封存，失去：以后再也不能升级它（现有效果保留，腾出一格）', '不给金币，也不给精华'];
  const lines = ['未持有 · 不会获得此卡并移出本局卡池，以后也拿不到它'];
  const gold = run.cutTuning?.unownedGold ?? 0;
  if (gold > 0) lines.push(`金币 +${gold}`);
  const preview = essencePreview(run, card.school, run.cutTuning?.unownedEssence ?? 0);
  if (preview.gain > 0) lines.push(essenceLine(preview));
  return lines;
}

function describe(choice: OfferChoice, run: Run): OfferView {
  if (choice.kind !== 'card') {
    const text = choice.kind === 'heal' ? `回复 ${choice.amount} 点生命` : choice.kind === 'gold' ? `获得 ${choice.amount} 金币` : `获得 ${choice.amount} 点${SCHOOL[choice.school] ?? ''}精华`;
    return { name: choice.kind === 'heal' ? '回血' : choice.kind === 'gold' ? '金币' : '精华', kind: '补给', levelText: '', core: text, next: '', face: { kind: 'shape', shape: 'plus' }, boss: '不能被剪', gain: '', owned: false, cutLines: [], cuttable: false };
  }
  const card: Card = choice.card;
  const state = run.cardStates.find(s => s.card.id === card.id);
  const level = state?.level ?? -1;
  const next = card.levels[level + 1];
  return {
    name: card.name,
    kind: `${card.slot === 'attack' ? '攻击' : '辅助'}·${SCHOOL[card.school] ?? card.school}`,
    // 满级卡不再显示“→ Lv6”之类的下一级文字（R12）。
    levelText: state ? (next ? `Lv${level + 1} → Lv${level + 2}（满级 Lv${MAX_LEVEL}）` : `Lv${level + 1}（已满级）`) : '新卡 Lv1',
    core: card.text,
    next: state ? (next ? changes(card.levels[level]!, next) : '已满级') : (card.levels[1] ? `Lv2：${changes(card.levels[0]!, card.levels[1])}` : '只有一级'),
    face: { kind: 'card', mark: cutMark(card.id) },
    boss: bossLine(card, run),
    gain: cutGain(card, state !== undefined, run),
    ...(schoolTag(card, run) ? { tag: schoolTag(card, run)! } : {}),
    owned: state !== undefined,
    cutLines: cutLines(card, state !== undefined, run),
    cuttable: true,
  };
}

/** The three offers as the choice screen takes them. */
export function offerViews(choices: readonly OfferChoice[], run: Run): OfferView[] {
  return choices.map(choice => describe(choice, run));
}
