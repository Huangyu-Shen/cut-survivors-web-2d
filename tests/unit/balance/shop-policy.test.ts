// B4 hard guard: a rich purse must walk the refresh ladder and must keep
// refreshing after the buy budget is spent. The old `usefulLeft` check only
// looked at the shelf, so a full budget never triggered a refresh.
import { describe, expect, it } from 'vitest';
import { REFRESH_PRICES, characterById } from '../../../src/content';
import { createRun } from '../../../src/game';
import { buildRunConfig } from '../../../src/app/run-config';
import { shopVisit, type MerchantRecord } from '../../balance/bot';
import { NEVER_SHOP, SMART_SHOP } from '../../balance/policy';

function richRun() {
  const run = createRun({ character: characterById('sword-precision'), ...buildRunConfig(1) });
  run.gold = 5000;
  return run;
}

function record(): MerchantRecord {
  return { arrivals: 0, purchases: 0, refreshes: 0, heals: 0, goldSpent: 0, visitIncome: [], soldOut: 0 };
}

describe('balance bot shop policy', () => {
  it('walks the refresh ladder up with a deep purse', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'precision', { ...SMART_SHOP, maxBuys: 0, maxHeals: 0, refreshReserve: 0 }, bought);
    expect(bought.refreshes).toBe(3);
    expect(run.merchant.refreshCount).toBe(3);
    expect(bought.goldSpent).toBe(REFRESH_PRICES[0]! + REFRESH_PRICES[1]! + REFRESH_PRICES[2]!);
  });

  it('keeps refreshing after filling the buy budget', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'precision', SMART_SHOP, bought);
    expect(bought.purchases).toBeGreaterThan(0);
    expect(bought.refreshes).toBe(3);
    expect(run.merchant.refreshCount).toBe(3);
  });

  it('does nothing when the policy allows nothing', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'precision', NEVER_SHOP, bought);
    expect(bought).toEqual({ arrivals: 0, purchases: 0, refreshes: 0, heals: 0, goldSpent: 0, visitIncome: [], soldOut: 0 });
  });
});
