// Shared sweep definition for the six playable schools. The `functional` file
// is a utility pool, not a stance school (a utility card pool is assigned to the
// main school), so the six-school matrix mirrors the stance schools.
import type { BotReport } from './bot';
import { playRun } from './bot';
import { SCHOOL_SEEDS } from './policy';
import { writePart } from './report';

/** The six schools a run can be built around. */
export const PLAY_SCHOOLS = ['precision', 'barrage', 'melee', 'element', 'summon', 'guard'] as const;

/** The two stances under test. */
export const STANCES = ['sword-precision', 'sword-barrage'] as const;

/** One fixed seed offset per school so sub-school rolls differ across the matrix. */
function seedOffset(school: string): number {
  return PLAY_SCHOOLS.indexOf(school as (typeof PLAY_SCHOOLS)[number]) * 10;
}

/** Plays one school's matrix slice and writes its part. */
export function sweepSchool(school: (typeof PLAY_SCHOOLS)[number]): BotReport[] {
  const runs = STANCES.flatMap(stance =>
    SCHOOL_SEEDS.map(seed => playRun({ seed: seed + seedOffset(school), character: stance, mainSchool: school })));
  writePart(`school-${school}`, runs);
  return runs;
}
