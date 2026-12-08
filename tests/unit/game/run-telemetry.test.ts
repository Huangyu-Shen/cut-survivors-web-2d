// Plan U7/KTD8: the run keeps its seed for the report, and each field floor records
// when its own spawn curve has ended (frenzied), written only in the record phase.
import { describe, expect, it } from 'vitest';
import { CHARACTERS, LAYERS, XP_CURVE } from '../../../src/content';
import { createRun, isFrenzied, stepRun, type Run } from '../../../src/game';
import { rageMultipliers } from '../../../src/game/layers/spawner';

const ZERO = { x: 0, y: 0 };
const FIRST = LAYERS[0]!;
const CURVE_END = FIRST.curve[FIRST.curve.length - 1]![0];

function start(): Run {
  return createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 91, xpCurve: XP_CURVE });
}

describe('run telemetry (U7/KTD8)', () => {
  it('keeps the seed it was created with', () => {
    const run = start();
    expect(run.seed).toBe(91);
    const again = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 92, xpCurve: XP_CURVE });
    expect(again.seed).toBe(92);
    expect(again.rng).not.toBe(run.rng);
  });

  it('marks the field floor frenzied only once the real stepRun passes the spawn curve', () => {
    const run = start();
    run.clock.elapsed = CURVE_END - 1;
    stepRun(run, ZERO, 1 / 60);
    expect(Boolean(run.telemetry.layerStats[0]!.frenzied)).toBe(false);
    run.clock.elapsed = CURVE_END;
    stepRun(run, ZERO, 1 / 60);
    expect(run.telemetry.layerStats[0]!.frenzied).toBe(true);
  });

  it('keeps each floor its own record and never back-fills from the previous floor', () => {
    const run = start();
    run.clock.elapsed = CURVE_END;
    stepRun(run, ZERO, 1 / 60);
    expect(run.telemetry.layerStats[0]!.frenzied).toBe(true);

    run.layerIndex = 1;
    run.layerStart = run.clock.elapsed;
    run.telemetry.layerStats.push({ layerIndex: 1, enteredAt: run.clock.elapsed });
    stepRun(run, ZERO, 1 / 60);
    expect(Boolean(run.telemetry.layerStats[1]!.frenzied)).toBe(false);
    expect(run.telemetry.layerStats[0]!.frenzied).toBe(true);
  });

  it('does not set frenzied while the floor is in its boss phase', () => {
    const run = start();
    run.phase = 'boss';
    run.clock.elapsed = CURVE_END + 10;
    stepRun(run, ZERO, 1 / 60);
    expect(Boolean(run.telemetry.layerStats[0]!.frenzied)).toBe(false);
  });

  it('shares one boundary with the spawner rage multipliers', () => {
    expect(isFrenzied(FIRST, CURVE_END - 0.001)).toBe(false);
    expect(isFrenzied(FIRST, CURVE_END)).toBe(true);
    // At the boundary rage has just begun: zero elapsed means no boosted spawn count yet.
    expect(rageMultipliers(FIRST, CURVE_END).targetCount).toBe(rageMultipliers(FIRST, CURVE_END - 1).targetCount);
  });
});
