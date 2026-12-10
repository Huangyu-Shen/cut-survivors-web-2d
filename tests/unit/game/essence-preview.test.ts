// Plan U4/KTD5: the cut confirm may only promise essence that the real cut then
// grants. Each school is checked by previewing, cutting with the normal tuning and
// comparing the run's actual attribute delta, including the shared caps and the
// functional→main-school merge.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES,
  ESSENCE_TUNING, LAYERS, LOOT, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, currentBonuses, essencePreview, sealUnownedCard, type Run } from '../../../src/game';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;
const STAT: Readonly<Record<string, string>> = {
  precision: 'critChance', barrage: 'cooldown', melee: 'radius', element: 'duration', summon: 'damage', guard: 'armor',
};
const SAMPLE: Readonly<Record<string, string>> = {
  precision: 'w_homing', barrage: 'w_volley', melee: 'w_sweep', element: 'w_gas', summon: 'w_drone', guard: 'p_armor',
};

function arena(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, essenceTuning: ESSENCE_TUNING, debuffTuning: DEBUFF_TUNING,
  });
  run.cardStates.length = 0;
  return run;
}

function statValue(run: Run, stat: string): number {
  const bonus = currentBonuses(run);
  switch (stat) {
    case 'critChance': return bonus.critChance;
    case 'cooldown': return bonus.cooldown;
    case 'radius': return bonus.radius;
    case 'duration': return bonus.durationBonus;
    case 'damage': return bonus.damage;
    case 'armor': return run.player.armor;
    default: throw new Error(`unknown stat ${stat}`);
  }
}

describe('essence preview (U4/KTD5)', () => {
  it('matches the real attribute delta of a cut in every school', () => {
    for (const school of Object.keys(STAT)) {
      const run = arena();
      const card = CARD(SAMPLE[school]!);
      const preview = essencePreview(run, card.school, CUT_TUNING.unownedEssence);
      expect(preview.school).toBe(school);
      expect(preview.stat).toBe(STAT[school]);
      const before = statValue(run, preview.stat);
      sealUnownedCard(run, card, CUT_TUNING);
      const delta = statValue(run, preview.stat) - before;
      expect(delta, school).toBeCloseTo(preview.effective, 9);
      expect(preview.gain).toBeGreaterThan(0);
      expect(preview.effective).toBeGreaterThan(0);
    }
  });

  it('maps a functional card onto the character main school before previewing', () => {
    const run = arena();
    const preview = essencePreview(run, 'functional', CUT_TUNING.unownedEssence);
    expect(preview.school).toBe(run.character.school);
    expect(preview.stat).toBe('critChance');
    const before = currentBonuses(run).critChance;
    sealUnownedCard(run, CARD('p_might'), CUT_TUNING);
    expect(currentBonuses(run).critChance - before).toBeCloseTo(preview.effective, 9);
  });

  it('caps the effective cooldown gain exactly like the shared cooldown cap', () => {
    const run = arena();
    run.essence.barrage = 19.5;
    const cap = run.bulletTuning!.cooldownCap;
    const before = currentBonuses(run).cooldown;
    expect(before).toBeLessThan(cap);
    const preview = essencePreview(run, 'barrage', CUT_TUNING.unownedEssence);
    sealUnownedCard(run, CARD(SAMPLE.barrage!), CUT_TUNING);
    expect(currentBonuses(run).cooldown).toBe(cap);
    expect(currentBonuses(run).cooldown - before).toBeCloseTo(preview.effective, 9);
    expect(preview.effective).toBeLessThan(preview.gain);
  });

  it('caps the effective crit gain at full crit chance', () => {
    const run = arena();
    run.essence.precision = 45;
    const before = currentBonuses(run).critChance;
    const preview = essencePreview(run, 'precision', CUT_TUNING.unownedEssence);
    sealUnownedCard(run, CARD(SAMPLE.precision!), CUT_TUNING);
    expect(currentBonuses(run).critChance).toBe(1);
    expect(currentBonuses(run).critChance - before).toBeCloseTo(preview.effective, 9);
    expect(preview.effective).toBeLessThan(preview.gain);
  });
});
