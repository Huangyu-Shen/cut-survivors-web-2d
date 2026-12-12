// Plan U9/KTD10: the report model carries every R8 field for victory, defeat and
// a deliberate end; all 11 death kinds have a Chinese name; the copied text is
// plain lines with no JSON.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, SETTLEMENT_TUNING, UI_TEXT, XP_CURVE, 
} from '../../../src/content';
import { bossDef, createRun, queueHeroHit, recordHit, stepRun, type Run } from '../../../src/game';
import { buildReport, mmss, reportText } from '../../../src/app/report';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;
const chaser = ENEMIES.find(enemy => enemy.id === 'chaser')!;
const ENEMY_KINDS = ['enemy_contact', 'enemy_shot', 'enemy_zone', 'bomber'] as const;
const BOSS_KINDS = [
  'boss_contact', 'boss_hazard', 'boss_dash', 'boss_cut', 'boss_trigger', 'boss_retaliate', 'boss_summon',
] as const;
const DEATH_KINDS = [...ENEMY_KINDS, ...BOSS_KINDS];

function arena(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    pickupTuning: PICKUP_TUNING, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
}

/** A defeat near the end of floor one, with two floors, cards, a cut and damage. */
function fallen(): Run {
  const run = arena();
  run.cards.sealed.push('w_volley');
  run.cardStates.push({ card: CARD('w_chain'), level: 2, source: 1, wait: 0 });
  run.cards.owned.push('w_chain');
  run.telemetry.cutsHistory.push({ cardId: 'w_volley', school: 'shot', layerIndex: 0, levelAtCut: 3, owned: false });
  run.telemetry.layerStats[0] = { layerIndex: 0, enteredAt: 0, bossSummonedAt: 60, bossClearedAt: 95, frenzied: true };
  run.telemetry.layerStats.push({ layerIndex: 1, enteredAt: 95 });
  run.telemetry.levelUps = 7;
  run.telemetry.damageTaken = 412;
  run.telemetry.lastHitSource = { phase: 'boss', kind: 'boss_dash', sourceId: 'warden' };
  run.clock.elapsed = 192;
  run.level = 8;
  run.kills = 1204;
  run.result = 'defeat';
  recordHit(run.damageRecord, 0, { effective: 48210, overkill: 5 });
  return run;
}

describe('battle report (U9/KTD10)', () => {
  it('builds every R8 field from the real run for a defeat', () => {
    const run = fallen();
    const report = buildReport(run, 'dev', UI_TEXT);
    expect(report.outcome).toBe('defeat');
    expect(report.build).toBe('dev');
    expect(report.seed).toBe(7);
    expect(report.stance).toBe(run.character.name);
    expect(report.mainSchool).toBe('投射');
    expect(report.subSchool).toBe('——');
    expect(report.level).toBe(8);
    expect(report.levelUps).toBe(7);
    expect(report.kills).toBe(1204);
    expect(report.survived).toBe(192);
    expect(report.layers).toEqual([
      { name: LAYERS[0]!.name, summonSeconds: 60, bossSeconds: 35, frenzied: true, cleared: true },
      { name: LAYERS[1]!.name, summonSeconds: null, bossSeconds: null, frenzied: false, cleared: false },
    ]);
    expect(report.totalEffective).toBe(48210);
    expect(report.damageTaken).toBe(412);
    expect(report.deathSource).toContain(UI_TEXT.deaths.boss_dash!);
    expect(report.cards).toEqual([
      { name: '追踪剑', level: 1 },
      { name: '连锁闪电', level: 3 },
    ]);
    expect(report.cuts).toEqual([{ name: '飞剑连射', school: '投射' }]);
  });

  it('prints every R8 field as plain lines with no JSON braces', () => {
    const text = reportText(buildReport(fallen(), 'dev', UI_TEXT));
    for (const marker of [
      '结果：败北', '版本：dev', '种子：7', '姿态：', '主 / 副流派：投射 / ——',
      '等级：8（升级 7 次）', '总击杀：1,204', '生存时长：03:12', '逐层：',
      '召唤 01:00', 'BOSS 战 00:35', '狂暴 是', '已通过',
      '总有效伤害：48,210', '总承伤：412', '死亡来源：',
      '持卡：追踪剑 Lv1、连锁闪电 Lv3', '已剪卡：飞剑连射（投射，没有贴）', '首领学会的招式：暂无',
    ]) {
      expect(text, `${marker} is in the copied report`).toContain(marker);
    }
    expect(text).not.toContain('{');
    expect(text).not.toContain('}');
  });

  it('names normal enemies and keeps the boss name for real boss phases only', () => {
    const run = fallen();
    for (const kind of ENEMY_KINDS) {
      expect(UI_TEXT.deaths[kind], `${kind} has a shipped name`).toBeTruthy();
      run.telemetry.lastHitSource = { phase: 'field', kind, sourceId: 'chaser' };
      const death = buildReport(run, 'dev', UI_TEXT).deathSource!;
      expect(death, `${kind} is named in the report`).toContain(UI_TEXT.deaths[kind]!);
      expect(death, `${kind} names the enemy`).toContain(chaser.name);
    }
    for (const kind of BOSS_KINDS) {
      expect(UI_TEXT.deaths[kind], `${kind} has a shipped name`).toBeTruthy();
      run.telemetry.lastHitSource = { phase: 'boss', kind, sourceId: 'boss-cast' };
      const death = buildReport(run, 'dev', UI_TEXT).deathSource!;
      expect(death, `${kind} is named in the report`).toContain(UI_TEXT.deaths[kind]!);
      expect(death, `a real ${kind} names the floor boss`).toContain(bossDef(run)!.name);
    }
    expect(UI_TEXT.deaths.elite_move).toBeTruthy();
  });

  it('calls an elite cut in the field phase an elite move, never the floor boss', () => {
    const run = fallen();
    for (const kind of BOSS_KINDS) {
      run.telemetry.lastHitSource = { phase: 'field', kind, sourceId: 'elite:3:cast' };
      const report = buildReport(run, 'dev', UI_TEXT);
      expect(report.deathSource, `${kind} from an elite uses the elite wording`).toBe(UI_TEXT.deaths.elite_move);
      expect(report.deathSource).not.toContain(bossDef(run)!.name);
      expect(report.deathSource).not.toContain('BOSS');
      expect(reportText(report)).toContain(`死亡来源：${UI_TEXT.deaths.elite_move}`);
    }
  });

  it('records a real stepRun elite-cut kill in the field phase and reports the elite', () => {
    const run = arena();
    run.player.hp = 20;
    run.player.shield = 0;
    run.player.safeFor = 0;
    queueHeroHit(run, 9999, 'boss_cut', 0, 'elite:1:w_volley');
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.phase, 'the hit ends the run through the real step loop').toBe('settlement');
    expect(run.telemetry.lastHitSource).toMatchObject({ phase: 'field', kind: 'boss_cut' });
    const report = buildReport(run, 'dev', UI_TEXT);
    expect(report.outcome).toBe('defeat');
    expect(report.deathSource).toBe(UI_TEXT.deaths.elite_move);
    expect(report.deathSource).not.toContain(bossDef(run)!.name);
    expect(reportText(report)).toContain(`死亡来源：${UI_TEXT.deaths.elite_move}`);
    expect(reportText(report)).not.toContain(bossDef(run)!.name);
  });

  it('drops the death source on a victory and marks a deliberate end', () => {
    const won = fallen();
    won.result = 'victory';
    const victory = buildReport(won, 'dev', UI_TEXT);
    expect(victory.outcome).toBe('victory');
    expect(victory.deathSource).toBeNull();
    expect(reportText(victory)).toContain('结果：胜利');
    expect(reportText(victory)).not.toContain('死亡来源');

    const ended = fallen();
    ended.result = null;
    const report = buildReport(ended, 'dev', UI_TEXT);
    expect(report.outcome).toBe('ended');
    expect(report.deathSource).toBeNull();
    expect(reportText(report)).toContain('结果：主动结束');
  });

  it('prints the performance paragraph only when the run was monitored', () => {
    const run = fallen();
    const perf = {
      startedAt: 75, recordedSeconds: 300, frames: 17475, averageFps: 58.25, worstFps: 41,
      hitches: 3, hitchMs: 30, longestGapMs: 120.4, estimatedHz: 60,
      minutes: [
        { minute: 0, fps: 57.5, lowestFps: 48, enemies: 320, layer: LAYERS[0]!.name, boss: false },
        { minute: 1, fps: 54, lowestFps: 0, enemies: 40, layer: LAYERS[0]!.name, boss: false },
      ],
      gpu: 'ANGLE (Intel, Intel(R) UHD Graphics)',
      canvas: { width: 1600, height: 900 },
    };
    const report = buildReport(run, 'dev', UI_TEXT, perf);
    expect(report.perf).toBe(perf);
    const text = reportText(report);
    for (const marker of [
      '性能（游戏内监测）：',
      '记录时长：05:00（从 01:15 起记录）',
      '平均帧数：58.3',
      '最差时段：41.0 帧',
      '明显卡顿（超过 30 毫秒）：3 次',
      '最长一次停顿：120.4 毫秒',
      '逐分钟：',
      `第 1 分钟：平均 57.5 帧，最低 48.0 帧，怪物 320，${LAYERS[0]!.name}，首领 否`,
      `第 2 分钟：平均 54.0 帧，最低 —（不足 1 秒），怪物 40，${LAYERS[0]!.name}，首领 否`,
      '环境：版本 dev，画面 1600×900，显卡 ANGLE (Intel, Intel(R) UHD Graphics)，估计刷新率 60 赫兹',
    ]) {
      expect(text, `${marker} is in the copied report`).toContain(marker);
    }
    expect(text).not.toContain('{');
    expect(reportText(buildReport(run, 'dev', UI_TEXT)), 'no paragraph without the monitor').not.toContain('性能（游戏内监测）');
  });

  it('formats durations as mm:ss', () => {
    expect(mmss(0)).toBe('00:00');
    expect(mmss(192)).toBe('03:12');
    expect(mmss(3599)).toBe('59:59');
    expect(mmss(-4)).toBe('00:00');
  });

  it('turns the real purse left at the end into score, printed with its source', () => {
    const run = arena();
    run.gold = 1234;
    run.player.hp = 10;
    run.player.shield = 0;
    run.player.safeFor = 0;
    queueHeroHit(run, 9999, 'enemy_contact', 0);
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.phase, 'the hit ends the run through the real step loop').toBe('settlement');

    const report = buildReport(run, 'dev', UI_TEXT);
    expect(report.gold).toBe(run.gold);
    expect(report.score).toBe(Math.round(run.gold * SETTLEMENT_TUNING.scorePerGold));
    const line = reportText(report).split('\n').find(text => text.startsWith('结余金币'));
    expect(line, 'the copied report carries the carried gold').toBeDefined();
    expect(line).toContain(`${new Intl.NumberFormat('en-US').format(run.gold)} 金`);
    expect(line).toContain(`折合 ${new Intl.NumberFormat('en-US').format(report.score)} 分`);
    expect(line).toContain(`1 金 = ${SETTLEMENT_TUNING.scorePerGold} 分`);
  });

  it('says nothing about gold when the purse is empty', () => {
    const report = buildReport(fallen(), 'dev', UI_TEXT);
    expect(report.gold).toBe(0);
    expect(report.score).toBe(0);
    expect(reportText(report)).not.toContain('结余金币');
  });
});
