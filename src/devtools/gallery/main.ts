// Every screen with made-up values, for looking at and tuning the interface.
// Open /gallery.html under npm run dev; ?s=<name> opens one screen.
import { PAPER, banner, bossFigure, grain, makeHud, makeStage, shape, showChoice, showCodex, showCopyFallback, showDamage, showSettings, showSheet, showSettlement, type ChoiceView, type HudView } from '../../ui';
import { cutMark } from '../../content';
import type { ShapeName } from '../../core';

const { root } = makeStage(document.body);
const field = document.createElement('div');
Object.assign(field.style, { position: 'absolute', inset: '0', background: `${grain()}, ${PAPER}`, overflow: 'hidden' });
root.append(field);
const kinds = ['tri', 'dart', 'diamond', 'hex'] as const, colors = ['#D8381F', '#D8381F', '#EF7D16', '#8F2230'];
for (let i = 0; i < 60; i++) {
  const x = ((i * 397) % 1560) + 20, y = ((i * 211) % 540) + 200;
  if (Math.hypot(x - 700, y - 500) > 150) shape(field, kinds[i % 4]!, x, y, 13, colors[i % 4]!, 5, i);
}
shape(field, 'hero', 700, 500, 28, '#FBF7EC', 11, -0.4);
shape(field, 'hero', 700, 500, 17, '#201B17', 3, -0.4);
shape(field, 'diamond', 700, 500, 7, '#D8381F', 2, 0.8).classList.add('turn');
bossFigure(field, 1230, 440, 96, [cutMark('w_boomerang'), cutMark('p_vitality')]);

const hudView: HudView = {
  clock: '03:12', layerName: '第一层 · 寒渊外廓', level: 8, xp: 0.52, hp: 68, maxHp: 100, shield: 12, gold: 146, scraps: 2,
  attack: [
    { name: '追踪剑', level: 3, mark: cutMark('w_homing'), sealed: false, affixes: [{ name: '命中爆炸', short: '爆' }, { name: '击退', short: '退' }], lines: ['发射会拐弯追最近敌人的飞剑', '伤害 24 · 间隔 0.92 秒', '数量 2 · 弹速 340 · 射程 480', '暴击倍率 1.5×'] },
    { name: '反射球', level: 1, mark: cutMark('w_boomerang'), sealed: true, affixes: [], lines: ['穿透敌人，在屏幕边缘来回反弹', '伤害 14 · 间隔 1.2 秒'] },
    { name: '分裂萤', level: 1, mark: cutMark('s_hopper'), sealed: false, affixes: [], lines: ['召唤一只会远程攻击的纸萤', '伤害 9 · 数量 1 · 持续 14 秒', '射击间隔 0.8 秒 · 弹速 420', '再部署 8 秒'], cooldown: { left: 4.6, ratio: 0.58 } },
  ],
  support: [{ name: '力量', level: 2, mark: cutMark('p_might'), sealed: false, affixes: [], lines: ['全部伤害 +17%', '伤害 17% · 冷却缩减 8%'] }],
  boss: { name: '断律巡狩者', hp: 0.72, note: '站进十字线之间的安全区', cuts: [cutMark('w_boomerang'), cutMark('p_vitality')], castIndex: 1, noticeLeft: 0.7 },
  debuffs: [{ kind: 'slow', shape: 'hex', timeLeft: 2.4, maxTime: 5 }],
  pointers: [{ angle: 2.75, text: '传送门', color: 'blue' }, { angle: -0.15, text: '商人', color: 'gold' }],
};
makeHud(root).update(hudView);

/** Gallery fixtures: a card wears its own icon mark, non-cards keep plain paper shapes. */
const markOf = (id: string) => ({ kind: 'card' as const, mark: cutMark(id) });
const shapeOf = (shape: ShapeName) => ({ kind: 'shape' as const, shape });

// The choice screen can show 3–6 cards (?s=choice&n=4) so the adaptive layout can be inspected.
const offerPool: ChoiceView['offers'] = [
  { name: '追踪剑', kind: '▲ 攻击 · 点杀', levelText: 'Lv.3 → 4', core: '发射会拐弯追最近敌人的飞剑', next: '飞剑能多穿一个敌人', face: markOf('w_homing'), boss: '定时放出慢速追踪弹', gain: '剪掉只腾一格，没有金币', owned: true, cutLines: ['失去：以后再也不能升级它（现有效果保留，腾出一格）'], cuttable: true },
  { name: '反射球', kind: '▲ 攻击 · 弹幕', levelText: '新卡 Lv.1', core: '穿透敌人，在屏幕边缘来回反弹', next: 'Lv.3 变成 2 球', face: markOf('w_boomerang'), boss: '放出沿场地边缘反弹的慢球', gain: '剪掉你得 金币 +25', owned: false, cutLines: ['不会获得此卡并移出本局卡池', '金币 +25', '暴击率 +20%'], cuttable: true },
  { name: '吐纳', kind: '■ 辅助 · 护盾', levelText: '新卡 Lv.1', core: '每隔一段时间恢复生命', next: 'Lv.3 恢复更多', face: markOf('p_vitality'), boss: '定期回血 2 秒，可以打断', gain: '剪掉你得 金币 +25', owned: false, cutLines: ['不会获得此卡并移出本局卡池', '金币 +25', '护甲 +10'], cuttable: true },
  { name: '毒气', kind: '▲ 攻击 · 元素', levelText: '新卡 Lv.1', core: '在前方释放持续伤害的毒气云', next: 'Lv.3 范围更大', face: markOf('w_firepool'), boss: '留下持续掉血的毒雾', gain: '剪掉你得 金币 +25', owned: false, cutLines: ['不会获得此卡并移出本局卡池', '金币 +25', '持续 +40%'], cuttable: true },
  { name: '城墙', kind: '▲ 攻击 · 护盾', levelText: '新卡 Lv.1', core: '在身前部署一道挡住敌弹的屏障', next: 'Lv.3 挡更多弹', face: markOf('s_boar'), boss: '竖起挡弹的墙', gain: '剪掉你得 金币 +25', owned: false, cutLines: ['不会获得此卡并移出本局卡池', '金币 +25', '持续 +40%'], cuttable: true },
  { name: '幸运', kind: '■ 辅助 · 通用', levelText: '新卡 Lv.1', core: '升级抽卡时多几张候选', next: 'Lv.5 多 3 张', face: markOf('p_haste'), boss: '更多样的剪牌选项', gain: '剪掉你得 金币 +25', owned: false, cutLines: ['不会获得此卡并移出本局卡池', '金币 +25', '暴击率 +20%'], cuttable: true },
];
const choiceCount = Math.min(6, Math.max(3, Number(new URLSearchParams(location.search).get('n') ?? 3) || 3));
const choice: ChoiceView = {
  canCut: true, scraps: 1, bossCuts: [cutMark('w_homing'), cutMark('w_boomerang')], gold: 146, rerollCost: 20,
  offers: offerPool.slice(0, choiceCount),
};

const screens: Record<string, [string, () => void]> = {
  choice: ['升级与剪卡', () => void showChoice(root, choice)],
  stance: ['选姿态', () => void showSheet(root, { title: '御剑者', subtitle: '选一种姿态开始这一局', cards: [
    { title: '追锋', lines: ['追踪剑起手', '优先打精英和远程', '生命 100 · 移速 200'], tag: '点杀剑击', face: shapeOf('star') },
    { title: '连射', lines: ['飞剑连射起手', '不挨打就多射一发', '生命 90 · 移速 205'], tag: '弹幕射击', face: shapeOf('arrow') },
  ] })],
  shop: ['商人', () => void showSheet(root, { title: '行脚商人', subtitle: '还停留 00:38　·　金币 146', buttons: ['离开', '刷新 35 金'], cards: [
    { title: '贯穿掷', lines: ['贯穿一整排敌人', '买下是 Lv.1'], tag: '60 金', face: markOf('w_piercethrow') },
    { title: '追踪剑', lines: ['买下升到 Lv.4', '飞剑能多穿一个'], tag: '150 金', face: markOf('w_homing'), disabled: true },
    { title: '伤药', lines: ['回复 15% 生命'], tag: '50 金', face: shapeOf('plus') },
  ] })],
  end: ['结算', () => void showSettlement(root, {
    title: '纸尽人亡',
    subtitle: '生存 14:06　·　第二层 · 裂隙核心',
    stats: [
      { name: '版本', value: 'dev' }, { name: '种子', value: '7' }, { name: '姿态', value: '追锋' },
      { name: '主 / 副流派', value: '点杀 / 元素' }, { name: '等级', value: '17（升级 16 次）' },
      { name: '总击杀', value: '1,204' }, { name: '生存时间', value: '14:06' },
      { name: '总有效伤害', value: '48,210' }, { name: '总承伤', value: '412' },
      { name: '死亡来源', value: 'BOSS 冲锋（裂隙中枢）' },
    ],
    lists: [
      { name: '第一层 · 寒渊外廓', value: '召唤 01:00 · BOSS 战 00:35 · 狂暴 否' },
      { name: '第二层 · 裂隙核心', value: '召唤 04:00 · BOSS 战 01:12 · 狂暴 是' },
      { name: '持卡', value: '追踪剑 Lv3、飞剑连射 Lv2、反射球 Lv1、力量 Lv2、吐纳 Lv1、连锁闪电 Lv1' },
      { name: '已剪卡', value: '反射球（弹幕）、吐纳（护盾）、火球（点杀）' },
    ],
  }, { damage: () => void showDamage(root, []), copy: () => void showCopyFallback(root, '剪纸幸存者 · 战报\n结果：败北\n版本：dev'), charts: () => undefined, save: () => undefined })],
  pause: ['暂停', () => void showSheet(root, { title: '先歇一下', subtitle: '战斗已经停住', buttons: ['继续', '伤害构成', '图鉴', '设置', '结束这一局'], rows: [['攻击卡', '追踪剑 Lv.3、飞剑连射 Lv.2'], ['辅助卡', '力量 Lv.2'], ['已归 BOSS', '反射球'], ['本局伤害最高', '追踪剑 · 62%']] })],
  codex: ['图鉴', () => void showCodex(root, [
    ...['点杀', '弹幕', '环绕', '元素', '召唤', '护盾', '通用'].map((name, s) => ({
      name,
      entries: Array.from({ length: s === 6 ? 16 : 14 }, (_, i) => ({
        name: ['追踪剑', '反射球', '贯穿掷', '飞剑连射'][i % 4]!,
        face: [markOf('w_homing'), markOf('w_boomerang'), markOf('w_piercethrow'), markOf('w_volley')][i % 4]!,
        seen: i % 5 !== 3,
        kind: '攻击 · 点杀 · 弹幕',
        core: '发射会拐弯追最近敌人的飞剑',
        rows: [['Lv1', '伤害 10 · 冷却 1.1 秒'], ['Lv2', '伤害 12 · 冷却 1 秒']] as const,
        note: '定时放出慢速追踪弹',
        noteTitle: '若剪掉 · BOSS 会',
      })),
    })),
    {
      name: 'BOSS 机制',
      entries: [
        {
          name: '断律巡狩者', face: shapeOf('boss'), seen: true, kind: '所属层 · 第一层 · 寒渊外廓',
          core: '以十字锋线与三缺口剑环封锁走位，逼你在缝隙里穿梭。',
          rows: [['招式 1', '十字锋线预警后落下。'], ['招式 2', '剑环向外扩张，从缺口穿过。']] as const,
          note: '50%：十字成双，剑环缺口转动。', noteTitle: '临界变化',
        },
        { name: '', face: shapeOf('boss'), seen: false, kind: '', core: '', rows: [], note: '', noteTitle: '临界变化' },
      ],
    },
  ])],
  settings: ['设置', () => void showSettings(root, [
    { key: 'volume', name: '音量', note: '全部音效', kind: 'level', value: 7 },
    { key: 'hold', name: '按住左键移动', note: '主角朝光标方向走', kind: 'switch', value: true },
    { key: 'shake', name: '画面震动', note: '受击和爆炸时晃动', kind: 'switch', value: true },
    { key: 'numbers', name: '伤害数字', note: '怪多时可以关掉', kind: 'switch', value: false },
  ], () => {})],
  damage: ['伤害记录', () => void showDamage(root, [
    { name: '追踪剑', face: markOf('w_homing'), share: 1, percent: '48%', overkill: '1,240', value: '29,870', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '飞剑连射', face: markOf('w_volley'), share: 0.52, percent: '25%', overkill: '0', value: '15,640', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '反射球', face: markOf('w_boomerang'), share: 0.09, percent: '4%', overkill: '320', value: '2,700', sealed: true, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '炸弹拾取', face: shapeOf('plus'), share: 0.05, percent: '2%', overkill: '0', value: '1,500', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '连锁闪电', face: markOf('w_icearray'), share: 0.04, percent: '2%', overkill: '60', value: '1,200', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '火球', face: markOf('w_fireball'), share: 0.04, percent: '2%', overkill: '0', value: '1,100', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '冰锥', face: markOf('w_strike'), share: 0.03, percent: '1%', overkill: '12', value: '900', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '暗球', face: markOf('w_singularity'), share: 0.03, percent: '1%', overkill: '0', value: '860', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '毒雾', face: markOf('w_firepool'), share: 0.02, percent: '1%', overkill: '0', value: '640', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '光柱', face: markOf('w_lightbeam'), share: 0.02, percent: '1%', overkill: '0', value: '520', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
    { name: '回旋刃', face: markOf('w_boomerang'), share: 0.01, percent: '1%', overkill: '0', value: '410', sealed: false, level: 'Lv3', overkillShare: '4%', hits: '812', average: '36', kills: '204', dps: '120', recentDps: '168' },
  ])],
  banner: ['警示条', () => void banner(root, '兽潮来了', '从左边涌来', true)],
};
const nav = document.querySelector('nav')!;
for (const [text, open] of Object.values(screens)) {
  const node = document.createElement('button');
  node.textContent = text;
  node.onclick = open;
  nav.append(node);
}
screens[new URLSearchParams(location.search).get('s') ?? '']?.[1]();
