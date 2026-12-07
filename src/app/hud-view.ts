// Pure HUD mapping: reads the authoritative run and hands the DOM layer plain values.
// It never writes gameplay state, so tests can feed a real stepRun result straight in.
import { bossDef, bossEnemy, type DebuffKind, type Run } from '../game';
import { debuffShape } from '../render';
import type { ShapeName } from '../core';
import type { HudView } from '../ui';

/** Stable chip order, so a debuff keeps its HUD slot while it lives. */
const DEBUFF_ORDER: readonly DebuffKind[] = ['slow', 'vulnerable', 'attackSlow', 'pull'];

/** The BOSS plate: name, health share, cut strip and the critical banner countdown. */
export function bossPlate(run: Run, cuts: readonly ShapeName[]): HudView['boss'] {
  const foe = bossEnemy(run), def = bossDef(run);
  if (!foe || !def) return undefined;
  const active = run.boss.tracks.cut.activeCastId;
  const warning = active ? run.boss.warnings.find(w => w.castId === active && w.track === 'cut') : undefined;
  const cardId = warning?.move.cast?.cardId;
  const castIndex = cardId ? run.cards.sealed.indexOf(cardId) : -1;
  return {
    name: def.name,
    hp: Math.max(0, foe.hp / run.boss.maxHp),
    note: run.cards.sealed.length ? `带着你剪掉的 ${run.cards.sealed.length} 张卡` : '',
    cuts,
    castIndex,
    noticeLeft: run.boss.noticeLeft,
  };
}

/** The four debuff chips shown above the life card: kind, shape and exact time left. */
export function hudDebuffs(run: Run): HudView['debuffs'] {
  const maxTime = run.debuffTuning?.maxSeconds ?? 0;
  const live = run.debuffs ?? [];
  return DEBUFF_ORDER
    .map(kind => live.find(d => d.kind === kind))
    .filter((d): d is NonNullable<typeof d> => d !== undefined)
    .map(d => ({ kind: d.kind, shape: debuffShape(d.kind), timeLeft: d.timeLeft, maxTime }));
}
