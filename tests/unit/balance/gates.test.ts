// U1: the balance gates are pure, so their boundaries can be pinned without a
// simulation. A gate that cannot be tested on synthetic runs is a gate nobody
// understands.
import { describe, expect, it } from 'vitest';
import {
  GATE_BOUNDS, gateBosses, gateCards, gateCuts, gateDeterminism, gateEconomy, gateRunLength,
  gateStanceBalance, gateStationary, mean, percentile, strictlyIncreasing, type CardGateRow, type RunSummary,
} from '../../../tests/balance/gates';
import { pressureRows } from '../../../tests/balance/report';

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    stance: 'sword-precision', mainSchool: 'precision', result: 'victory', t: 1300, diedFloor: null, diedPhase: null, frenzied: true,
    bossFights: [], merchant: { arrivals: 3, purchases: 3, refreshes: 0, heals: 0, goldSpent: 180, visitIncome: [40, 100] },
    goldAtLayerEnd: [100, 200], gold: 150, cuts: 4, cutEvents: 4, bossMaxStepLoss: 0.2,
    ...overrides,
  };
}

function fight(boss: string, seconds: number, cleared = true) {
  return { boss, seconds, cleared };
}

describe('statistics helpers', () => {
  it('percentile interpolates and clamps', () => {
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([10], 0.9)).toBe(10);
    expect(percentile([3, 1, 2], 0)).toBe(1);
    expect(percentile([3, 1, 2], 1)).toBe(3);
  });

  it('strictlyIncreasing rejects equal steps', () => {
    expect(strictlyIncreasing([20, 30, 40])).toBe(true);
    expect(strictlyIncreasing([20, 20, 40])).toBe(false);
    expect(strictlyIncreasing([20])).toBe(true);
  });

  it('mean of an empty list is NaN', () => expect(Number.isNaN(mean([]))).toBe(true));
});

describe('G1 stationary', () => {
  it('passes when every stance dies on floor 1 inside the time cap', () => {
    const runs = [run({ result: 'defeat', diedFloor: 1, t: 90 }), run({ result: 'defeat', diedFloor: 1, t: 160 })];
    expect(gateStationary(runs).pass).toBe(true);
  });

  it('fails on a survivor, a deeper death, or a slow death', () => {
    expect(gateStationary([run({ result: 'timeout', diedFloor: null })]).pass).toBe(false);
    expect(gateStationary([run({ result: 'defeat', diedFloor: 2, t: 90 })]).pass).toBe(false);
    expect(gateStationary([run({ result: 'defeat', diedFloor: 1, t: GATE_BOUNDS.stationarySecondsMax + 1 })]).pass).toBe(false);
  });
});

describe('G2 stance balance', () => {
  const good = [
    ...Array.from({ length: 8 }, () => run({ stance: 'sword-precision' })),
    ...Array.from({ length: 4 }, () => run({ stance: 'sword-precision', result: 'defeat', diedFloor: 3, t: 1300 })),
    ...Array.from({ length: 7 }, () => run({ stance: 'sword-barrage' })),
    ...Array.from({ length: 5 }, () => run({ stance: 'sword-barrage', result: 'defeat', diedFloor: 3, t: 1400 })),
  ];

  // The original-flavour end: beatable sometimes (2 of 6) and still losing sometimes.
  const push = [
    ...Array.from({ length: 2 }, () => run()),
    ...Array.from({ length: 4 }, () => run({ result: 'defeat', diedFloor: 3, t: 1300 })),
  ];

  it('passes near-identical healthy win rates with late losses and a push end that can be beaten', () => {
    expect(gateStanceBalance(good, push).pass).toBe(true);
  });

  it('fails when the push end cannot be beaten, is always beaten, or was not measured', () => {
    const never = push.map(r => ({ ...r, result: 'defeat' as const, diedFloor: 3 }));
    const always = push.map(r => ({ ...r, result: 'victory' as const, diedFloor: null }));
    expect(gateStanceBalance(good, never).pass, 'no win on the push end').toBe(false);
    expect(gateStanceBalance(good, always).pass, 'no loss on the push end').toBe(false);
    expect(gateStanceBalance(good, []).pass, 'push end missing').toBe(false);
    expect(GATE_BOUNDS.pushWinFloor).toBeGreaterThan(0);
  });

  it('fails when the easing end has no wins even though the push end is fine', () => {
    const noWins = good.map(r => ({ ...r, result: 'defeat' as const, diedFloor: 3 }));
    expect(gateStanceBalance(noWins, push).pass).toBe(false);
  });

  it('fails when one stance wins too often, the gap is wide, or losses are early', () => {
    const tooHot = good.map(r => r.stance === 'sword-precision' ? { ...r, result: 'victory' as const, diedFloor: null } : r);
    expect(gateStanceBalance(tooHot, push).pass).toBe(false);
    const early = good.map(r => ({ ...r, result: 'defeat' as const, diedFloor: 1, frenzied: false }));
    expect(gateStanceBalance(early, push).pass).toBe(false);
  });

  it('fails when one main school wins under half its matrix', () => {
    const schools = ['precision', 'barrage', 'melee', 'element', 'summon', 'guard'];
    const spread = good.map((r, i) => ({ ...r, mainSchool: schools[i % schools.length]! }));
    expect(gateStanceBalance(spread, push).pass, '50% is the floor, not a failure').toBe(true);
    // The two summon wins in the spread sit at these indexes; flipping both
    // takes summon to 0/4 while every stance and the other schools stay healthy.
    const hurt = spread.map((r, i) => i === 4 || i === 16
      ? { ...r, result: 'defeat' as const, diedFloor: 3 } : r);
    expect(gateStanceBalance(hurt, push).pass).toBe(false);
  });
});

describe('G3 bosses', () => {
  const fights = [
    fight('hunter', 70), fight('hunter', 80), fight('hunter', 95),
    fight('prism', 65), fight('prism', 75),
    fight('core', 85), fight('core', 88),
  ];

  it('passes three bosses inside the window, including a 10s god-roll melt and a 50s median', () => {
    expect(gateBosses([run({ bossFights: [...fights, fight('core', 10)] })]).pass).toBe(true);
    const atFloor = [
      fight('hunter', 50), fight('prism', 50), fight('core', 50),
    ];
    expect(gateBosses([run({ bossFights: atFloor })]).pass).toBe(true);
  });

  it('fails a missing boss, a sub-50s median, a sub-10s kill, and a one-step burst', () => {
    expect(gateBosses([run({ bossFights: fights.filter(f => f.boss !== 'core') })]).pass).toBe(false);
    const belowFloor = [
      fight('hunter', 49), fight('prism', 65), fight('core', 70),
    ];
    expect(gateBosses([run({ bossFights: belowFloor })]).pass).toBe(false);
    expect(gateBosses([run({ bossFights: [...fights, fight('core', 9)] })]).pass).toBe(false);
    expect(gateBosses([run({ bossFights: fights, bossMaxStepLoss: 0.6 })]).pass).toBe(false);
  });

  it('ignores uncleared fights', () => {
    const withDefeat = [run({ bossFights: [...fights, fight('core', 5, false)] })];
    expect(gateBosses(withDefeat).pass).toBe(true);
  });
});

describe('G4 run length', () => {
  it('passes the 20-25 minute centre', () => {
    const wins = [1250, 1300, 1350, 1400, 1450].map(t => run({ t }));
    expect(gateRunLength(wins).pass).toBe(true);
  });

  it('fails without wins, or with a too-short/too-long spread', () => {
    expect(gateRunLength([run({ result: 'defeat', t: 900 })]).pass).toBe(false);
    expect(gateRunLength([run({ t: 900 })]).pass).toBe(false);
    expect(gateRunLength([run({ t: 2000 })]).pass).toBe(false);
  });
});

describe('G5 economy', () => {
  it('passes rising prices, bounded buys, a stocked stall and early buying power', () => {
    expect(gateEconomy([run()], [20, 30, 40, 55], 40, 26).pass).toBe(true);
  });

  it('fails a flat refresh table, shelf sweeping or a stall that runs dry', () => {
    expect(gateEconomy([run()], [20, 20, 40], 40, 26).pass).toBe(false);
    expect(gateEconomy([run({ merchant: { arrivals: 1, purchases: 3, refreshes: 0, heals: 0, goldSpent: 200, visitIncome: [40, 100] } })], [20, 30, 40], 40, 26).pass).toBe(false);
    expect(gateEconomy([run({ merchant: { arrivals: 5, purchases: 5, refreshes: 0, heals: 0, goldSpent: 200, soldOut: 1, visitIncome: [40, 100] } })], [20, 30, 40], 40, 26).pass).toBe(false);
  });

  it('needs ≥80% of runs to afford the plan by their first two visits (KTD9)', () => {
    const rich = run({ merchant: { arrivals: 2, purchases: 2, refreshes: 0, heals: 0, goldSpent: 66, visitIncome: [30, 90] } });
    const broke = run({ merchant: { arrivals: 2, purchases: 0, refreshes: 0, heals: 0, goldSpent: 0, visitIncome: [10, 20] } });
    // Four of five clear the floor: exactly earlyBuyShareMin.
    expect(gateEconomy([rich, rich, rich, rich, broke], [20, 30, 40, 55], 40, 26).pass).toBe(true);
    expect(gateEconomy([rich, rich, rich, broke, broke], [20, 30, 40, 55], 40, 26).pass).toBe(false);
  });

  it('counts runs without recorded visit income as failures, never as skips (KTD9)', () => {
    const silent = run({ merchant: { arrivals: 0, purchases: 0, refreshes: 0, heals: 0, goldSpent: 0, visitIncome: [] } });
    expect(gateEconomy([silent], [20, 30, 40, 55], 40, 26).pass).toBe(false);
    // One entry only: visit 2 is still missing and drags its share down.
    const oneVisit = run({ merchant: { arrivals: 1, purchases: 1, refreshes: 0, heals: 0, goldSpent: 26, visitIncome: [30] } });
    expect(gateEconomy([oneVisit], [20, 30, 40, 55], 40, 26).pass).toBe(false);
  });
});

describe('G6 cuts', () => {
  it('passes used scissors with no win-rate retreat and matching telemetry', () => {
    const cut = [run({ cuts: 6, cutEvents: 6 }), run({ cuts: 5, cutEvents: 5 })];
    const never = [run({ cuts: 0, cutEvents: 0, result: 'defeat', diedFloor: 2 })];
    expect(gateCuts(cut, never).pass).toBe(true);
  });

  it('fails when cutting is unused, miscounted, or a trap', () => {
    expect(gateCuts([run({ cuts: 1, cutEvents: 1 })], [run()]).pass).toBe(false);
    expect(gateCuts([run({ cuts: 6, cutEvents: 5 })], [run()]).pass).toBe(false);
    const trap = [run({ result: 'defeat', diedFloor: 2, cuts: 6, cutEvents: 6 })];
    const never = [run({ result: 'victory' })];
    expect(gateCuts(trap, never).pass).toBe(false);
  });
});

describe('G7 cards', () => {
  const card = (id: string, values: number[], extra: Partial<CardGateRow> = {}): CardGateRow => ({
    id, school: 'precision', slot: 'attack', values, dominance: values.map(() => 1), exempted: null, ...extra,
  });

  it('passes a healthy roster', () => {
    const rows = [card('a', [10, 12, 15, 18, 22]), card('b', [8, 9, 11, 13, 15], { dominance: [1, 1.2, 1, 1, 1] })];
    expect(gateCards(rows, 2).pass).toBe(true);
  });

  it('fails zero output, dominance, shrinking growth and a missing card', () => {
    expect(gateCards([card('a', [0, 0, 0, 0, 0])], 1).pass).toBe(false);
    expect(gateCards([card('a', [10, 10, 10, 10, 10], { dominance: [1, 1, 1, 1, 3] })], 1).pass).toBe(false);
    expect(gateCards([card('a', [10, 9, 8, 7, 6])], 1).pass).toBe(false);
    expect(gateCards([card('a', [1, 2, 3, 4, 5])], 2).pass).toBe(false);
  });

  it('audits supports on their net delta, not the starting weapon', () => {
    const support = (id: string, values: number[]): CardGateRow =>
      card(id, values, { slot: 'support', dominance: values.map(() => 1) });
    expect(gateCards([support('s1', [2, 4, 6, 8, 10])], 1).pass).toBe(true);
    expect(gateCards([support('s1', [0, 0, 0, 0, 0])], 1).pass).toBe(false);
    expect(gateCards([support('s1', [10, 9, 8, 7, 6])], 1).pass).toBe(false);
  });

  it('fails an exemption table past its cap', () => {
    const rows = Array.from({ length: GATE_BOUNDS.exemptionsMax + 1 }, (_, i) =>
      card(`x${i}`, [5, 5, 5, 5, 5], { slot: 'support', exempted: 'conditional' }));
    expect(gateCards(rows, rows.length).pass).toBe(false);
  });
});

describe('G7 card floors', () => {
  const row = (extra: Partial<CardGateRow>): CardGateRow => ({
    id: 'c', school: 'melee', slot: 'attack', values: [10, 20, 30, 40, 50],
    dominance: [1, 1, 1, 1, 1], exempted: null, ...extra,
  });
  const passes = (extra: Partial<CardGateRow>) => gateCards([row(extra)], 1).pass;

  it('fails an attack under the floor at level 1, 3 or 5 only', () => {
    for (const level of GATE_BOUNDS.strengthLevels) {
      const strength = [1, 1, 1, 1, 1];
      strength[level - 1] = GATE_BOUNDS.strengthMin - 0.01;
      expect(passes({ strength })).toBe(false);
    }
    expect(passes({ strength: [1, 0.1, 1, 0.1, 1] })).toBe(true);
  });

  it('keeps an attack that only fires outside the single window', () => {
    expect(passes({ values: [0, 0, 0, 0, 0], strength: [1, 1, 1, 1, 1] })).toBe(true);
    expect(passes({ values: [0, 0, 0, 0, 0], strength: [0, 0, 0, 0, 0] })).toBe(false);
  });

  it('fails a support whose level 5 pays no more than level 1', () => {
    expect(passes({ slot: 'support', values: [5, 6, 7, 8, 5] })).toBe(false);
  });

  it('fails a summon that barely grows over its first three levels', () => {
    expect(passes({ school: 'summon', values: [10, 11, 20, 30, 40] })).toBe(false);
    expect(passes({ school: 'summon', values: [10, 12, 14, 30, 40] })).toBe(true);
  });
});

describe('G8 determinism', () => {
  it('compares structure, not identity', () => {
    expect(gateDeterminism({ a: [1, 2] }, { a: [1, 2] }).pass).toBe(true);
    expect(gateDeterminism({ a: [1, 2] }, { a: [1, 3] }).pass).toBe(false);
  });
});

describe('pressure shape (observation)', () => {
  const rec = (floor: number, thirds: [number, number, number]) => ({ floor, thirds });
  it('calls a floor tight-then-loose when the front third hurts most and the last third is tighter than the middle', () => {
    const rows = pressureRows([{ fieldDamageThirds: [rec(1, [0.5, 0.2, 0.4])] } as never, { fieldDamageThirds: [rec(1, [0.7, 0.2, 0.6])] } as never]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.front).toBeCloseTo(0.6);
    expect(rows[0]!.tightThenLoose).toBe(true);
  });
  it('says no for a floor that only gets harder, and skips floors nobody reached', () => {
    const rows = pressureRows([{ fieldDamageThirds: [rec(2, [0.1, 0.2, 0.5])] } as never]);
    expect(rows.map(r => [r.floor, r.tightThenLoose])).toEqual([[2, false]]);
  });
});
