// Static guard (plan U1, KTD4): ensures removed hardcoded gameplay constants do not creep back into src/game/.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const GAME_DIR = 'src/game';
const BANNED_CONSTANTS = [
  'INVULN_TIME',
  'HERO_RADIUS',
  'ABUNDANCE',
  'CUTS_PER_LAYER',
  'ELITE_MOVE_SCALE',
  'CARD_BASE_PRICE_NEW',
  'CARD_BASE_PRICE_UPGRADE',
  'HEAL_BASE_PRICE',
  'MERCHANT_ANNOUNCE_LEAD',
  'MERCHANT_PRESENT_DURATION',
  'MERCHANT_PURCHASE_PREMIUM',
  'const SPREAD',
];

function walkTs(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkTs(full));
    else if (full.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('no hardcoded gameplay constants in src/game/', () => {
  it('contains none of the retired hardcoded gameplay constants', () => {
    const violations: string[] = [];
    for (const file of walkTs(GAME_DIR)) {
      const text = readFileSync(file, 'utf8');
      for (const symbol of BANNED_CONSTANTS) {
        if (text.includes(symbol)) violations.push(`${relative('.', file)}: ${symbol}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps stance trait numbers in data, not in posture.ts (Area E U5)', () => {
    const text = readFileSync('src/game/cards/posture.ts', 'utf8');
    const banned = ['-500', "'elite'", "'ranged'", "'boss'", 'streak >= 3', 'extraShots + 1']
      .filter(token => text.includes(token));
    expect(banned).toEqual([]);
    // The tuning must be read, not shadowed by a local fallback.
    expect(text).toContain('tuning.threatKinds');
    expect(text).toContain('tuning.streak');
  });
});
