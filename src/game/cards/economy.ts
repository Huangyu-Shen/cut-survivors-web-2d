import type { Behaviour } from './behaviour';

/**
 * Economy card: turns kills, standing still, moving or elapsed time into gold.
 * The rule is chosen from the row's own fields, never from the card id:
 *  - killInterval            → every killInterval kills pay a random [minGold, maxGold]
 *  - goldPerSec + moveThreshold → goldPerSec while still (whenStill) or moving (whenMoving)
 *  - goldAmount + goldInterval  → goldAmount every goldInterval seconds
 * Fractional gold and kill remainders carry in CardState so nothing is lost; only whole
 * gold leaves the card. The run applies the gold bonus once when it grants (plan U16/KTD9).
 * Serves R11.
 */
export const economy = (): Behaviour => (state, row, world, dt) => {
  // Kill-based: settle every full kill interval, keep the remainder for the next step.
  if (row.killInterval !== undefined) {
    state.killCarry = (state.killCarry ?? 0) + world.lastKills();
    while (state.killCarry >= row.killInterval) {
      state.killCarry -= row.killInterval;
      const min = row.minGold!, max = row.maxGold!;
      world.grantGold(Math.min(max, Math.floor(world.rng() * (max - min + 1)) + min));
    }
    return;
  }
  // Speed-based: the still row pays below the threshold, the moving row at or above it.
  if (row.goldPerSec !== undefined && row.moveThreshold !== undefined) {
    const moving = world.heroSpeed() >= row.moveThreshold;
    const wantsMoving = (row.whenMoving ?? 0) > 0;
    const wantsStill = (row.whenStill ?? 0) > 0;
    if ((wantsMoving && moving) || (wantsStill && !moving)) {
      state.goldCarry = (state.goldCarry ?? 0) + row.goldPerSec * dt;
      const whole = Math.floor(state.goldCarry);
      if (whole > 0) {
        state.goldCarry -= whole;
        world.grantGold(whole);
      }
    }
    return;
  }
  // Timer-based: the first payout lands one full interval after the card joins the loadout.
  if (row.goldAmount !== undefined && row.goldInterval !== undefined) {
    state.clock = (state.clock ?? 0) + dt;
    while (state.clock >= row.goldInterval) {
      state.clock -= row.goldInterval;
      world.grantGold(row.goldAmount);
    }
  }
};
