// Turns the game's level-up offers into what the choice screen shows. School and
// prototype names live here because they are presentation; metric labels come
// from data/ui_text.json so the offer list and the HUD share one word table.
import { AFFIXES, cutMark, CUT_MOVES, MAX_LEVEL, UI_TEXT, type Affix, type Card, type Row } from '../content';
import { buildCutActions, cutScale, pasteTargets, READOUT_METRIC_UNITS, settledDamage, settledDashWidth, settledSummonHp, type CutAction, type CutScale, type OfferChoice, type Run } from '../game';
import type { OfferView } from '../ui';

export const SCHOOL: Readonly<Record<string, string>> = {
  shot: '投射', blast: '引爆', orbit: '环绕近战', summon: '召唤触发', functional: '通用',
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
export function actionLine(action: CutAction, scale?: CutScale): string {
  const dmg = (base: number) => (scale ? settledDamage(base, scale.damageScale) : base);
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

/** What the BOSS does once it learns one affix, in one line. Compiled from the real cut
 *  pipeline so the numbers match settlement, prototype decay included; `run` supplies the
 *  affixes already taken and the live layer/BOSS scale (settled numbers), and a fresh compile
 *  covers the codex outside any run, labelled as base values. */
export function affixLine(affix: Affix, run?: Run): string {
  const table = run && run.affixTable.length > 0 ? run.affixTable : AFFIXES;
  const tune = run?.boss.tuning ?? CUT_MOVES;
  const learned = run ? run.taken.map(t => t.affixId) : [];
  const cast = buildCutActions([...learned, affix.id], table, tune).filter(item => item.cardId === affix.id).at(-1)
    ?? buildCutActions([affix.id], table, tune).at(-1)!;
  return actionLine(cast.action, run ? cutScale(run) : undefined) + (run ? '' : '（基础值）');
}

/** What cutting a card can teach the BOSS: the move of each affix the player may take from it. */
export function bossLine(card: Card, run?: Run): string {
  const offered = card.affixes.flatMap(id => AFFIXES.filter(a => a.id === id));
  if (offered.length === 0) return '没有词条，BOSS 学不到东西';
  return offered.map(a => `你取走「${a.name}」才会学「${a.move}」：${affixLine(a, run)}`).join('；');
}

/** The affixes cutting this candidate would give: its own two, then any scraps held. */
function cutAffixes(card: Card, run: Run): { own: Affix[]; scraps: readonly Affix[] } {
  return { own: card.affixes.flatMap(id => run.affixTable.filter(a => a.id === id)), scraps: run.scraps };
}

/** What cutting this card gives the player, in one line for the card face; owned cards cannot be cut. */
function cutGain(card: Card, owned: boolean, run: Run): string {
  if (owned) return '';
  const { own } = cutAffixes(card, run);
  return own.length > 0 ? `剪掉你得词条：${own.map(a => a.name).join('、')}` : '剪掉只移出卡池';
}

/** The tag on a card of the starting weapon's school; it only claims extra damage while 共鸣 is held. */
function schoolTag(card: Card, run: Run): string | undefined {
  if (card.school !== run.character.school) return undefined;
  const resonating = run.cardStates.some(state => (state.card.levels[state.level]?.resonanceBonus ?? 0) > 0);
  return resonating ? '同流派增伤' : '同流派';
}

/** The confirm dialog's lines for cutting one candidate: what leaves the pool, the affixes it gives,
 *  and a warning when nothing the player holds can take any of them. Held cards cannot be cut. */
function cutLines(card: Card, owned: boolean, run: Run): string[] {
  if (owned) return [];
  const { own, scraps } = cutAffixes(card, run);
  const lines = ['未持有 · 移出本局卡池，以后也拿不到它'];
  for (const affix of own) lines.push(`得到「${affix.name}」：${affix.text}`);
  if (scraps.length > 0) lines.push(`手里的碎纸也能贴：${scraps.map(a => a.name).join('、')}`);
  const fits = [...own, ...scraps].some(affix => pasteTargets(run, affix).length > 0);
  if (!fits) lines.push('现在没有能贴的卡，词条会白白用不上');
  return lines;
}

function describe(choice: OfferChoice, run: Run): OfferView {
  if (choice.kind !== 'card') {
    const text = choice.kind === 'heal' ? `回复 ${choice.amount} 点生命` : `获得 ${choice.amount} 金币`;
    return { name: choice.kind === 'heal' ? '回血' : '金币', kind: '补给', levelText: '', core: text, next: '', face: { kind: 'shape', shape: 'plus' }, boss: '不能被剪', gain: '', owned: false, cutLines: [], cuttable: false };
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
    cuttable: state === undefined,
  };
}

/** The three offers as the choice screen takes them. */
export function offerViews(choices: readonly OfferChoice[], run: Run): OfferView[] {
  return choices.map(choice => describe(choice, run));
}
