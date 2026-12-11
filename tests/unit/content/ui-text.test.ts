// The interface word table is data (plan U1/KTD4): a missing section, a non-string
// label or an empty required map must fail loudly at boot instead of rendering keys.
import { describe, expect, it } from 'vitest';
import { GUIDE_IDS, UI_TEXT, readUiText } from '../../../src/content/ui-text';

const DEATHS = {
  enemy_contact: '敌人近身', enemy_shot: '敌方弹幕', enemy_zone: '敌方区域', bomber: '自爆',
  boss_contact: 'BOSS 近身', boss_hazard: 'BOSS 招式', boss_dash: 'BOSS 冲锋', boss_cut: 'BOSS 剪卡招式',
  boss_trigger: 'BOSS 反击', boss_retaliate: 'BOSS 反伤', boss_summon: 'BOSS 召唤物', elite_move: '精英招式',
};

const GUIDES = {
  displaySeconds: 4,
  gapSeconds: 1.5,
  portalDistanceFactor: 0.4,
  nodes: Object.fromEntries(GUIDE_IDS.map(id => [id, `提示 ${id}`])),
};

const SHOP = {
  deleteButton: '删卡 {price} 金',
  deleteTitle: '删卡',
  deleteSubtitle: '付金币，把一张卡从这一局永久移除',
  candidateLevel: 'Lv{level}',
  candidatePrice: '{price} 金',
  prev: '上一页', next: '下一页', back: '返回',
  confirmTitle: '确认删卡？', confirmPrice: '价格', confirmEffect: '后果',
  confirmConsequence: '本局永久移除', confirm: '确认删卡', cancel: '取消',
};

const raw = () => ({
  metrics: { damage: '伤害' },
  units: { damage: '', seconds: ' 秒' },
  suffixes: { total: '合计' },
  essence: { critChance: '暴击率' },
  templates: { projectile: '弹幕' },
  deaths: { ...DEATHS },
  sources: { bomb: '炸弹拾取', other: '其他来源' },
  credits: { icons: '图标：GameIcons.net，CC BY 3.0' },
  guides: structuredClone(GUIDES),
  titles: { eliteReward: '精英奖励' },
  shop: { ...SHOP },
  settlement: { gold: '结余金币', score: '结算分数（1 金 = {ratio} 分）' },
});

describe('ui text data (U1)', () => {
  it('reads the shipped table with the offer and readout words', () => {
    expect(UI_TEXT.metrics.damage).toBe('伤害');
    expect(UI_TEXT.metrics.speed).toBe('弹速');
    expect(UI_TEXT.metrics.hit_interval).toBe('命中间隔');
    expect(UI_TEXT.metrics['stackDamage']).toBe('叠层伤害');
    expect(UI_TEXT.units.seconds).toBe(' 秒');
    expect(UI_TEXT.suffixes.total).toBe('合计');
    expect(UI_TEXT.essence.damage).toBe('全部伤害');
    expect(UI_TEXT.templates.summon).toBe('召唤');
  });

  it('throws when a whole section is missing', () => {
    const table = raw() as Record<string, unknown>;
    delete table.metrics;
    expect(() => readUiText(table)).toThrow(/metrics/);
  });

  it('throws when a label is not a string or a required label is empty', () => {
    const bad = raw();
    (bad.metrics as Record<string, unknown>).damage = 7;
    expect(() => readUiText(bad)).toThrow(/metrics\.damage/);

    const empty = raw();
    empty.metrics.damage = '';
    expect(() => readUiText(empty)).toThrow(/metrics\.damage/);
  });

  it('throws on an empty section and on a missing total suffix', () => {
    expect(() => readUiText({ ...raw(), templates: {} })).toThrow(/templates/);
    expect(() => readUiText({ ...raw(), suffixes: {} })).toThrow(/suffixes/);
    expect(() => readUiText({ ...raw(), suffixes: { other: '别的' } })).toThrow(/suffixes\.total/);
  });

  it('throws when a required death or source name is missing (plan KTD4)', () => {
    const noElite = raw();
    delete (noElite.deaths as Record<string, string>).elite_move;
    expect(() => readUiText(noElite)).toThrow(/deaths\.elite_move/);

    const noCut = raw();
    delete (noCut.deaths as Record<string, string>).boss_cut;
    expect(() => readUiText(noCut)).toThrow(/deaths\.boss_cut/);

    const noBomb = raw();
    delete (noBomb.sources as Record<string, string>).bomb;
    expect(() => readUiText(noBomb)).toThrow(/sources\.bomb/);

    const noOther = raw();
    delete (noOther.sources as Record<string, string>).other;
    expect(() => readUiText(noOther)).toThrow(/sources\.other/);
  });

  it('keeps the CC BY 3.0 icon credit (plan U9) and fails without it', () => {
    expect(UI_TEXT.credits.icons).toContain('GameIcons.net');
    expect(UI_TEXT.credits.icons).toContain('CC BY 3.0');
    const noCredit = raw();
    delete (noCredit as Record<string, unknown>).credits;
    expect(() => readUiText(noCredit)).toThrow(/credits/);
    expect(() => readUiText({ ...raw(), credits: {} })).toThrow(/credits/);
    expect(() => readUiText({ ...raw(), credits: { icons: '' } })).toThrow(/credits\.icons/);
  });

  it('allows an empty unit suffix, which is a legal unit word', () => {
    const table = raw();
    expect(readUiText(table).units.damage).toBe('');
  });

  it('requires the stall and settlement words with their templates', () => {
    expect(readUiText(raw()).shop.deleteButton).toContain('{price}');
    expect(readUiText(raw()).settlement.score).toContain('{ratio}');
    const noDelete = raw();
    delete (noDelete.shop as Record<string, string>).deleteButton;
    expect(() => readUiText(noDelete)).toThrow(/shop\.deleteButton/);
    const noScore = raw();
    delete (noScore.settlement as Record<string, string>).score;
    expect(() => readUiText(noScore)).toThrow(/settlement\.score/);
  });

  it('Covers C-AE7. validates the guide timings, the portal factor and all eight node lines', () => {
    expect(readUiText(raw()).guides.nodes.move).toBe('提示 move');
    const noMove = raw();
    delete (noMove.guides.nodes as Record<string, string>).move;
    expect(() => readUiText(noMove)).toThrow(/guides\.nodes\.move/);
    const typo = raw();
    (typo.guides.nodes as Record<string, string>).murchant = '拼错的节点';
    expect(() => readUiText(typo)).toThrow(/guides\.nodes\.murchant/);
    const noFactor = raw();
    delete (noFactor.guides as Record<string, unknown>).portalDistanceFactor;
    expect(() => readUiText(noFactor)).toThrow(/portalDistanceFactor/);
    const slow = raw();
    (slow.guides as Record<string, unknown>).displaySeconds = 0;
    expect(() => readUiText(slow)).toThrow(/displaySeconds/);
  });
});
