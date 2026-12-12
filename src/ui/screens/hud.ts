// The battle's standing information. Call update with the whole view whenever it
// may have changed; only what differs is touched.
import type { DebuffKind } from '../../game';
import { ENEMY, type CutMark } from '../../content';
import { rough } from '../../core';
import { BLUE, GOLD, INK, RED, SAGE, at, button, el, label, markIcon, paper, polygon, shape, tape, type ShapeName } from '../paper';
import { dropIn, jolt, slap } from '../motion';

export interface SlotView {
  name: string; level: number; mark: CutMark; sealed: boolean;
  /** Tooltip lines: the card face text first, then the live readout lines (plan U3/KTD3). */
  lines: readonly string[];
  /** Affixes pasted onto the card, as the paper tabs on its icon. */
  affixes: readonly { name: string; short: string }[];
  /** Summon cards only: real seconds until redeploy and the share still to wait. */
  cooldown?: { left: number; ratio: number } | undefined;
}
/** One live debuff chip: its shape and the exact seconds left (KTD12). */
export interface DebuffChip { kind: DebuffKind; shape: ShapeName; timeLeft: number; maxTime: number }
export interface HudView {
  clock: string; layerName: string; level: number;
  /** 0 to 1. */
  xp: number;
  hp: number; maxHp: number; shield: number;
  gold: number; scraps: number;
  /** Held cards. Sealed ones are listed too and take no slot. */
  attack: readonly SlotView[]; support: readonly SlotView[];
  /** hp is 0 to 1; cuts are the marks of the cards the BOSS carries; castIndex highlights the active cut. */
  boss?: { name: string; hp: number; note: string; cuts: readonly CutMark[]; castIndex: number; noticeLeft: number } | undefined;
  /** Debuffs currently on the hero, above the life card. */
  debuffs: readonly DebuffChip[];
  /** Things off the screen worth walking to, such as the portal; angle from the hero in radians. */
  pointers?: readonly { angle: number; text: string; color: 'blue' | 'gold' | 'red' }[] | undefined;
  /** The merchant's announcement countdown, a fixed note under the clock (Area F U5). */
  merchantNote?: string | undefined;
  /** Right edge of a panel on the left side, which left-pointing arrows stay clear of. */
  leftInset?: number;
  /** Frames per second to read out in the top-left corner; absent while the monitor is off. */
  fps?: number;
}

/** The logical stage the HUD is laid out on; the edge-arrow view size (Area F U5). */
const STAGE_W = 1600, STAGE_H = 900;

/**
 * Whether a target outside the screen around the hero earns an edge arrow
 * (Area F U5/KTD6): in view, the thing speaks for itself.
 */
export function wantsPointer(target: { x: number; y: number }, hero: { x: number; y: number }): boolean {
  return Math.abs(target.x - hero.x) > STAGE_W / 2 || Math.abs(target.y - hero.y) > STAGE_H / 2;
}

/** One drawn slot: its view index (for in-place refreshes), face nodes and hover hit area. */
interface SlotRef {
  state: SlotView;
  kind: 'attack' | 'support' | 'sealed';
  index: number;
  hover: HTMLButtonElement;
  levelText: HTMLDivElement;
  cool: HTMLDivElement;
  coolTrack: HTMLDivElement;
  coolFill: HTMLElement;
}

export function makeHud(stage: HTMLElement): { root: HTMLDivElement; update(view: HudView): void } {
  const root = el('hud', stage);
  const bar = (parent: Element, x: number, y: number, w: number, h: number, track: string, color: string) => {
    const node = at(el('bar', parent), x, y, w, h);
    node.style.background = track;
    const fill = document.createElement('i');
    fill.style.background = color;
    node.append(fill);
    return fill;
  };
  const xp = bar(root, 0, 0, 1600, 12, 'rgba(90,72,48,.18)', BLUE);

  const clockCard = paper(root, 40, 38, 236, 108);
  const clock = label(clockCard.face, '', 22, 8, 'num s58');
  const layer = label(clockCard.face, '', 24, 76, 'serif mid s16');
  layer.style.letterSpacing = '2px';
  tape(root, 158, 40, 84, -0.04);

  // The frame readout the performance monitor turns on: top-left corner, below
  // the experience bar and above the clock card, which starts at y 38 (R9).
  const fpsCard = paper(root, 8, 14, 104, 22, { lift: 2, jag: 0.5 });
  const fpsText = label(fpsCard.face, '', 52, 2, 'num s14', 'center');
  fpsCard.box.style.display = 'none';

  // The merchant's announcement countdown, a fixed paper note under the clock
  // (Area F U5): while he is only announced he has no spot worth an arrow yet.
  const noteLayer = el('', root);
  let noteKey = '\u0000';
  function merchantNote(text: string) {
    if (text === noteKey) return;
    noteKey = text;
    noteLayer.replaceChildren();
    if (!text) return;
    const piece = paper(noteLayer, 40, 154, 236, 36, { color: GOLD, lift: 4, jag: 1.2 });
    piece.box.classList.add('merchant-note');
    label(piece.face, text, 118, 9, 'serif s16', 'center');
  }

  const levelCard = paper(root, 752, 30, 96, 44, { color: INK, lift: 5 });
  const level = label(levelCard.face, '', 48, 4, 'num light s28', 'center');

  const purse = paper(root, 1262, 38, 296, 62);
  paper(purse.face, 20, 21, 20, 20, { color: GOLD, lift: 2, jag: 0.4 });
  const gold = label(purse.face, '', 52, 11, 'num s32');
  shape(purse.face, 'tri', 206, 31, 16, '#8A7F70', 3);
  const scraps = label(purse.face, '', 232, 11, 'num s32');

  const life = paper(root, 40, 818, 330, 56);
  const hp = bar(life.face, 20, 22, 200, 14, '#DDD3BC', RED);
  const hpText = label(life.face, '', 314, 14, 'num s21', 'right');

  // Four debuff chips fixed above the life card: a 32px icon and a remaining-time sliver.
  const debuffLayer = el('hud-debuffs', root);
  const debuffPool = Array.from({ length: 4 }, (_, i) => {
    const chip = paper(debuffLayer, 40 + 44 * i, 778, 32, 32, { lift: 3, jag: 0.8 });
    const icon = el('', chip.face);
    const fill = bar(chip.face, 3, 28, 26, 3, '#DDD3BC', RED);
    fill.style.transformOrigin = 'left';
    return { box: chip.box, icon, fill, kind: '' };
  });

  const arrows = el('', root);
  const arrowPool: { node: HTMLDivElement; head: HTMLDivElement; text: HTMLDivElement; color: string }[] = [];
  function point(list: NonNullable<HudView['pointers']>, leftInset = 0) {
    // Half the plate's width plus a gap, when something sits on the left.
    const leftReach = leftInset > 0 ? 800 - leftInset - 60 : 690;
    while (arrowPool.length < list.length) {
      const node = at(el('', arrows), 0, 0, 0, 0);
      const head = at(el('', node), 0, 0);
      const plate = paper(node, -52, 30, 104, 34, { lift: 4, jag: 1 });
      arrowPool.push({ node, head, text: label(plate.face, '', 52, 6, 'serif s16', 'center'), color: '' });
    }
    arrowPool.forEach((arrow, i) => {
      const item = list[i];
      arrow.node.style.display = item ? '' : 'none';
      if (!item) return;
      if (arrow.color !== item.color) {
        arrow.color = item.color;
        arrow.head.replaceChildren();
        shape(arrow.head, 'arrow', 0, 0, 24, { blue: BLUE, gold: GOLD, red: RED }[item.color], 6).classList.add('nudge');
      }
      // On the edge of a box inside the screen, clear of the corners' panels.
      const c = Math.cos(item.angle), s = Math.sin(item.angle), far = Math.min((c < 0 ? leftReach : 690) / Math.abs(c), 270 / Math.abs(s));
      arrow.node.style.translate = `${800 + c * far}px ${450 + s * far}px`;
      arrow.head.style.rotate = `${item.angle}rad`;
      arrow.text.textContent = item.text;
    });
  }

  const slots = el('hud-slots', root), bossLayer = el('boss', root), tip = el('hud-tip', root);
  const affixSeen = new Map<string, number>();
  let slotKey = '', bossKey = '', bossName = '', last: HudView | undefined;
  let bossBar: HTMLElement | undefined, bossNotice: HTMLDivElement | undefined;
  let bossSlots: HTMLDivElement[] = [];
  let bossCast = -2, bossNoticeOn: boolean | undefined;

  // One persistent tooltip: a hover only moves/refills it, so its nodes survive
  // live number changes (plan U3/KTD3).
  const tipPanel = paper(tip, 0, 0, 360, 96, { lift: 10, jag: 1.4 });
  tipPanel.box.style.display = 'none';
  tipPanel.box.style.zIndex = '40';
  // Rows stack in normal flow: a long card-face line wraps and pushes the live
  // numbers down instead of overlapping them (M1 review B2).
  const tipBody = at(el('', tipPanel.face), 16, 12, 328);
  Object.assign(tipBody.style, { display: 'flex', flexDirection: 'column', gap: '4px' });
  const tipHeader = el('t serif s18', tipBody);
  tipHeader.style.whiteSpace = 'pre-line';
  const tipLinePool: HTMLDivElement[] = [];
  let tipOwner: SlotRef | null = null;
  let tipSignature = '';
  let slotRefs: SlotRef[] = [];

  function refreshTip(ref: SlotRef) {
    const slot = ref.state;
    const lines = slot.lines;
    const left = Math.max(8, Math.min((parseFloat(ref.hover.style.left) || 0) - 20, 1600 - 368));
    // The bottom edge stays fixed above the hovered row; the paper grows upwards.
    // A sealed row (y=736) lifts the tip clear of the card being read.
    const bottom = Math.min(770, (parseFloat(ref.hover.style.top) || 0) - 8);
    // RK3: live numbers refresh often, so leave the DOM and clip path alone until
    // the words, the level or the anchor actually change.
    const signature = JSON.stringify([slot.name, slot.level, slot.sealed, lines, left, bottom]);
    if (signature === tipSignature) return;
    tipSignature = signature;
    tipHeader.textContent = `${slot.name}　Lv.${slot.level}${slot.sealed ? '（已归 BOSS）' : ''}`;
    while (tipLinePool.length < lines.length) {
      const node = el('t s16 mid', tipBody);
      node.style.whiteSpace = 'pre-line';
      node.style.lineHeight = '20px';
      tipLinePool.push(node);
    }
    tipLinePool.forEach((node, i) => {
      node.textContent = lines[i] ?? '';
      node.style.display = i < lines.length ? '' : 'none';
    });
    // Measure the flowed content; the fake-DOM unit test has no layout, so keep a
    // deterministic fallback there (22px header + 24px per line).
    const measured = tipBody.offsetHeight;
    const height = 24 + (Number.isFinite(measured) && measured > 0 ? measured : 22 + lines.length * 24);
    at(tipPanel.box, left, bottom - height, 360, height);
    tipPanel.face.style.clipPath = polygon(rough([[0, 0], [360, 0], [360, height], [0, height]], 1.4));
  }

  function showTip(ref: SlotRef) {
    tipOwner = ref;
    tipPanel.box.style.display = '';
    refreshTip(ref);
  }

  function hideTip(ref: SlotRef) {
    if (tipOwner !== ref) return;
    tipOwner = null;
    tipPanel.box.style.display = 'none';
  }

  /** Applies the live summon countdown and tooltip text without rebuilding a slot.
   *  The countdown takes the level's place while it runs, so the two never overlap. */
  function syncSlot(ref: SlotRef) {
    const cooldown = ref.state.cooldown;
    const on = cooldown !== undefined && cooldown.left > 0;
    ref.levelText.style.display = on ? 'none' : '';
    ref.cool.style.display = on ? '' : 'none';
    ref.cool.textContent = on ? `${cooldown.left.toFixed(1)}s` : '';
    ref.cool.setAttribute('data-left', on ? cooldown.left.toFixed(2) : '');
    ref.coolTrack.style.display = on ? '' : 'none';
    ref.coolFill.style.transform = `scaleX(${on ? Math.max(0, Math.min(1, cooldown.ratio)) : 0})`;
  }

  function drawSlot(slot: SlotView, kind: SlotRef['kind'], index: number, x: number, y: number) {
    const card = paper(slots, x, y, 44, 52, { color: slot.sealed ? '#CFC6B2' : '#FBF7EC', lift: 4, jag: 0.9, rotate: ((index % 3) - 1) * 0.03 });
    markIcon(card.face, slot.mark, 22, 21, 11, 2);
    const levelText = label(card.face, slot.sealed ? '封' : `${slot.level}`, 22, 33, slot.sealed ? 'serif red s14' : 'num s14', 'center');
    const cool = label(card.face, '', 22, 32, 'num s14 cool', 'center');
    cool.style.display = 'none';
    const coolTrack = at(el('cool-track', card.face), 4, 47, 36, 3);
    coolTrack.style.background = 'rgba(32,27,23,.14)';
    coolTrack.style.display = 'none';
    const coolFill = document.createElement('i');
    coolFill.style.display = 'block';
    coolFill.style.height = '3px';
    coolFill.style.background = RED;
    coolFill.style.transformOrigin = 'left';
    coolTrack.append(coolFill);
    // Each affix is a small taped paper tab on the icon's lower right; one newly pasted slaps down.
    const seen = affixSeen.get(slot.name);
    slot.affixes.slice(0, 2).forEach((affix, i) => {
      const tab = paper(card.face, 26, 16 + i * 13, 17, 12, { color: '#F4E7B8', lift: 1, jag: 0.4, rotate: i === 0 ? -0.1 : 0.08 });
      const mark = label(tab.face, affix.short, 8.5, 1, 'serif', 'center');
      Object.assign(mark.style, { fontSize: '10px', lineHeight: '10px', fontWeight: '700' });
      tape(tab.box, 3, -3, 10, -0.05);
      if (seen !== undefined && slot.affixes.length > seen && i === slot.affixes.length - 1) void slap(tab.box);
    });
    affixSeen.set(slot.name, slot.affixes.length);
    const hover = button(slots, x, y, 44, 52, '');
    hover.tabIndex = 0;
    hover.setAttribute('aria-label', slot.name);
    const ref: SlotRef = { state: slot, kind, index, hover, levelText, cool, coolTrack, coolFill };
    hover.onmouseenter = hover.onfocus = () => showTip(ref);
    hover.onmouseleave = hover.onblur = () => hideTip(ref);
    slotRefs.push(ref);
    syncSlot(ref);
  }

  function drawSlots(view: HudView) {
    slots.replaceChildren();
    slotRefs = [];
    if (tipOwner) { tipOwner = null; tipPanel.box.style.display = 'none'; }
    const row = (list: readonly SlotView[], title: string, x: number, kind: 'attack' | 'support') => {
      const held = list.filter(s => !s.sealed);
      label(slots, `${title} ${held.length}/6`, x, 792, 'serif mid s16');
      for (let i = 0; i < 6; i++) {
        const cx = x + i * 50, slot = held[i];
        if (!slot) { at(el('', slots), cx, 822, 42, 50).style.border = '1.5px dashed rgba(32,27,23,.35)'; continue; }
        drawSlot(slot, kind, i, cx, 822);
      }
    };
    // Sealed cards get their own row above the held rows, clear of both the
    // support row and the bottom-left debuff chips (plan U3/KTD3).
    const sealed = [...view.attack.filter(s => s.sealed), ...view.support.filter(s => s.sealed)];
    if (sealed.length > 0) {
      label(slots, `已归 BOSS ${sealed.length}`, 420, 706, 'serif red s16');
      sealed.forEach((slot, i) => drawSlot(slot, 'sealed', i, 420 + i * 50, 736));
    }
    row(view.attack, '▲ 攻击', 420, 'attack');
    row(view.support, '■ 辅助', 880, 'support');
  }

  /** Re-points every drawn slot at the current view values, then refreshes its live text. */
  function syncSlots(view: HudView) {
    const lists: Record<SlotRef['kind'], readonly SlotView[]> = {
      attack: view.attack.filter(s => !s.sealed),
      support: view.support.filter(s => !s.sealed),
      sealed: [...view.attack.filter(s => s.sealed), ...view.support.filter(s => s.sealed)],
    };
    for (const ref of slotRefs) {
      const next = lists[ref.kind][ref.index];
      if (!next) continue;
      ref.state = next;
      syncSlot(ref);
      if (tipOwner === ref) refreshTip(ref);
    }
  }

  /** Builds the plate for one BOSS: name, life, cut strip and the hidden critical banner. */
  function buildBossPlate(boss: NonNullable<HudView['boss']>) {
    bossLayer.replaceChildren();
    bossBar = undefined;
    bossNotice = undefined;
    bossSlots = [];
    const plate = paper(bossLayer, 560, 92, 480, 82, { lift: 6 });
    label(plate.face, boss.name, 240, 10, 'serif s21', 'center').style.letterSpacing = '5px';
    bossBar = bar(plate.face, 24, 46, 432, 10, '#DDD3BC', RED);
    label(plate.face, boss.note, 240, 60, 'mid s14', 'center');
    // Six cut slots under the plate; the cast in progress is highlighted in place.
    // Each slot wears the cut card's own icon and reads out its name on hover (U11).
    boss.cuts.slice(0, 6).forEach((mark, i) => {
      const x = 560 + i * 52, y = 182, tilt = ((i % 3) - 1) * 0.14;
      const scrap = paper(bossLayer, x, y, 42, 52, { lift: 5, rotate: tilt });
      markIcon(scrap.face, mark, 21, 26, 12, 2);
      scrap.box.title = mark.name;
      scrap.box.setAttribute('aria-label', mark.name);
      // Paper is click-through by default; the sticker takes the pointer so hovering
      // it reads out the cut card's name (plan U11).
      scrap.box.style.pointerEvents = 'auto';
      tape(bossLayer, x + 21, y + 1, 30, tilt * 2);
      bossSlots.push(scrap.box);
    });
    // The 50% banner sits below the cut strip, so its one-second life never covers slots 5/6.
    const tag = paper(bossLayer, 764, 240, 72, 26, { lift: 4, rotate: -0.03 });
    label(tag.face, '临界', 36, 2, 'serif red s18', 'center').style.letterSpacing = '3px';
    bossNotice = tag.box;
  }

  /** Updates cast highlight and banner visibility without touching the plate's nodes. */
  function markBoss(boss: NonNullable<HudView['boss']>) {
    if (boss.castIndex !== bossCast) {
      bossCast = boss.castIndex;
      bossSlots.forEach((box, i) => {
        const on = i === boss.castIndex;
        box.style.scale = on ? '1.15' : '';
        box.style.outline = on ? `3px solid ${RED}` : '';
        box.style.outlineOffset = on ? '1px' : '';
        box.style.zIndex = on ? '2' : '';
      });
    }
    const on = boss.noticeLeft > 0;
    if (bossNotice && on !== bossNoticeOn) {
      bossNoticeOn = on;
      bossNotice.style.display = on ? '' : 'none';
    }
  }

  return {
    root,
    update(view) {
      point(view.pointers ?? [], view.leftInset);
      merchantNote(view.merchantNote ?? '');
      xp.style.transform = `scaleX(${view.xp})`;
      clock.textContent = view.clock;
      layer.textContent = view.layerName;
      const fps = view.fps;
      fpsCard.box.style.display = fps === undefined ? 'none' : '';
      fpsText.textContent = fps === undefined ? '' : `${Math.round(fps)} 帧`;
      level.textContent = `LV ${view.level}`;
      gold.textContent = `${view.gold}`;
      scraps.textContent = `×${view.scraps}`;
      if (last && view.level > last.level) void slap(levelCard.box);
      if (last && view.hp < last.hp) void jolt(life.box, 7);
      hp.style.transform = `scaleX(${Math.max(0, view.hp / view.maxHp)})`;
      hpText.textContent = `${Math.ceil(view.hp)}${view.shield > 0 ? ` +${Math.ceil(view.shield)}` : ''}`;
      life.face.classList.toggle('low', view.hp / view.maxHp < 0.3);
      // Rebuild only when structure changes; labels, numbers and cooldowns update in place.
      const structure = (list: readonly SlotView[]) => list.map(s => [s.name, s.level, s.mark, s.sealed, s.affixes.map(a => a.short)]);
      const nextSlots = JSON.stringify([structure(view.attack), structure(view.support)]);
      if (nextSlots !== slotKey) { slotKey = nextSlots; drawSlots(view); }
      syncSlots(view);
      const boss = view.boss;
      // Only a first appearance or a different BOSS rebuilds the plate and replays dropIn.
      // Cast switches and the critical banner are updated in place (M3 review B6).
      const nextBoss = boss ? JSON.stringify([boss.name, boss.cuts]) : '';
      if (nextBoss !== bossKey) {
        bossKey = nextBoss;
        const switched = boss !== undefined && boss.name !== bossName;
        bossName = boss?.name ?? '';
        bossCast = -2;
        bossNoticeOn = undefined;
        if (boss) {
          buildBossPlate(boss);
          if (switched) void dropIn(bossLayer);
        } else {
          bossLayer.replaceChildren();
          bossBar = undefined;
          bossNotice = undefined;
          bossSlots = [];
        }
      }
      if (boss) {
        markBoss(boss);
        if (bossBar) bossBar.style.transform = `scaleX(${boss.hp})`;
      }
      view.debuffs.forEach((chip, i) => {
        const slot = debuffPool[i];
        if (!slot) return;
        slot.box.style.display = '';
        if (slot.kind !== chip.kind) {
          slot.kind = chip.kind;
          slot.icon.replaceChildren();
          shape(slot.icon, chip.shape, 16, 13, 10, ENEMY.debuffs[chip.kind], 1);
          slot.fill.style.background = ENEMY.debuffs[chip.kind];
        }
        slot.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, chip.timeLeft / Math.max(1e-6, chip.maxTime)))})`;
      });
      for (let i = view.debuffs.length; i < debuffPool.length; i++) debuffPool[i]!.box.style.display = 'none';
      last = view;
    },
  };
}
