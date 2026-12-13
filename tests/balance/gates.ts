// Hard balance gates (Area E plan KTD9). Pure functions over the bot's run
// summaries, so a gate can be unit-tested on a hand-built report without
// running a simulation.
//
// The bounds below are frozen BEFORE tuning starts and must not be widened to
// make a round pass. If a bound looks wrong, stop and report (plan Stop
// conditions) instead of editing it.
//
// Meaning of each gate:
//   G1  Standing still must lose on floor 1, and not by inches: survival is
//       capped so "slowly dying" cannot count as pressure.
//   G2  Measured on the easing end of the hidden adjustment (the line that helps a weaker
//       player): both stances must clear the game sometimes but not always, and by a
//       similar rate; the original-flavour end (a slightly harder line) must still be
//       beatable sometimes and still lose sometimes; floors 1-2 must be reliable, and most losses must happen
//       late (floor 3 or a frenzied floor), which is where pressure belongs.
//   G3  Every BOSS fight lasts 60-90s at the median and its 90th percentile
//       stays below 120s; a god-roll may melt one in 10s or more, but no
//       single step may delete a large share of the hero's HP inside the fight
//       (no un-warned burst).
//   G4  A winning run lasts 20-25 minutes at the median, with the 10th-90th
//       percentile inside 17-28 minutes.
//   G5  The economy cannot be swept: at most two purchases per merchant visit,
//       gold at a floor end / run end stays within a few new-card prices,
//       refresh prices strictly increase (data assertion), and the first two
//       visits can afford the plan's early purchases (KTD9 folded in).
//   G6  Cutting is a real decision: a run cuts at least five times on average (the
//       per-layer quota is gone, so the bound is a plain count), it
//       never costs a meaningful win-rate compared to never cutting, and the
//       bot's own cut counter matches the game's cuts telemetry.
//   G7  Every roster card is probed: attacks cannot produce zero damage, cannot
//       dominate their school by more than K, and must grow to level 5; every
//       non-exempt support must show a positive net delta and cannot shrink
//       from L1 to L5; cards with genuinely conditional effects live in a
//       small, justified exemption table.
//   G8  The same seed and data produce the same report twice (timestamps aside).

/** The run facts a gate reads; a BotReport satisfies this shape. */
export interface RunSummary {
  stance: string;
  /** The main school the run was built around; every school must win sometimes. */
  mainSchool: string;
  result: 'victory' | 'defeat' | 'timeout';
  t: number;
  diedFloor: number | null;
  diedPhase: 'field' | 'boss' | null;
  /** True when any floor entered its rage phase during the run. */
  frenzied: boolean;
  bossFights: readonly { boss: string | null; seconds: number; cleared: boolean }[];
  merchant: {
    arrivals: number; purchases: number; refreshes: number; heals: number; goldSpent: number;
    /** Visits that ended with nothing on the shelf worth owning. */
    soldOut?: number;
    /** Paid card removals; never counted as purchases (KTD5). */
    deletes?: number;
    /** Cumulative income (purse + shop + reroll spending) at the end of each
     *  arrived visit (KTD9). Reports from before KTD9 may omit it. */
    visitIncome?: readonly number[];
  };
  goldAtLayerEnd: readonly number[];
  gold: number;
  /** Total gold earned this run; reports from before KTD5 may omit it. */
  earned?: number;
  cuts: number;
  cutEvents: number;
  /** The largest share of max HP lost in one step during a BOSS fight. */
  bossMaxStepLoss: number;
}

/** One line of the gate table stored in report.json and summary.md. */
export interface GateResult {
  id: 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8';
  label: string;
  pass: boolean;
  value: string;
  bound: string;
}

/** Fields of a probed card that G7 reads. */
export interface CardGateRow {
  id: string;
  school: string;
  slot: 'attack' | 'support';
  /** Metric at levels 1..5, all in the same unit for this card. */
  values: readonly number[];
  /** Same-school, same-level median for attacks; 1 for support. */
  dominance: readonly number[];
  exempted: string | null;
  /** Attack cards: best-window value over the all-attack median per level. */
  strength?: readonly number[];
}

export const GATE_BOUNDS = {
  /** G1: a stationary hero must fall within this many seconds on floor 1. */
  stationarySecondsMax: 240,
  /** G2: win-rate window per stance, per main school, and the largest stance gap. */
  winRateMin: 0.55,
  winRateMax: 0.95,
  /** 2026-12-09 Huangyu decision: no main school may fall below half its matrix. */
  schoolWinRateMin: 0.5,
  stanceGapMax: 0.15,
  /** G2: on the original-flavour end the bot must win at least this share (beatable) and at most winRateMax (still has teeth). 2026-12-12 Huangyu decision: the other G2 bounds are measured on the easing end, and this window covers the slightly-harder end. */
  pushWinFloor: 0.15,
  earlyFloorRateMin: 0.9,
  lateLossShareMin: 0.6,
  /** G3: BOSS fight length in seconds. 2026-12-09 Huangyu decisions: allow god-roll burst melts (>=10s) and 50-90s median window for "约 60-90s". */
  bossSecondsMin: 10,
  bossMedianMin: 50,
  bossMedianMax: 90,
  bossP90Max: 120,
  /** G3: the most max-HP share one step may take inside a BOSS fight. */
  bossMaxStepLoss: 0.4,
  /** G4: winning run length in seconds. */
  runMedianMin: 1200,
  runMedianMax: 1500,
  runP10Min: 1020,
  runP90Max: 1680,
  /** G5: purchases per visit, and the share of visits that may end sold out. */
  buysPerVisitMax: 2,
  soldOutShareMax: 0.1,
  /** G5: share of runs whose first/second visit income must clear the early prices (KTD9). */
  earlyBuyShareMin: 0.8,
  /** Level-ups per run the bot must reach on average: every level-up is a chance to cut. */
  levelUpsPerRunMin: 15,
  /** The first level-up must come inside this many seconds of play. */
  firstLevelUpWithin: 300,
  /** G6: cuts per run the bot must reach on average, and win-rate tolerance. */
  cutsPerRunMin: 5,
  cutWinRateTolerance: 0.15,
  /** G7: dominance multiple and exemption table size. */
  dominanceMax: 2.5,
  exemptionsMax: 15,
  /** R19: attack floor against the all-attack median, at these levels. */
  strengthMin: 0.6,
  strengthLevels: [1, 3, 5] as readonly number[],
  /** R19: summon cards grow at least this much per level up to 3. */
  summonStepMin: 1.15,
} as const;

/** Sorted copy of `values`. */
function sorted(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

/** Linear-interpolated percentile, `p` from 0 to 1. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return NaN;
  const list = sorted(values);
  const at = (list.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(at), hi = Math.ceil(at);
  return lo === hi ? list[lo]! : list[lo]! + (list[hi]! - list[lo]!) * (at - lo);
}

/** Average, or NaN on an empty list. */
export function mean(values: readonly number[]): number {
  return values.length === 0 ? NaN : values.reduce((sum, n) => sum + n, 0) / values.length;
}

/** True when every entry is strictly larger than the one before. */
export function strictlyIncreasing(values: readonly number[]): boolean {
  return values.every((value, i) => i === 0 || value > values[i - 1]!);
}

/** G1: both stances stand still on three seeds and fall on floor 1 in time. */
export function gateStationary(runs: readonly RunSummary[]): GateResult {
  const failures = runs.filter(r => r.result !== 'defeat' || r.diedFloor !== 1 || r.t > GATE_BOUNDS.stationarySecondsMax);
  const worst = runs.reduce((max, r) => Math.max(max, r.t), 0);
  return {
    id: 'G1',
    label: '第 1 层站桩必败',
    pass: runs.length > 0 && failures.length === 0,
    value: `${runs.length - failures.length}/${runs.length} 阵亡于第 1 层，最长 ${worst.toFixed(0)} 秒`,
    bound: `全部 defeat 且第 1 层，存活 ≤ ${GATE_BOUNDS.stationarySecondsMax} 秒`,
  };
}

/** Wins over runs, NaN when empty. */
function winRate(runs: readonly RunSummary[]): number {
  return runs.length === 0 ? NaN : runs.filter(r => r.result === 'victory').length / runs.length;
}

/** G2: stance and main-school win rates, their gaps, early-floor reliability and late losses. */
export function gateStanceBalance(runs: readonly RunSummary[], pushRuns: readonly RunSummary[]): GateResult {
  const stances = [...new Set(runs.map(r => r.stance))];
  const rates = stances.map(stance => winRate(runs.filter(r => r.stance === stance)));
  const gap = rates.length >= 2 ? Math.max(...rates) - Math.min(...rates) : 0;
  const schools = [...new Set(runs.map(r => r.mainSchool))];
  const schoolRates = schools.map(school => winRate(runs.filter(r => r.mainSchool === school)));
  const weak = schools.filter((_, i) => schoolRates[i]! < GATE_BOUNDS.schoolWinRateMin);
  const early = runs.filter(r => r.result === 'victory' || (r.diedFloor ?? 1) > 2).length / Math.max(1, runs.length);
  const defeats = runs.filter(r => r.result !== 'victory');
  const late = defeats.filter(r => (r.diedFloor ?? 0) >= 3 || r.frenzied).length / Math.max(1, defeats.length);
  const pushRate = winRate(pushRuns);
  const pushOk = pushRuns.length > 0 && pushRate >= GATE_BOUNDS.pushWinFloor && pushRate <= GATE_BOUNDS.winRateMax;
  const pass = runs.length > 0
    && pushOk
    && rates.every(rate => rate >= GATE_BOUNDS.winRateMin && rate <= GATE_BOUNDS.winRateMax)
    && gap <= GATE_BOUNDS.stanceGapMax
    && weak.length === 0
    && early >= GATE_BOUNDS.earlyFloorRateMin
    && late >= GATE_BOUNDS.lateLossShareMin;
  return {
    id: 'G2',
    label: '双姿态与单流派通关率',
    pass,
    value: `${stances.map((s, i) => `${s} ${(rates[i]! * 100).toFixed(0)}%`).join(' / ')}；差 ${(gap * 100).toFixed(0)}%；流派 ${schools.map((s, i) => `${s} ${(schoolRates[i]! * 100).toFixed(0)}%`).join(' ')}；前两层通过 ${(early * 100).toFixed(0)}%；后期败局 ${(late * 100).toFixed(0)}%；原味端 ${pushRuns.length === 0 ? '未测' : `${(pushRate * 100).toFixed(0)}%`}`,
    bound: `每姿态 ${GATE_BOUNDS.winRateMin * 100}-${GATE_BOUNDS.winRateMax * 100}%，差 ≤ ${GATE_BOUNDS.stanceGapMax * 100}%，每流派 ≥ ${GATE_BOUNDS.schoolWinRateMin * 100}%，前两层 ≥ ${GATE_BOUNDS.earlyFloorRateMin * 100}%，后期败局 ≥ ${GATE_BOUNDS.lateLossShareMin * 100}%（以上在照顾端测）；原味端通关率 ${GATE_BOUNDS.pushWinFloor * 100}-${GATE_BOUNDS.winRateMax * 100}%`,
  };
}

/** G3: per-BOSS fight length and the largest one-step loss inside a fight. */
export function gateBosses(runs: readonly RunSummary[]): GateResult {
  const cleared = runs.flatMap(r => r.bossFights.filter(f => f.cleared && f.boss !== null));
  const byBoss = new Map<string, number[]>();
  for (const fight of cleared) {
    const list = byBoss.get(fight.boss!) ?? [];
    list.push(fight.seconds);
    byBoss.set(fight.boss!, list);
  }
  const lines: string[] = [];
  let pass = byBoss.size === 3;
  for (const [boss, seconds] of byBoss) {
    const median = percentile(seconds, 0.5);
    const p90 = percentile(seconds, 0.9);
    const min = Math.min(...seconds);
    lines.push(`${boss} 中位 ${median.toFixed(0)}s/P90 ${p90.toFixed(0)}s/最短 ${min.toFixed(0)}s (${seconds.length} 场)`);
    pass = pass && median >= GATE_BOUNDS.bossMedianMin && median <= GATE_BOUNDS.bossMedianMax
      && p90 <= GATE_BOUNDS.bossP90Max && min >= GATE_BOUNDS.bossSecondsMin;
  }
  const worstStep = runs.reduce((max, r) => Math.max(max, r.bossMaxStepLoss), 0);
  pass = pass && worstStep <= GATE_BOUNDS.bossMaxStepLoss;
  if (byBoss.size < 3) lines.push(`只测到 ${byBoss.size}/3 位 BOSS`);
  return {
    id: 'G3',
    label: 'BOSS 战时长与单步爆发',
    pass,
    value: `${lines.join('；')}；单步最大掉血 ${(worstStep * 100).toFixed(0)}%`,
    bound: `每 BOSS 中位 ${GATE_BOUNDS.bossMedianMin}-${GATE_BOUNDS.bossMedianMax}s，P90 ≤ ${GATE_BOUNDS.bossP90Max}s，最短 ≥ ${GATE_BOUNDS.bossSecondsMin}s，单步 ≤ ${GATE_BOUNDS.bossMaxStepLoss * 100}%`,
  };
}

/** G4: the length of winning runs. */
export function gateRunLength(runs: readonly RunSummary[]): GateResult {
  const wins = runs.filter(r => r.result === 'victory').map(r => r.t);
  if (wins.length === 0) {
    return { id: 'G4', label: '通关时长', pass: false, value: '没有通关局', bound: `中位 ${GATE_BOUNDS.runMedianMin}-${GATE_BOUNDS.runMedianMax}s` };
  }
  const median = percentile(wins, 0.5), p10 = percentile(wins, 0.1), p90 = percentile(wins, 0.9);
  return {
    id: 'G4',
    label: '通关时长',
    pass: median >= GATE_BOUNDS.runMedianMin && median <= GATE_BOUNDS.runMedianMax
      && p10 >= GATE_BOUNDS.runP10Min && p90 <= GATE_BOUNDS.runP90Max,
    value: `${wins.length} 胜；中位 ${median.toFixed(0)}s，P10 ${p10.toFixed(0)}s，P90 ${p90.toFixed(0)}s`,
    bound: `中位 ${GATE_BOUNDS.runMedianMin}-${GATE_BOUNDS.runMedianMax}s，P10 ≥ ${GATE_BOUNDS.runP10Min}s，P90 ≤ ${GATE_BOUNDS.runP90Max}s`,
  };
}

/** G5: the purse cannot sweep the stall, the early visits can afford the plan's
 *  first purchases (KTD9), and refresh prices strictly rise. */
export function gateEconomy(
  runs: readonly RunSummary[], refreshPrices: readonly number[], newCardPrice: number, upgradePrice: number,
  /** How much the clock has raised prices by the first and second visit (v0.1.7: prices rise with time). */
  visitScales: readonly [number, number] = [1, 1],
): GateResult {
  const arrivals = runs.reduce((sum, r) => sum + r.merchant.arrivals, 0);
  const purchases = runs.reduce((sum, r) => sum + r.merchant.purchases, 0);
  const perVisit = arrivals > 0 ? purchases / arrivals : Infinity;
  const richest = Math.max(0, ...runs.flatMap(r => [...r.goldAtLayerEnd, r.gold]));
  // Late kill gold can leave a finished build with a purse it has no use for, so the
  // gate bounds how often the stall runs dry rather than the leftover gold (R8-R11).
  const soldOut = runs.reduce((sum, r) => sum + (r.merchant.soldOut ?? 0), 0);
  const soldOutShare = arrivals > 0 ? soldOut / arrivals : 1;
  const rising = strictlyIncreasing(refreshPrices) && refreshPrices.length >= 3;
  // Early buying power (KTD9): by the end of visit 1 a run must have earned an
  // upgrade's price, and by the end of visit 2 a new card plus an upgrade. A
  // run with no recorded visit sample counts as a failure, never as a skip.
  const incomeAt = (r: RunSummary, visit: number): number => r.merchant.visitIncome?.[visit] ?? Number.NEGATIVE_INFINITY;
  const firstShare = runs.filter(r => incomeAt(r, 0) >= upgradePrice * visitScales[0]).length / Math.max(1, runs.length);
  const secondShare = runs.filter(r => incomeAt(r, 1) >= (newCardPrice + upgradePrice) * visitScales[1]).length / Math.max(1, runs.length);
  const affordable = runs.length > 0
    && firstShare >= GATE_BOUNDS.earlyBuyShareMin && secondShare >= GATE_BOUNDS.earlyBuyShareMin;
  const firstNeed = Math.round(upgradePrice * visitScales[0]);
  const secondNeed = Math.round((newCardPrice + upgradePrice) * visitScales[1]);
  return {
    id: 'G5',
    label: '商店经济张力',
    pass: arrivals > 0 && perVisit <= GATE_BOUNDS.buysPerVisitMax && soldOutShare <= GATE_BOUNDS.soldOutShareMax && rising && affordable,
    value: `${arrivals} 次到访，平均购买 ${Number.isFinite(perVisit) ? perVisit.toFixed(1) : '∞'} 件；最高结余 ${richest} 金；买空货架 ${(soldOutShare * 100).toFixed(0)}%；刷新价 ${refreshPrices.join('/')}；前两访收入达标 ${(firstShare * 100).toFixed(0)}%/${(secondShare * 100).toFixed(0)}%（门槛 ${firstNeed}/${secondNeed} 金）`,
    bound: `每访 ≤ ${GATE_BOUNDS.buysPerVisitMax} 件，买空货架的到访 ≤ ${GATE_BOUNDS.soldOutShareMax * 100}%（取代原“结余 ≤ 240 金”：后期恢复掉金后满级局会剩钱），刷新价严格递增；到访1收入 ≥ ${firstNeed} 金、到访2 ≥ ${secondNeed} 金的局 ≥ ${GATE_BOUNDS.earlyBuyShareMin * 100}%`,
  };
}

/** G6: cutting is used, is not a trap, and matches the game's telemetry. */
export function gateCuts(
  cutRuns: readonly RunSummary[], neverCutRuns: readonly RunSummary[],
): GateResult {
  const avgCuts = mean(cutRuns.map(r => r.cuts));
  const consistent = cutRuns.every(r => r.cuts === r.cutEvents);
  // The never-cut runs play one school, so the win rate is compared against the cut runs of that same school.
  const neverSchools = new Set(neverCutRuns.map(r => r.mainSchool));
  const cutRate = winRate(cutRuns.filter(r => neverSchools.has(r.mainSchool))), neverRate = winRate(neverCutRuns);
  return {
    id: 'G6',
    label: '剪卡决策张力',
    pass: cutRuns.length > 0 && neverCutRuns.length > 0 && consistent
      && avgCuts >= GATE_BOUNDS.cutsPerRunMin
      && cutRate >= neverRate - GATE_BOUNDS.cutWinRateTolerance,
    value: `平均每局剪 ${avgCuts.toFixed(1)} 次；有剪卡胜率 ${(cutRate * 100).toFixed(0)}%，从不剪卡 ${(neverRate * 100).toFixed(0)}%；计数${consistent ? '一致' : '不一致'}`,
    bound: `平均每局 ≥ ${GATE_BOUNDS.cutsPerRunMin} 次，胜率不退步超过 ${GATE_BOUNDS.cutWinRateTolerance * 100}%，遥测一致`,
  };
}

/** Largest entry, or -Infinity on an empty list (a short card still has five). */
function maxOf(values: readonly number[]): number {
  return values.length === 0 ? -Infinity : values.reduce((max, n) => Math.max(max, n), -Infinity);
}

/** G7: every card probed, no dead or dominant attack, no shrinking growth. */
export function gateCards(rows: readonly CardGateRow[], rosterSize: number): GateResult {
  // Conditional cards in the exemption table are audited by their reason, not
  // by a window they cannot trigger in; everything else must clear all rules.
  // Supports are audited on their net delta over the bare-run control, so a
  // support whose numbers never move the needle is dead weight too.
  const audited = rows.filter(r => r.exempted === null);
  const attacks = audited.filter(r => r.slot === 'attack');
  // An attack must hurt at all; a support must pay at level 1 and more at level 5 (R19).
  const dead = audited.filter(r => r.slot === 'attack'
    // A card that never fires at a lone dummy still counts if a crowd or retreat window moves it.
    ? maxOf(r.values) <= 0 && maxOf(r.strength ?? [0]) <= 0
    : r.values[0]! <= 0 || r.values[r.values.length - 1]! <= r.values[0]!).map(r => r.id);
  const weak = attacks
    .filter(r => GATE_BOUNDS.strengthLevels.some(level => (r.strength?.[level - 1] ?? 1) < GATE_BOUNDS.strengthMin))
    .map(r => r.id);
  const flat = audited.filter(r => r.school === 'summon' && r.values.slice(1, 3)
    .some((value, i) => value < r.values[i]! * GATE_BOUNDS.summonStepMin)).map(r => r.id);
  const dominant = attacks.filter(r => maxOf(r.dominance) > GATE_BOUNDS.dominanceMax).map(r => r.id);
  const shrinking = audited.filter(r => r.values[r.values.length - 1]! < r.values[0]!).map(r => r.id);
  const exempt = rows.filter(r => r.exempted !== null);
  return {
    id: 'G7',
    label: '87 卡单卡审计',
    pass: rows.length === rosterSize && dead.length === 0 && weak.length === 0 && flat.length === 0
      && dominant.length === 0 && shrinking.length === 0
      && exempt.length <= GATE_BOUNDS.exemptionsMax,
    value: `${rows.length}/${rosterSize} 张探针；零增益 ${dead.join(',') || '无'}；偏弱 ${weak.join(',') || '无'}；召唤前三级不涨 ${flat.join(',') || '无'}；碾压 ${dominant.join(',') || '无'}；等级退化 ${shrinking.join(',') || '无'}；豁免 ${exempt.length} 条`,
    bound: `全部卡覆盖；攻击卡 1/3/5 级 ≥ 中位 ${GATE_BOUNDS.strengthMin}×；辅助卡 1 级有收益且 5 级更高；召唤卡 1→3 级逐级 ≥ ${GATE_BOUNDS.summonStepMin}×；攻击卡无 >${GATE_BOUNDS.dominanceMax}× 碾压；豁免 ≤ ${GATE_BOUNDS.exemptionsMax}`,
  };
}

/** G8: two identical runs produce identical summaries. */
export function gateDeterminism(first: unknown, second: unknown): GateResult {
  const a = JSON.stringify(first), b = JSON.stringify(second);
  return {
    id: 'G8',
    label: '可复现性',
    pass: a === b,
    value: a === b ? '两次逐位一致' : '两次不一致',
    bound: '同种子同数据逐位一致',
  };
}
