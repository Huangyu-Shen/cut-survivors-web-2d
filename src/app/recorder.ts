// The run's record over time (plan 0.1.6 U1/KTD1): one point every few game
// seconds, an event when something happens, and two maps of the field. It only
// reads the run — most events are the difference between one step and the next —
// so recording can never change how a run plays.
import type { RunLogLooks } from '../content';
import { damageBreakdown, type Run } from '../game';
import type { PerfSlice } from './perf';

/** One point of the record. */
export interface RunPoint {
  /** Game seconds. */
  t: number;
  hp: number;
  shield: number;
  level: number;
  gold: number;
  /** Gold gained and spent since the run began. */
  earned: number;
  spent: number;
  kills: number;
  enemies: number;
  /** One-based floor. */
  floor: number;
  boss: boolean;
  bossHp: number;
  /** Effective damage by source key, since the run began. */
  dealt: Record<string, number>;
  /** HP lost by hit kind, since the run began. */
  taken: Record<string, number>;
  /** Frames since the previous point; null when none were counted. */
  perf: PerfSlice | null;
}

export interface RunEvent {
  t: number;
  /** Real seconds since the run began, so pauses show. */
  wall: number;
  type: string;
  detail: string;
}

/** Totals by world cell, keyed "column:row"; only visited cells exist. */
export type HeatCells = Record<string, number>;

export interface RunRecord {
  points: RunPoint[];
  events: RunEvent[];
  /** Seconds the hero spent in each cell. */
  dwell: HeatCells;
  /** HP lost in each cell. */
  hits: HeatCells;
}

export interface Recorder {
  /** Call after every fixed step, and once more when the run ends. */
  observe(run: Run, dt: number, takePerf: () => PerfSlice | null): void;
  /** Records something only the interface knows: offers, purchases, pauses. */
  note(run: Run, type: string, detail?: string): void;
  /** Adds a point for this instant, so the record ends where the run did. */
  close(run: Run, takePerf: () => PerfSlice | null): void;
  readonly record: RunRecord;
  /** The record with this instant added, for a page opened between two points. */
  upTo(run: Run): RunRecord;
}

interface Seen {
  level: number;
  cuts: number;
  rewards: number;
  revives: number;
  floor: number;
  gold: number;
  taken: number;
  merchant: boolean;
  frenzied: boolean;
  elites: Set<object>;
  summoned: boolean;
  cleared: boolean;
  cards: Map<string, number>;
  result: string;
}

/** @example const recorder = createRecorder(RUN_LOG, () => clock.now()); */
export function createRecorder(config: RunLogLooks, now: () => number): Recorder {
  const record: RunRecord = { points: [], events: [], dwell: {}, hits: {} };
  const began = now();
  let nextPoint = 0;
  let earned = 0, spent = 0;
  let seen: Seen | null = null;

  function note(run: Run, type: string, detail = ''): void {
    record.events.push({ t: run.t, wall: now() - began, type, detail });
  }

  function look(run: Run): Seen {
    const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
    return {
      level: run.level,
      cuts: run.telemetry.cutsHistory.length,
      rewards: run.eliteRewards ?? 0,
      revives: run.revivesUsed,
      floor: run.layerIndex,
      gold: run.gold,
      taken: run.telemetry.damageTaken,
      merchant: run.merchant.phase === 'present',
      frenzied: stat?.frenzied === true,
      elites: new Set(run.enemies.enemies.filter(enemy => enemy.elite !== undefined)),
      summoned: stat?.bossSummonedAt !== undefined,
      cleared: stat?.bossClearedAt !== undefined,
      cards: new Map(run.cardStates.map(state => [state.card.id, state.level + 1])),
      result: run.result ?? '',
    };
  }

  /** Writes one event for every difference since the last look. */
  function diff(run: Run): void {
    const next = look(run);
    const last = seen;
    seen = next;
    if (!last) return;
    if (next.gold > last.gold) earned += next.gold - last.gold;
    else spent += last.gold - next.gold;
    const floorName = (index: number): string => run.layers[index]?.name ?? `第 ${index + 1} 层`;
    if (next.floor !== last.floor) note(run, '进入下一层', floorName(next.floor));
    const sameFloor = next.floor === last.floor;
    if (next.summoned && !(sameFloor && last.summoned)) note(run, '首领出现', floorName(next.floor));
    // The step that fells a BOSS may also move on a floor, so ask the old floor's record.
    const old = run.telemetry.layerStats.find(s => s.layerIndex === last.floor);
    if (old?.bossClearedAt !== undefined && !last.cleared) note(run, '首领倒下', floorName(last.floor));
    if (next.frenzied && !(sameFloor && last.frenzied)) note(run, '狂暴开始', floorName(next.floor));
    if (next.level > last.level) note(run, '升级', `Lv${next.level}`);
    for (const cut of run.telemetry.cutsHistory.slice(last.cuts)) {
      const card = run.boss.cards.find(c => c.id === cut.cardId);
      note(run, '剪卡', `${card?.name ?? cut.cardId}${cut.owned ? '（自己的）' : '（没拿过的）'}`);
    }
    for (const state of run.cardStates) {
      const level = state.level + 1;
      if (last.cards.get(state.card.id) !== level) note(run, '拿到卡', `${state.card.name} Lv${level}`);
    }
    for (const elite of next.elites) {
      if (!last.elites.has(elite)) note(run, '精英出现');
    }
    if (next.rewards > last.rewards) note(run, '击杀精英');
    if (next.revives > last.revives) note(run, '复活');
    if (next.merchant && !last.merchant) note(run, '商人到场');
    if (next.result !== last.result && next.result === 'defeat') note(run, '死亡');
    if (next.result !== last.result && next.result === 'victory') note(run, '胜利');
  }

  const cell = (run: Run): string => `${Math.floor(run.player.x / config.heat_cell)}:${Math.floor(run.player.y / config.heat_cell)}`;
  const add = (cells: HeatCells, key: string, value: number): void => { cells[key] = (cells[key] ?? 0) + value; };

  function pointAt(run: Run, perf: PerfSlice | null): RunPoint {
    const boss = run.enemies.enemies.find(enemy => enemy.boss === true);
    return {
      t: run.t,
      hp: run.player.hp,
      shield: run.player.shield,
      level: run.level,
      gold: run.gold,
      earned,
      spent,
      kills: run.kills,
      enemies: run.enemies.enemies.length,
      floor: run.layerIndex + 1,
      boss: run.phase === 'boss',
      bossHp: boss ? Math.max(0, boss.hp) : 0,
      dealt: Object.fromEntries(damageBreakdown(run).rows.map(row => [row.key, row.effective])),
      taken: { ...run.telemetry.damageByKind },
      perf,
    };
  }

  const point = (run: Run, takePerf: () => PerfSlice | null): void => { record.points.push(pointAt(run, takePerf())); };

  return {
    record,
    note,
    upTo(run) {
      const last = record.points[record.points.length - 1];
      return last && run.t <= last.t ? record : { ...record, points: [...record.points, pointAt(run, null)] };
    },
    observe(run, dt, takePerf) {
      const before = seen;
      diff(run);
      // A frozen step changes nothing on the field and adds no time to it.
      if (!run.clock.paused && dt > 0) {
        add(record.dwell, cell(run), dt);
        const lost = before ? run.telemetry.damageTaken - before.taken : 0;
        if (lost > 0) add(record.hits, cell(run), lost);
      }
      if (run.t >= nextPoint) {
        point(run, takePerf);
        nextPoint = (Math.floor(run.t / config.interval_seconds) + 1) * config.interval_seconds;
      }
    },
    close(run, takePerf) {
      diff(run);
      const last = record.points[record.points.length - 1];
      if (!last || run.t > last.t) point(run, takePerf);
    },
  };
}
