// The level-up choice and the cut: the game's signature moment. The shapes and
// timing follow art/art-direction.html, style B.
import { BLUE, CARD, GOLD, INK, ORANGE, PAPER, TABLE, at, bossFigure, button, el, faceMark, hash, label, paper, polygon, scissors, scissorsCursor, scrapAt, shape, sheet, tape, type FaceMark, type Point, type ShapeName } from '../paper';
import { EASE, dropIn, jolt, lay, move, slap, slideDown, slideUp } from '../motion';
import type { CutMark } from '../../content';
import { cardLayout, digitIndex, type CardLayout } from './cards-layout';

export interface OfferView {
  name: string; kind: string; levelText: string; core: string; next: string;
  /** The card's own icon mark, or a plain shape for supplies (plan U11). */
  face: FaceMark;
  /** What the BOSS does with it. */
  boss: string;
  /** Already held: cutting it asks a second time. */
  owned: boolean;
  /** What cutting it pays, shown on the card before the player decides. */
  gain: string;
  /** A short highlight such as the starting weapon's school. */
  tag?: string;
  /** The confirm dialog's lines: what cutting this card really does (plan U4). */
  cutLines: readonly string[];
  /** False for fallback supplies, which the scissors never touch. */
  cuttable: boolean;
}
export interface ChoiceView {
  offers: readonly OfferView[]; canCut: boolean; scraps: number; gold: number; rerollCost: number;
  /** Replaces the headline, e.g. for an elite reward. */
  title?: string;
  /** An elite's free reward rather than a level-up. */
  elite?: boolean;
  /** Set after this choice's one cut: what it paid. No more cutting or rerolling, only the pick. */
  cutDone?: string;
  /** Set while the last paste can still be taken back: the button's words and the seconds it stays. */
  undo?: { text: string; seconds: number };
  /** The marks of the cards the BOSS already carries. */
  bossCuts: readonly CutMark[];
  /** First-run notes, shown in one strip inside this sheet; absent once read (plan KTD13).
   *  `notice` carries the 悟道 result strip (KTD5). */
  hints?: { readonly upgrade?: string; readonly cut?: string; readonly notice?: string };
}
export type Choice = { kind: 'take' | 'cut'; index: number } | { kind: 'reroll' } | { kind: 'undo' };

/** Logical card art size; drawCard always paints in this space, then scales to fit. */
const W = 390, H = 560;
const BOSS: Point = [800, 520], BOSS_R = 170;
/** The slit runs from top-right (W, RIGHT) to bottom-left (0, LEFT) on the logical card. */
const LEFT = 282, RIGHT = 130;
/** Travel angle of the cut stroke: from top-right to bottom-left. */
export const CUT_ANGLE = Math.atan2(LEFT - RIGHT, -W);

/** A wrapper that scales the logical card art down to the laid-out card size. */
function scaledInner(parent: HTMLElement, scale: number): HTMLDivElement {
  const inner = at(el('', parent), 0, 0, W, H);
  inner.style.transformOrigin = '0 0';
  inner.style.transform = `scale(${scale})`;
  return inner;
}

/** Shrinks a wrapped text node's font until its lines fit the box, so the compiled cut
 *  copy (real numbers now) always stays on its paper. */
function fitText(node: HTMLDivElement, width: number, height: number, max: number, min: number): void {
  let size = max;
  node.style.fontSize = `${size}px`;
  while (size > min && (node.scrollHeight > height || node.scrollWidth > width)) {
    size -= 1;
    node.style.fontSize = `${size}px`;
  }
}

/** Shrinks stacked text nodes together until their flex container fits maxH without overlap or clipping. */
function fitStack(box: HTMLDivElement, maxH: number, nodes: readonly HTMLDivElement[], sizes: readonly number[], min: number): void {
  const current = sizes.slice();
  const apply = () => nodes.forEach((n, i) => { n.style.fontSize = `${current[i]!}px`; });
  apply();
  while (box.scrollHeight > maxH && current.some(s => s > min)) {
    for (let i = 0; i < current.length; i++) if (current[i]! > min) current[i] = current[i]! - 1;
    apply();
  }
}

function drawCard(parent: HTMLElement, offer: OfferView, index: number): void {
  const f = paper(parent, 0, 0, W, H, { lift: 12, jag: 2 }).face;
  el('dashed', f);
  label(f, `${index + 1}`, 34, 22, 'num s46');
  label(f, offer.kind, W - 34, 30, 'serif mid s16', 'right');
  label(f, offer.levelText, W - 34, 56, 'num s18', 'right');
  // One neutral backing for every offer: school colours must read the same at
  // any seat (review P1-2), so no gold/orange/green rotation under the icon.
  paper(f, W / 2 - 74, 84, 148, 148, { color: PAPER, lift: 4, jag: 2, rotate: [-0.05, 0.04, -0.03][index % 3]! });
  faceMark(f, offer.face, W / 2, 158, 46, BLUE, 8, [-0.1, 0.12, 0][index % 3]!).classList.add('breathe');
  if (offer.tag) label(f, offer.tag, 34, 84, 'serif red s18');
  label(f, offer.name, W / 2, 246, 'serif s46', 'center');
  const body = at(el('', f), 24, 304, W - 48, 118);
  Object.assign(body.style, { display: 'flex', flexDirection: 'column', gap: '6px', overflow: 'hidden' });
  const core = el('t wrap s18', body, offer.core);
  const next = el('t wrap s16 mid', body, offer.next);
  fitStack(body, 118, [core, next], [18, 16], 11);
  const warn = paper(f, 28, 424, W - 56, 118, { color: INK, lift: 3, jag: 2.4 });
  if (offer.gain) fitText(at(el('t wrap light s16', warn.face, offer.gain), 16, 12, W - 88), W - 88, 38, 16, 10);
  fitText(at(el('t wrap serif coral s16', warn.face, offer.cuttable ? `BOSS 会学：${offer.boss}` : offer.boss), 16, 56, W - 88), W - 88, 54, 16, 10);
}

/** One half of a card, above or below the slit. */
function half(parent: HTMLElement, offer: OfferView, index: number, top: boolean, layout: CardLayout): HTMLDivElement {
  const piece = at(el('', parent), layout.x[index]!, layout.y, layout.cardW, layout.cardH);
  const outline: Point[] = top
    ? [[-40, -40], [W + 40, -40], [W + 40, RIGHT - 3], [-40, LEFT - 3]]
    : [[-40, LEFT + 3], [W + 40, RIGHT + 3], [W + 40, H + 40], [-40, H + 40]];
  const clip = at(el('', scaledInner(piece, layout.scale)), 0, 0, W, H);
  clip.style.clipPath = polygon(outline);
  drawCard(clip, offer, index);
  return piece;
}

/** Paper crumbs thrown out along the slit. */
function crumbs(layer: HTMLElement, x: number, layout: CardLayout): void {
  const { cardW, y, scale } = layout;
  for (let i = 0; i < 26; i++) {
    const k = hash(i);
    const bit = shape(layer, 'tri', x + k * cardW, y + LEFT * scale + k * (RIGHT - LEFT) * scale, (4 + hash(i + 40) * 8) * scale, [CARD, ORANGE, CARD, BLUE][i % 4]!, 4);
    const a = hash(i + 80) * Math.PI * 2, v = 80 + hash(i + 120) * 220, dx = Math.cos(a) * v, dy = Math.sin(a) * v;
    void move(bit, [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) rotate(${a * 3}rad)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx * 1.3}px,${dy + 300}px) rotate(${a * 6}rad)`, opacity: 0 },
    ], 900 + hash(i) * 500).then(() => bit.remove());
  }
}

/** The scissors cross the card, it falls apart and its shape flies to the BOSS. */
async function cutAway(layer: HTMLElement, cards: readonly HTMLElement[], offer: OfferView, index: number, carried: readonly CutMark[], layout: CardLayout): Promise<void> {
  const card = cards[index]!;
  const { cardW, y, scale } = layout;
  const x = layout.x[index]!;
  const blades = at(scissors(layer), 0, 0);
  blades.style.scale = '1';
  blades.classList.add('snip');
  const on = (k: number) => `translate(${x + cardW + 90 - k * (cardW + 100)}px, ${y + RIGHT * scale - 16 + k * (LEFT - RIGHT) * scale}px) rotate(${CUT_ANGLE}rad) scale(1.25)`;
  await move(blades, [{ transform: `translate(${x + cardW + 700}px, ${y - 400}px) rotate(${CUT_ANGLE + 0.5}rad) scale(1.25)` }, { transform: on(0) }], 420);
  const slit = at(el('', layer), x + cardW, y + RIGHT * scale, Math.hypot(cardW, (LEFT - RIGHT) * scale), 5);
  Object.assign(slit.style, { background: TABLE, transformOrigin: '0 50%', rotate: `${CUT_ANGLE}rad` });
  layer.append(blades);
  void move(slit, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 620, 'linear');
  await move(blades, [{ transform: on(0) }, { transform: on(1) }], 620, 'linear');

  const upper = half(layer, offer, index, true, layout), lower = half(layer, offer, index, false, layout);
  card.remove();
  slit.remove();
  layer.append(blades);
  void jolt(layer, 12);
  void move(blades, [{ transform: on(1), opacity: 1 }, { transform: `translate(${x - 260}px, ${y + LEFT * scale + 180}px) rotate(${CUT_ANGLE}rad) scale(1.25)`, opacity: 0 }], 520);
  void move(upper, [{ transform: 'none' }, { transform: 'translate(36px,-64px) rotate(7deg)', offset: 0.35 }, { transform: 'translate(120px,820px) rotate(24deg)' }], 1300, EASE.inOut);
  void move(lower, [{ transform: 'none' }, { transform: 'translate(-30px,34px) rotate(-5deg)', offset: 0.35 }, { transform: 'translate(-90px,860px) rotate(-17deg)' }], 1300, EASE.inOut, 80);
  crumbs(layer, x, layout);

  // The other cards leave, the BOSS comes up, and the card's shape is taped onto it.
  cards.forEach((other, i) => { if (i !== index) void move(other, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${i < index ? -260 : 260}px, 220px) rotate(${i < index ? -12 : 12}deg)` }], 420, EASE.inOut, 150); });
  const boss = bossFigure(layer, BOSS[0], BOSS[1], BOSS_R, carried);
  void move(boss, [{ opacity: 0, transform: 'translateY(520px) rotate(-25deg) scale(.6)' }, { opacity: 1, transform: 'none' }], 640, EASE.back, 420);
  const land = scrapAt(carried.length, BOSS_R);
  const flyer = at(el('', layer), x + cardW / 2, y + 170 * scale, 0, 0);
  const scrap = paper(flyer, -43, -54, 86, 108, { lift: 12, jag: 1.4 });
  faceMark(scrap.face, offer.face, 43, 55, 25, BLUE, 3);
  const dx = BOSS[0] + land.x - x - cardW / 2, dy = BOSS[1] + land.y - y - 170 * scale, turn = 360 + (land.tilt * 180) / Math.PI;
  await move(flyer, Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return { transform: `translate(${dx * t}px, ${dy * t - Math.sin(t * Math.PI) * 230}px) rotate(${t * turn}deg) scale(${1 + Math.sin(t * Math.PI) * 0.55 - t * 0.35})` };
  }), 900, EASE.inOut, 760);
  tape(flyer, 0, -54, 52, -0.1);
  void jolt(layer, 14);
  void jolt(boss, 22);
  const banner = at(el('', layer), 0, 0, 1600, 0);
  banner.style.transformOrigin = '800px 780px';
  label(paper(banner, 560, 750, 480, 62, { color: INK, lift: 10 }).face, `BOSS 学会了「${offer.name}」`, 240, 16, 'serif light s21', 'center');
  await slap(banner);
  await move(banner, [{ opacity: 1 }, { opacity: 1 }], 1000);
}

/**
 * Shows the choice and resolves with what the player did, as the last paper
 * starts leaving. Keys: 1–6 choose, X takes up or puts down the scissors, R rerolls.
 */
export async function showChoice(stage: HTMLElement, view: ChoiceView): Promise<Choice> {
  const { screen, layer } = await sheet(stage);
  // The cutting cursor comes from the extracted scissors icon (plan U4).
  layer.style.setProperty('--scissors-cursor', scissorsCursor());
  return new Promise(resolve => {
    const head = at(el('', layer), 0, 0);
    const strip = paper(head, 70, 56, 1460, 134, { lift: 10, jag: 2 });
    tape(head, 120, 58, 120, -0.35);
    tape(head, 1486, 60, 120, 0.32);
    const done0 = view.cutDone !== undefined;
    label(strip.face, done0 ? '再挑一张' : view.title ?? '剪，还是留？', 42, 26, 'serif s64');
    label(strip.face, done0 ? view.cutDone! : view.elite ? '打倒精英的奖励：免费挑一张。' : '选一张让自己变强；', 540, 34, 'serif s21');
    label(strip.face, done0 ? (view.undo ? `从剩下的里面选一张带走；${view.undo.seconds} 秒内可以撤销刚才的贴纸。` : '从剩下的里面选一张带走。') : '也可以先剪一张没拿过的卡，把它的词条贴到你的卡上。', 540, 74, 'serif red s21');
    label(strip.face, '碎纸', 1240, 54, 'serif mid s21');
    label(strip.face, `×${view.scraps}`, 1350, 28, 'num s58', 'center');
    const hints = [view.hints?.upgrade, view.hints?.cut, view.hints?.notice].filter((text): text is string => Boolean(text)).join('　·　');
    if (hints) {
      const note = paper(layer, 380, 198, 840, 34, { color: GOLD, lift: 4, jag: 1.4 });
      note.box.classList.add('choice-hint');
      label(note.face, hints, 420, 8, 'serif s16', 'center');
    }
    void dropIn(head, 120);

    if (view.elite) strip.box.classList.add('choice-elite');
    let cutting = false, busy = false, confirm: HTMLElement | undefined;
    const layout = cardLayout(view.offers.length);
    const cards = view.offers.map((offer, index) => {
      const card = button(layer, layout.x[index]!, layout.y, layout.cardW, layout.cardH, 'card lifts');
      card.setAttribute('aria-label', offer.name);
      drawCard(scaledInner(card, layout.scale), offer, index);
      card.onclick = () => pick(index);
      void lay(card, 220 + index * 90);
      return card;
    });
    const controls: HTMLElement[] = [];
    const action = (x: number, text: string, run: () => void, disabled: boolean) => {
      const node = button(layer, x, 828, 250, 52);
      controls.push(node);
      node.disabled = disabled;
      node.onclick = run;
      return label(paper(node, 0, 0, 250, 52, { lift: 6 }).face, text, 125, 13, 'serif s21', 'center');
    };
    const canCut = !done0 && view.canCut, canReroll = !done0 && view.gold >= view.rerollCost;
    const cutLabel = done0 ? undefined : action(535, '[X] 拿起剪刀', () => toggle(), !canCut);
    if (!done0) action(815, `[R] 刷新 ${view.rerollCost} 金`, () => void done({ kind: 'reroll' }), !canReroll);
    if (view.undo) {
      let seconds = view.undo.seconds;
      const text = action(675, `${view.undo.text}（${seconds}）`, () => void done({ kind: 'undo' }), false);
      const node = controls[controls.length - 1]!;
      const tick = setInterval(() => {
        seconds -= 1;
        if (seconds <= 0 || busy) { clearInterval(tick); if (!busy) node.remove(); return; }
        text.textContent = `${view.undo!.text}（${seconds}）`;
      }, 1000);
    }

    function toggle() {
      if (busy || !canCut) return;
      cutting = !cutting;
      confirm?.remove();
      layer.classList.toggle('cutting', cutting);
      cutLabel!.textContent = cutting ? '[X] 放下剪刀' : '[X] 拿起剪刀';
    }
    function ask(index: number) {
      const offer = view.offers[index]!;
      confirm?.remove();
      confirm = at(el('', layer), 0, 0);
      const veil = at(el('veil', confirm), -900, -450, 3400, 2250);
      veil.onclick = () => confirm?.remove();
      const card = at(el('', confirm), 0, 0);
      // The note grows with its lines so the last "BOSS 多了" line never runs under
      // the buttons; the whole block stays centred on the card's 470px pivot.
      const lineTop = 116, lineStep = 38, buttonGap = 24, buttonH = 58;
      const bossTop = lineTop + offer.cutLines.length * lineStep + 10;
      const noteH = bossTop + 46;
      const noteY = 470 - (noteH + buttonGap + buttonH) / 2;
      const note = paper(confirm, 460, noteY, 680, noteH, { lift: 18, jag: 2.2 });
      tape(confirm, 800, noteY + 2, 150, -0.03);
      label(note.face, `剪掉「${offer.name}」？`, 340, 36, 'serif s46', 'center');
      offer.cutLines.forEach((line, i) => label(note.face, line, 340, lineTop + i * lineStep, 's18', 'center'));
      fitText(at(el('t wrap s18 red', note.face, `BOSS 多了：${offer.boss}`), 28, bossTop - 10, 624), 624, 56, 18, 10);
      const choose = (x: number, text: string, color: string, ink: string, run: () => void) => {
        const node = button(confirm!, x, noteY + noteH + buttonGap, 220, buttonH);
        label(paper(node, 0, 0, 220, buttonH, { color }).face, text, 110, 15, `serif s21 ${ink}`, 'center');
        node.onclick = run;
        return node;
      };
      choose(560, '再想想', '#DDD3BC', '', () => confirm?.remove());
      choose(820, '剪下去', '#D8381F', 'light', () => void done({ kind: 'cut', index })).focus();
      card.style.transformOrigin = '800px 470px';
      card.append(...[...confirm.children].filter(child => child !== veil && child !== card));
      void slap(card);
    }
    function pick(index: number) {
      if (busy || !view.offers[index]) return;
      if (!cutting) void done({ kind: 'take', index });
      else if (view.offers[index]!.cuttable) ask(index);
    }
    async function done(choice: Choice) {
      if (busy) return;
      busy = true;
      removeEventListener('keydown', key);
      confirm?.remove();
      if (choice.kind === 'cut') {
        controls.forEach(node => void move(node, [{ opacity: 1 }, { opacity: 0 }], 200));
        await cutAway(layer, cards, view.offers[choice.index]!, choice.index, view.bossCuts, layout);
      } else if (choice.kind === 'take') {
        cards.forEach((card, i) => { if (i !== choice.index) void move(card, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(160px) rotate(6deg)' }], 260); });
        await move(cards[choice.index]!, [{ transform: 'none' }, { transform: `translate(${800 - layout.cardW / 2 - layout.x[choice.index]!}px,-26px) scale(1.07)` }], 340, EASE.back);
        await move(cards[choice.index]!, [{ opacity: 1 }, { opacity: 1 }], 160);
      }
      // The pick resolves as the last paper starts leaving (P2-2): the caller resumes
      // the battle while this sheet slides away, so the curtain's 380ms fade and the
      // slide-down run in one window instead of the curtain trailing the paper.
      resolve(choice);
      await slideDown(screen);
      screen.remove();
    }
    function key(event: KeyboardEvent) {
      if (event.repeat) return;
      if (event.code === 'KeyX') toggle();
      else if (event.code === 'KeyR' && canReroll) void done({ kind: 'reroll' });
      else if (event.code === 'Escape') confirm?.remove();
      else { const slot = digitIndex(event.code); if (slot !== null) pick(slot); }
    }
    addEventListener('keydown', key);
    void slideUp(screen);
  });
}
