// The battle's standing information. Call update with the whole view whenever it
// may have changed; only what differs is touched.
import type { DebuffKind } from '../../game';
import { BLUE, GOLD, INK, RED, SAGE, at, button, el, label, paper, scissors, shape, tape, type ShapeName } from '../paper';
import { dropIn, jolt, slap } from '../motion';

export interface SlotView { name: string; level: number; shape: ShapeName; sealed: boolean; detail: string }
/** One live debuff chip: its shape and the exact seconds left (KTD12). */
export interface DebuffChip { kind: DebuffKind; shape: ShapeName; timeLeft: number; maxTime: number }
export interface HudView {
  clock: string; layerName: string; level: number;
  /** 0 to 1. */
  xp: number;
  hp: number; maxHp: number; shield: number;
  gold: number; cuts: number;
  /** Held cards. Sealed ones are listed too and take no slot. */
  attack: readonly SlotView[]; support: readonly SlotView[];
  /** hp is 0 to 1; cuts are the shapes of the cards the BOSS carries; castIndex highlights the active cut. */
  boss?: { name: string; hp: number; note: string; cuts: readonly ShapeName[]; castIndex: number; noticeLeft: number } | undefined;
  /** Debuffs currently on the hero, above the life card. */
  debuffs: readonly DebuffChip[];
  /** Things off the screen worth walking to, such as the portal; angle from the hero in radians. */
  pointers?: readonly { angle: number; text: string; color: 'blue' | 'gold' | 'red' }[] | undefined;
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

  const levelCard = paper(root, 752, 30, 96, 44, { color: INK, lift: 5 });
  const level = label(levelCard.face, '', 48, 4, 'num light s28', 'center');

  const purse = paper(root, 1262, 38, 296, 62);
  paper(purse.face, 20, 21, 20, 20, { color: GOLD, lift: 2, jag: 0.4 });
  const gold = label(purse.face, '', 52, 11, 'num s32');
  const blades = at(scissors(purse.face), 196, 31);
  blades.style.scale = '.28';
  const cuts = label(purse.face, '', 224, 11, 'num s32');

  const life = paper(root, 40, 818, 330, 56);
  const hp = bar(life.face, 20, 22, 200, 14, '#DDD3BC', RED);
  const hpText = label(life.face, '', 314, 14, 'num s21', 'right');

  // Four debuff chips fixed above the life card: a 32px icon and a remaining-time sliver.
  const debuffLayer = el('', root);
  const debuffPool = Array.from({ length: 4 }, (_, i) => {
    const chip = paper(debuffLayer, 40 + 44 * i, 778, 32, 32, { lift: 3, jag: 0.8 });
    const icon = el('', chip.face);
    const fill = bar(chip.face, 3, 28, 26, 3, '#DDD3BC', RED);
    fill.style.transformOrigin = 'left';
    return { box: chip.box, icon, fill, kind: '' };
  });

  const arrows = el('', root);
  const arrowPool: { node: HTMLDivElement; head: HTMLDivElement; text: HTMLDivElement; color: string }[] = [];
  function point(list: NonNullable<HudView['pointers']>) {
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
      const c = Math.cos(item.angle), s = Math.sin(item.angle), far = Math.min(690 / Math.abs(c), 270 / Math.abs(s));
      arrow.node.style.translate = `${800 + c * far}px ${450 + s * far}px`;
      arrow.head.style.rotate = `${item.angle}rad`;
      arrow.text.textContent = item.text;
    });
  }

  const slots = el('', root), bossLayer = el('boss', root), tip = el('', root);
  let slotKey = '', bossKey = '', bossName = '', last: HudView | undefined;
  let bossBar: HTMLElement | undefined, bossNotice: HTMLDivElement | undefined;
  let bossSlots: HTMLDivElement[] = [];
  let bossCast = -2, bossNoticeOn: boolean | undefined;

  function drawSlots(view: HudView) {
    slots.replaceChildren();
    tip.replaceChildren();
    const row = (list: HudView['attack'], title: string, x: number, color: string) => {
      const held = list.filter(s => !s.sealed).length;
      label(slots, `${title} ${held}/6`, x, 792, 'serif mid s16');
      const empty = Math.max(0, 6 - held);
      for (let i = 0; i < list.length + empty; i++) {
        const cx = x + i * 50, slot = list[i];
        if (!slot) { at(el('', slots), cx, 822, 42, 50).style.border = '1.5px dashed rgba(32,27,23,.35)'; continue; }
        const card = paper(slots, cx, 822, 44, 52, { color: slot.sealed ? '#CFC6B2' : '#FBF7EC', lift: 4, jag: 0.9, rotate: ((i % 3) - 1) * 0.03 });
        shape(card.face, slot.shape, 22, 21, 11, color, 2);
        label(card.face, slot.sealed ? '封' : `${slot.level}`, 22, 33, slot.sealed ? 'serif red s14' : 'num s14', 'center');
        const hover = button(slots, cx, 822, 44, 52, '');
        hover.setAttribute('aria-label', slot.name);
        hover.onmouseenter = hover.onfocus = () => {
          tip.replaceChildren();
          const note = paper(tip, Math.min(cx - 20, 1240), 670, 330, 100);
          label(note.face, `${slot.name}　Lv.${slot.level}${slot.sealed ? '（已归 BOSS）' : ''}`, 20, 16, 'serif s18');
          label(note.face, slot.detail, 20, 56, 's16 mid');
        };
        hover.onmouseleave = hover.onblur = () => tip.replaceChildren();
      }
    };
    row(view.attack, '▲ 攻击', 420, BLUE);
    row(view.support, '■ 辅助', 880, SAGE);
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
    boss.cuts.slice(0, 6).forEach((name, i) => {
      const x = 560 + i * 52, y = 182, tilt = ((i % 3) - 1) * 0.14;
      const scrap = paper(bossLayer, x, y, 42, 52, { lift: 5, rotate: tilt });
      shape(scrap.face, name, 21, 26, 12, BLUE, 2);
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
      point(view.pointers ?? []);
      xp.style.transform = `scaleX(${view.xp})`;
      clock.textContent = view.clock;
      layer.textContent = view.layerName;
      level.textContent = `LV ${view.level}`;
      gold.textContent = `${view.gold}`;
      cuts.textContent = `×${view.cuts}`;
      if (last && view.level > last.level) void slap(levelCard.box);
      if (last && view.hp < last.hp) void jolt(life.box, 7);
      hp.style.transform = `scaleX(${Math.max(0, view.hp / view.maxHp)})`;
      hpText.textContent = `${Math.ceil(view.hp)}${view.shield > 0 ? ` +${Math.ceil(view.shield)}` : ''}`;
      life.face.classList.toggle('low', view.hp / view.maxHp < 0.3);
      const nextSlots = JSON.stringify([view.attack, view.support]);
      if (nextSlots !== slotKey) { slotKey = nextSlots; drawSlots(view); }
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
          shape(slot.icon, chip.shape, 16, 13, 10, BLUE, 1);
        }
        slot.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, chip.timeLeft / Math.max(1e-6, chip.maxTime)))})`;
      });
      for (let i = view.debuffs.length; i < debuffPool.length; i++) debuffPool[i]!.box.style.display = 'none';
      last = view;
    },
  };
}
