// Every screen with made-up values, for looking at and tuning the interface.
// Open /gallery.html under npm run dev; ?s=<name> opens one screen.
import { PAPER, banner, bossFigure, grain, makeHud, makeStage, shape, showChoice, showSheet, type ChoiceView, type HudView } from '../../ui';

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
bossFigure(field, 1230, 440, 96, ['pent', 'arrow']);

const hudView: HudView = {
  clock: '03:12', layerName: '第一层 · 寒渊外廓', level: 8, xp: 0.52, hp: 68, maxHp: 100, shield: 12, gold: 146, cuts: 2,
  attack: [
    { name: '追踪剑', level: 3, shape: 'star', sealed: false, detail: '伤害 20 · 每 1.05 秒 2 枚' },
    { name: '反射球', level: 1, shape: 'pent', sealed: true, detail: '伤害 14 · 在屏幕边缘反弹' },
    { name: '飞剑连射', level: 2, shape: 'arrow', sealed: false, detail: '伤害 14 · 一排 2 把' },
  ],
  support: [{ name: '力量', level: 2, shape: 'plus', sealed: false, detail: '全部伤害 +17%' }],
  boss: { name: '断律巡狩者', hp: 0.72, note: '站进十字线之间的安全区', cuts: ['pent', 'arrow'] },
};
makeHud(root).update(hudView);

const choice: ChoiceView = {
  cuts: 3, bossCuts: ['arrow', 'plus'], gold: 146, rerollCost: 20, reward: '25 金币 + 暴击率 +2%',
  offers: [
    { name: '追踪剑', kind: '▲ 攻击 · 点杀', levelText: 'Lv.3 → 4', core: '发射会拐弯追最近敌人的飞剑', next: '飞剑能多穿一个敌人', shape: 'star', boss: '定时放出慢速追踪弹', owned: true },
    { name: '反射球', kind: '▲ 攻击 · 弹幕', levelText: '新卡 Lv.1', core: '穿透敌人，在屏幕边缘来回反弹', next: 'Lv.3 变成 2 球', shape: 'pent', boss: '放出沿场地边缘反弹的慢球', owned: false },
    { name: '吐纳', kind: '■ 辅助 · 护盾', levelText: '新卡 Lv.1', core: '每隔一段时间恢复生命', next: 'Lv.3 恢复更多', shape: 'plus', boss: '定期回血 2 秒，可以打断', owned: false },
  ],
};

const screens: Record<string, [string, () => void]> = {
  choice: ['升级与剪卡', () => void showChoice(root, choice)],
  stance: ['选姿态', () => void showSheet(root, { title: '御剑者', subtitle: '选一种姿态开始这一局', cards: [
    { title: '追锋', lines: ['追踪剑起手', '优先打精英和远程', '生命 100 · 移速 200'], tag: '点杀剑击', shape: 'star' },
    { title: '连射', lines: ['飞剑连射起手', '不挨打就多射一发', '生命 90 · 移速 205'], tag: '弹幕射击', shape: 'arrow' },
  ] })],
  shop: ['商人', () => void showSheet(root, { title: '行脚商人', subtitle: '还停留 00:38　·　金币 146', buttons: ['离开', '刷新 35 金'], cards: [
    { title: '贯穿掷', lines: ['贯穿一整排敌人', '买下是 Lv.1'], tag: '60 金', shape: 'dart' },
    { title: '追踪剑', lines: ['买下升到 Lv.4', '飞剑能多穿一个'], tag: '150 金', shape: 'star', disabled: true },
    { title: '伤药', lines: ['回复 15% 生命'], tag: '50 金', shape: 'plus' },
  ] })],
  end: ['结算', () => void showSheet(root, { title: '纸尽人亡', subtitle: '第二层 · 14:06', buttons: ['再来一局', '复制战报'], rows: [['姿态', '追锋'], ['主 / 副流派', '点杀 / 元素'], ['等级', '17'], ['剪掉的卡', '反射球、吐纳'], ['总伤害', '48,210'], ['承受伤害', '412'], ['死于', '裂隙中枢 · 折返撞角']] })],
  pause: ['暂停', () => void showSheet(root, { title: '先歇一下', subtitle: '战斗已经停住', buttons: ['继续', '图鉴', '设置'], rows: [['攻击卡', '追踪剑 Lv.3、飞剑连射 Lv.2'], ['辅助卡', '力量 Lv.2'], ['已归 BOSS', '反射球'], ['本局伤害最高', '追踪剑 · 62%']] })],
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
