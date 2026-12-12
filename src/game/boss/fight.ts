// The BOSS fight: portal confirmation, two independent move tracks, the permanent
// sub-50% phase, warned hazards, and floor transitions.
import type { BossDef, Card, CutMoveTuning } from '../../content';
import { EVT_BOSS_PHASE, EVT_BOSS_WARN, EVT_HAZARD_IMPACT, EVT_LEVEL_UP, EVT_VICTORY } from '../combat/events';
import { queueHeroHit, resolveHeroStepHit } from '../combat/hero';
import type { HazardShapeData } from '../combat/hazard';
import { bossKickMerchant } from '../loot/merchant';
import { collectGroundXpForBoss, effectiveLevel } from '../loot/pickups';
import { addXp, currentLayer, layerTime, type Run } from '../world/run';
import { bossCutMoves } from '../cut/cut';
import { cutHazards, cutMoves, retargetCut, type CutCast, type CutMove } from './cutmoves';
import { settledDashWidth } from './cut-math';
import { moveDamageScale } from '../difficulty';
import { resolveCutAction, type CutContext } from './cutexec';
import { canPlaceCut, existingHazards, followIfFair, hasSafeSpot, hazardContainsCircle, isLethalCut } from './safety';
import { purgeCasterArtifacts, clearHostileArtifacts } from '../summons/hostile';
import { isAttachment } from '../enemies/runtime';
import type { BossDash, DashRewarn } from './dash';
import { casterDashBusy, clearDashes } from './dash';
import type { TriggerWindow } from './windows';
import { advanceLayer, hasNextLayer } from '../layers/transition';
import { ownMoves } from './moves';
import { bossBounty, levelCorrection, type BossMove } from './boss1';
import {
  attachWarningEffects, ownActionActive, prepareOwnWarning, settleOwnAction,
  stepOwnActionsConsume, stepOwnActionsProduce, type OwnAction,
} from './actions';

/** Which schedule a cast belongs to: the BOSS's own loop or the sealed-card loop. */
export type BossTrackKey = 'own' | 'cut';

/** One independent move schedule (KTD3): its own cursor, wait and live cast. */
export interface BossTrack {
  moves: BossMove[];
  /** One-shot moves served before the loop (the 50% critical entry), never re-queued. */
  entry: BossMove[];
  /** Index of the next looping move. */
  next: number;
  /** Seconds until this track may start; negative means it has waited longer. */
  wait: number;
  /** The cast currently owning this track, or null when the track is idle. */
  activeCastId: string | null;
  /** Cooldown applied when the live cast finishes. */
  cooldownAfter: number;
}

/** One attack the BOSS has announced: it lands when time reaches the move's warning. */
export interface ActiveWarning {
  move: BossMove;
  hazards: HazardShapeData[];
  /** Seconds since it was announced. */
  t: number;
  /** Which schedule started it. */
  track: BossTrackKey;
  /** Unique id shared by this cast's warnings, shots, zones, dashes and windows. */
  castId: string;
  /** The caster entity that owns this cast, so death purges it. */
  casterId: number;
  /** When this cut's warning is prepared outside the cut track (dash re-warning). */
  dashLeft?: number;
  /** The hero position captured when the warning began (cut actions). */
  targetX?: number;
  targetY?: number;
  /** The caster position captured when the warning began (cut actions). */
  originX?: number;
  originY?: number;
  /** Optional inward pull applied during warning window (BOSS 3 collapse). */
  pull?: { cx: number; cy: number; radius: number; strength: number };
  /** Per-shape hazard groups frozen at cast time; a `sequence` move settles them in order. */
  groups?: HazardShapeData[][];
  /** A later group that is still withheld from the drawing until its own re-warning; it
   *  already threatens the field, so cut placement must count it (M2 review B6). */
  pending?: HazardShapeData[];
  /** Whether the warning itself deals real damage; only those block later safe-spot checks. */
  lethal?: boolean;
  /** A warned dash pins the caster so its corridor origin is the real start (KTD11). */
  lockCaster?: boolean;
}

/** Everything about the BOSS and portal of the current floor. */
export interface BossState {
  defs: readonly BossDef[];
  portal: { x: number; y: number } | null;
  /** True while the hero is at the portal awaiting challenge confirmation. */
  portalPrompt: boolean;
  /** Prevents re-opening the confirmation prompt until the hero walks away. */
  portalDismissed: boolean;
  warnings: ActiveWarning[];
  /** The two independent move schedules; both may cast at once (1 + 1 max, R2). */
  tracks: Record<BossTrackKey, BossTrack>;
  /** Monotonic cast id source. */
  castSeq: number;
  /** Seconds before either track may start another cast (layer.bossCastGap). */
  gapLeft: number;
  maxHp: number;
  /** True after the one-time sub-50% flip (R1). */
  critical: boolean;
  /** Seconds the phase banner still shows. */
  noticeLeft: number;
  /** The most enemies the crowd may hold during this fight. */
  cap: number;
  /** Card table and cut-card tuning, injected so this module reads no content values. */
  cards: readonly Card[];
  tuning: CutMoveTuning | null;
  /** Stable identity for this BOSS's casts and artifacts (KTD10). */
  casterId: number;
  /** Live dashes owned by this floor's BOSS. */
  dashes?: BossDash[];
  /** Dash segments waiting for their re-warning. */
  dashRewarns?: DashRewarn[];
  /** Open trigger windows. */
  windows?: TriggerWindow[];
  /** Live own-action states (sweeping rings, judged legs, helix volleys, the entry). */
  actives: OwnAction[];
  /** How many times each own move has been cast, for per-cast offsets (sword-ring gapStep). */
  castCounts: Record<string, number>;
  /** Times in a row the own track waited for a safe spot. */
  ownDefers?: number;
  /** Sum of cut-card bounties, paid once when the BOSS dies. */
  cutBountyTotal: number;
}

function emptyTrack(): BossTrack {
  return { moves: [], entry: [], next: 0, wait: 0, activeCastId: null, cooldownAfter: 0 };
}

export function createBossState(defs: readonly BossDef[], cards: readonly Card[] = [], tuning: CutMoveTuning | null = null): BossState {
  return {
    defs,
    portal: null,
    portalPrompt: false,
    portalDismissed: false,
    warnings: [],
    tracks: { own: emptyTrack(), cut: emptyTrack() },
    castSeq: 0,
    gapLeft: 0,
    maxHp: 0,
    critical: false,
    noticeLeft: 0,
    cap: 0,
    cards,
    tuning,
    casterId: 0,
    dashes: [],
    dashRewarns: [],
    windows: [],
    actives: [],
    castCounts: {},
    cutBountyTotal: 0,
  };
}

/** The BOSS of the current floor, if it has one. */
export function bossDef(run: Run): BossDef | undefined {
  const layer = currentLayer(run);
  return run.boss.defs.find(def => def.layer === layer.id);
}

/** The BOSS while it is alive. */
export function bossEnemy(run: Run) {
  return run.enemies.enemies.find(enemy => enemy.boss === true && enemy.hp > 0);
}

/** True while anything belonging to `castId` still lives on the field (KTD3).
 *  Attachments and debuff states deliberately do not occupy a track. */
export function isCastActive(run: Run, castId: string): boolean {
  if (run.boss.warnings.some(w => w.castId === castId)) return true;
  if (run.pendingSpawns?.some(req => req.castId === castId)) return true;
  if (run.zones.some(zone => zone.castId === castId)) return true;
  if (run.enemyShots.some(shot => shot.castId === castId)) return true;
  if (run.boss.dashes?.some(dash => dash.castId === castId)) return true;
  if (run.boss.windows?.some(window => window.castId === castId)) return true;
  if (ownActionActive(run, castId)) return true;
  return false;
}

/** Spawn phase: the portal appears on time; stepping into it opens confirmation instead of ambushing. */
export function stepPortal(run: Run): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'field') return;
  if (!boss.portal && layerTime(run) >= def.portal.appearAt) {
    const angle = run.rng() * Math.PI * 2;
    boss.portal = { x: run.player.x + Math.cos(angle) * def.portal.distance, y: run.player.y + Math.sin(angle) * def.portal.distance };
  }
  if (!boss.portal) return;
  const dist = Math.hypot(boss.portal.x - run.player.x, boss.portal.y - run.player.y);
  if (dist <= def.portal.radius) {
    if (!boss.portalDismissed) boss.portalPrompt = true;
  } else if (dist > def.portal.radius * 1.5) {
    boss.portalDismissed = false;
    boss.portalPrompt = false;
  }
}

/** Confirms entering the portal and begins the floor's BOSS encounter. */
export function enterPortal(run: Run): boolean {
  const def = bossDef(run), boss = run.boss;
  if (!def || !boss.portal || run.phase !== 'field') return false;
  boss.portal = null;
  boss.portalPrompt = false;
  boss.portalDismissed = false;
  const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
  if (stat) stat.bossSummonedAt = run.t;
  startFight(run, def);
  return true;
}

/** Player chose to keep farming; suppresses prompt until stepping away from the portal. */
export function dismissPortal(run: Run): void {
  run.boss.portalPrompt = false;
  run.boss.portalDismissed = true;
}

function startFight(run: Run, def: BossDef): void {
  const layer = currentLayer(run), boss = run.boss;
  run.phase = 'boss';
  run.enemies.elitesCancelled = true;
  // Elites that fought on the field never carry a warned attack, dash lock or attachment
  // through the door; purging by caster also resets their `dashing` flag (M3 review B5).
  // Iterate a copy: purge may swap-pop the same array while clearing elite artifacts.
  for (const e of [...run.enemies.enemies]) {
    if (e.elite !== undefined && e.casterId !== undefined) purgeCasterArtifacts(run, e.casterId);
  }
  run.enemies.eliteWarnings.length = 0;
  // Any dash body still owned outside the elites (stale BOSS leftovers) is reset too.
  clearDashes(run);
  bossKickMerchant(run, run.merchant);
  // The crowd shrinks to its share, keeping the nearest.
  boss.cap = Math.max(1, Math.min(def.enemyCapMax, Math.floor(run.enemies.cap * def.enemyCapFactor)));
  run.enemies.cap = boss.cap;
  const { x, y } = run.player;
  // Attachments are not crowd: keep their bodies, trim only normal enemies.
  const attachments = run.enemies.enemies.filter(e => isAttachment(e));
  // A timed elite left alive stays behind, reward and all (the portal prompt says so).
  const normals = run.enemies.enemies.filter(e => !isAttachment(e) && !e.reward);
  normals.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  const kept = normals.slice(0, Math.max(0, run.enemies.cap - 1));
  // An elite cut by the crowd cap takes its artifacts with it instead of leaving orphans.
  for (const e of normals.slice(kept.length)) {
    if (e.elite !== undefined && e.casterId !== undefined) purgeCasterArtifacts(run, e.casterId);
  }
  run.enemies.enemies = kept.concat(attachments);
  const angle = run.rng() * Math.PI * 2;
  const effLv = effectiveLevel(run);
  collectGroundXpForBoss(run);
  const mult = run.bossScaling ? levelCorrection(effLv, def.level, run.bossScaling) : 1;
  const maxCuts = run.cutTuning?.maxCutsInBoss ?? run.cards.sealed.length;
  const sealedForBoss = run.cards.sealed.slice(0, maxCuts);
  const learned = bossCutMoves(run);
  // Cutting is free of lost picks, so every card the BOSS carries makes it tougher.
  const hp = Math.round(def.hp * mult * (1 + (boss.tuning?.bossHpPerCut ?? 0) * sealedForBoss.length));
  boss.maxHp = hp;
  boss.warnings = [];
  boss.castSeq = 0;
  boss.gapLeft = 0;
  boss.critical = false;
  boss.noticeLeft = 0;
  const cutTrackMoves = boss.tuning ? cutMoves(learned, run.affixTable, boss.tuning) : [];
  boss.casterId = (run.nextCasterId ?? 0) + 1;
  run.nextCasterId = boss.casterId;
  boss.cutBountyTotal = cutTrackMoves.reduce((sum, move) => sum + (move.cast?.cutBounty ?? 0), 0);
  clearDashes(run);
  boss.dashRewarns = [];
  boss.windows = [];
  boss.actives = [];
  boss.castCounts = {};
  // Trigger payouts are capped per BOSS battle, not per run (KTD8).
  run.triggerPayouts = {};
  boss.tracks = {
    own: { moves: ownMoves(def.moves), entry: [], next: 0, wait: layer.bossCastGap, activeCastId: null, cooldownAfter: 0 },
    cut: { moves: cutTrackMoves, entry: [], next: 0, wait: layer.bossCastGap, activeCastId: null, cooldownAfter: 0 },
  };
  run.enemies.enemies.push({
    kind: def.id, boss: true, maxHp: hp, ai: 'chase',
    x: x + Math.cos(angle) * def.spawnDistance, y: y + Math.sin(angle) * def.spawnDistance,
    hp, radius: def.radius, speed: def.speed, damage: def.contactDamage, armor: def.armor, flash: 0, windup: 0, chargeTimer: 0,
    immuneToExecute: true,
  });
}

/** The next looping move of a track without consuming it. */
function peekMove(track: BossTrack): BossMove | null {
  if (track.moves.length === 0) return null;
  return track.moves[track.next % track.moves.length]!;
}

/** Pushes one cut warning (initial or a chained dash segment) with its frozen snapshot. */
function pushCutWarning(
  run: Run, move: CutMove, castId: string, dashLeft: number | undefined,
  origin: { x: number; y: number }, target: { x: number; y: number },
  hazards?: ActiveWarning['hazards'], casterRadius = 0,
): void {
  const boss = run.boss;
  const preview = hazards ?? cutHazards(move.cast, boss.tuning!, origin, target, run.rng, casterRadius);
  boss.warnings.push({
    move, hazards: preview, t: 0, track: 'cut', castId, casterId: boss.casterId,
    dashLeft, targetX: target.x, targetY: target.y, originX: origin.x, originY: origin.y,
    lethal: isLethalCut(move.cast.action),
    lockCaster: move.cast.action.kind === 'dash',
  });
  run.events.push(EVT_BOSS_WARN, origin.x, origin.y, 0);
}

/** The next segment of a multi-dash own move: a fresh corridor from where the BOSS now stands. */
function pushOwnDashWarning(run: Run, move: BossMove, castId: string, dashLeft: number, body: { x: number; y: number; radius: number }): void {
  const hazards = move.hazards(body.x, body.y, run.rng, run.player);
  for (const h of hazards) if (h.shape === 'line') h.halfWidth = settledDashWidth(h.halfWidth, body.radius).halfWidth;
  run.boss.warnings.push({
    move, hazards, t: 0, track: 'own', castId, casterId: run.boss.casterId, dashLeft,
    lethal: true, lockCaster: true,
    targetX: run.player.x, targetY: run.player.y, originX: body.x, originY: body.y,
  });
  run.events.push(EVT_BOSS_WARN, body.x, body.y, 0);
}

/** Produce phase: each idle track may start one cast, at most one global call every bossCastGap. */
export function stepBossProduce(run: Run, dt: number): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const enemy = bossEnemy(run);
  if (!enemy) return;
  // The helix's later volleys are Produce-phase output, so every new shot waits for Spawn.
  stepOwnActionsProduce(run, dt);
  const layer = currentLayer(run);
  // Chained dash segments re-warn before any new cast is scheduled.
  if (boss.dashRewarns && boss.dashRewarns.length > 0) {
    for (const reward of boss.dashRewarns) {
      if (reward.move) { pushOwnDashWarning(run, reward.move, reward.castId, reward.dashLeft, reward.body); continue; }
      if (!reward.cast || !boss.tuning) continue;
      const move = boss.tracks.cut.moves.find(m => (m as CutMove).cast?.id === reward.cast!.id) as CutMove | undefined;
      if (!move) continue;
      pushCutWarning(run, move, reward.castId, reward.dashLeft, { x: reward.body.x, y: reward.body.y }, run.player, undefined, reward.body.radius);
    }
    boss.dashRewarns.length = 0;
  }
  boss.gapLeft = Math.max(0, boss.gapLeft - dt);
  const keys: BossTrackKey[] = ['own', 'cut'];
  for (const key of keys) {
    const track = boss.tracks[key];
    if (track.activeCastId !== null && !isCastActive(run, track.activeCastId)) {
      track.activeCastId = null;
      track.wait = track.cooldownAfter;
    }
    if (track.activeCastId === null) track.wait -= dt;
  }
  if (boss.gapLeft > 0) return;
  const ready = keys.filter(key => {
    const track = boss.tracks[key];
    // An entry-only track may still serve its one-shot entry before the loop exists.
    return track.activeCastId === null && track.wait <= 0 && (track.moves.length > 0 || track.entry.length > 0);
  });
  if (ready.length === 0) return;
  // The track that has been ready the longest starts; a tie favours the own track (KTD3).
  ready.sort((a, b) => boss.tracks[a].wait - boss.tracks[b].wait || (a === 'own' ? -1 : 1));
  for (const key of ready) {
    const track = boss.tracks[key];
    const servingEntry = track.entry.length > 0;
    const move = servingEntry ? track.entry[0]! : peekMove(track);
    if (!move) continue;
    const advance = (): void => {
      if (servingEntry) track.entry.shift();
      else track.next += 1;
    };
    // A charge owns the caster's body for its whole lifecycle. When either track already
    // holds one (warning lock, live dash or a pending dash segment), the other track waits
    // without advancing its cursor, so the move is retried instead of dropped (M2 review B2).
    const wantsDash = key === 'cut'
      ? (move as CutMove).cast?.action.kind === 'dash'
      : move.action === 'charge' || move.action === 'beam';
    if (wantsDash && casterDashBusy(run, boss.casterId)) continue;
    const casts = (move as CutMove).cast;
    if (key === 'cut' && casts) {
      if (!boss.tuning) continue;
      const target = { x: run.player.x, y: run.player.y };
      const origin = { x: enemy.x, y: enemy.y };
      const planned = cutHazards(casts, boss.tuning, origin, target, run.rng, enemy.radius);
      if (!canPlaceCut(run, planned, move.warning, boss.tuning.caps, isLethalCut(casts.action))) {
        // Budget or safety rejection rotates to the next cut, so one temporarily
        // unplaceable card never stalls the whole track (KTD6).
        advance();
        track.wait = boss.tuning.caps.retryDelay;
        continue;
      }
      const castId = `cast:${move.id}:${boss.castSeq}`;
      boss.castSeq += 1;
      pushCutWarning(run, move as CutMove, castId, undefined, origin, target, planned, enemy.radius);
      advance();
      track.activeCastId = castId;
      track.cooldownAfter = move.cooldown;
      boss.gapLeft = layer.bossCastGap;
      return;
    }
    const groups = move.shapeGroups
      ? move.shapeGroups(enemy.x, enemy.y, run.rng, run.player)
      : [move.hazards(enemy.x, enemy.y, run.rng, run.player)];
    // With harmful geometry already on the field, an own move that would close every exit waits a
    // moment (KTD11); after ownMaxDefers waits it casts anyway so the track never stalls.
    const caps = boss.tuning?.caps;
    if (caps && (boss.ownDefers ?? 0) < caps.ownMaxDefers && move.action !== 'rearrange' && move.action !== 'turrets') {
      const existing = existingHazards(run);
      if (existing.length > 0 && !hasSafeSpot(run, existing, groups[0] ?? [], move.warning, caps.safeSamples)) {
        boss.ownDefers = (boss.ownDefers ?? 0) + 1;
        track.wait = caps.retryDelay;
        continue;
      }
    }
    boss.ownDefers = 0;
    const castId = `cast:${move.id}:${boss.castSeq}`;
    boss.castSeq += 1;
    // A re-warned sequence shows only its first group now; the next group is revealed by
    // its own 0→1 progress warning once the first has settled (M2 review B6).
    const rewarns = move.action === 'sequence' && (move.params?.rewarn ?? 0) > 0;
    const hazards = (rewarns ? (groups[0] ?? []) : groups.flat()).slice();
    const pending = rewarns ? groups.slice(1).flat() : [];
    if (move.action === 'charge') {
      // The drawn corridor includes the caster's body edge, exactly like cut dashes (KTD11).
      for (const h of hazards) if (h.shape === 'line') h.halfWidth = settledDashWidth(h.halfWidth, enemy.radius).halfWidth;
    }
    const castIndex = boss.castCounts[move.id] ?? 0;
    boss.castCounts[move.id] = castIndex + 1;
    prepareOwnWarning(move, hazards, castIndex);
    const warning: ActiveWarning = {
      move, hazards, t: 0, track: key, castId, casterId: boss.casterId,
      lethal: move.action !== 'rearrange' && move.action !== 'turrets',
      lockCaster: move.action === 'charge' || move.action === 'beam',
      groups,
      ...(pending.length > 0 ? { pending } : {}),
      targetX: run.player.x, targetY: run.player.y, originX: enemy.x, originY: enemy.y,
    };
    attachWarningEffects(run, warning);
    boss.warnings.push(warning);
    advance();
    track.activeCastId = castId;
    track.cooldownAfter = move.cooldown;
    boss.gapLeft = layer.bossCastGap;
    run.events.push(EVT_BOSS_WARN, enemy.x, enemy.y, 0);
    return;
  }
}

/** A cut-card warning keeps its aim on the hero until it locks. */
function followHero(run: Run, warning: ActiveWarning, bodyRadius: number): void {
  const cast = warning.move.cast, tune = run.boss.tuning;
  const x = warning.originX, y = warning.originY, tx = warning.targetX, ty = warning.targetY;
  if (!cast || !tune || x === undefined || y === undefined || tx === undefined || ty === undefined) return;
  const to = { x: run.player.x, y: run.player.y };
  const rest = warning.move.warning - warning.t;
  const dodger = { speed: run.player.speed, radius: run.combat?.heroRadius ?? 0 };
  if (!followIfFair(run, warning.hazards, isLethalCut(cast.action), rest, tune.caps.safeSamples,
    () => retargetCut(cast, tune, warning.hazards, { x, y }, { x: tx, y: ty }, to, rest, dodger, bodyRadius))) return;
  warning.targetX = to.x;
  warning.targetY = to.y;
}

/** Consume phase: ticks active warnings and settles their action without direct damage. */
export function stepBossConsume(run: Run, dt: number): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const enemy = bossEnemy(run);
  // A caster that died this step never lands another warned attack (KTD10).
  if (!enemy) { boss.warnings = []; return; }
  const layer = currentLayer(run);
  boss.noticeLeft = Math.max(0, boss.noticeLeft - dt);
  stepOwnActionsConsume(run, dt);
  for (const warning of boss.warnings) {
    warning.t += dt;
    followHero(run, warning, enemy.radius);
  }
  for (let i = boss.warnings.length - 1; i >= 0; i--) {
    const warning = boss.warnings[i]!;
    if (warning.t < warning.move.warning) continue;
    const casts = warning.move.cast;
    if (casts) {
      const ctx: CutContext = {
        castId: warning.castId,
        casterId: warning.casterId,
        caster: enemy,
        origin: { x: warning.originX ?? enemy.x, y: warning.originY ?? enemy.y },
        target: { x: warning.targetX ?? run.player.x, y: warning.targetY ?? run.player.y },
        hazards: warning.hazards,
        dashLeft: warning.dashLeft,
      };
      resolveCutAction(run, casts, ctx);
    } else if (warning.move.action !== undefined && warning.move.action !== 'shapes') {
      // Non-instant own move: the live action state or the one-shot settlement owns it.
      settleOwnAction(run, warning, enemy, def);
    } else if (warning.hazards.some(h => hazardContainsCircle(h, run.player.x, run.player.y, run.combat?.heroRadius ?? 0))) {
      const dmg = (warning.move.damage ?? def.hazardDamage) * moveDamageScale(run);
      queueHeroHit(run, dmg, 'boss_hazard', 0, warning.move.id);
      run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
    }
    boss.warnings.splice(i, 1);
  }
}

/** Cleanup + Record phase: flips the critical phase once, pays bounty, advances floor or wins. */
export function stepBossLifecycle(run: Run): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const enemy = bossEnemy(run);
  if (enemy) {
    if (!boss.critical && enemy.hp <= boss.maxHp * def.critical.threshold) {
      boss.critical = true;
      boss.noticeLeft = def.critical.notice;
      // The own track switches on its next cast; the entry plays exactly once, then the
      // critical loop repeats without ever re-queuing it (R1).
      boss.tracks.own.moves = ownMoves(def.critical.moves);
      boss.tracks.own.entry = ownMoves(def.critical.entry);
      boss.tracks.own.next = 0;
      // The critical sword-ring counts its own gapStep offsets from the first critical cast.
      boss.castCounts = {};
      run.events.push(EVT_BOSS_PHASE, enemy.x, enemy.y, 0);
    }
    return;
  }
  const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
  if (stat) stat.bossClearedAt = run.t;
  // Caster death removes every leftover in the same Cleanup step (KTD10).
  purgeCasterArtifacts(run, boss.casterId);
  run.gold += boss.cutBountyTotal;
  boss.cutBountyTotal = 0;
  if (run.bossScaling) {
    const bounty = bossBounty(layerTime(run), run.bossScaling);
    run.gold += bounty.gold;
    const ups = addXp(run, bounty.xp);
    if (ups > 0) {
      run.telemetry.levelUps += ups;
      run.events.push(EVT_LEVEL_UP, run.player.x, run.player.y, run.level);
    }
  }
  boss.warnings = [];
  if (hasNextLayer(run)) { advanceLayer(run, def); return; }
  clearHostileArtifacts(run);
  // The run is over: nothing may still be queued to spawn after the settlement frame.
  (run.pendingSpawns ??= []).length = 0;
  run.phase = 'settlement';
  run.result = 'victory';
  run.events.push(EVT_VICTORY, run.player.x, run.player.y, run.level);
}

/** Standalone helper for tests calling stepBoss directly. */
export function stepBoss(run: Run, dt: number): void {
  stepBossLifecycle(run);
  if (run.phase !== 'boss') return;
  stepBossConsume(run, dt);
  resolveHeroStepHit(run);
  stepBossProduce(run, dt);
}
