// Pure geometry for the level-up choice: 3–6 cards centred in the 1600×900 stage.
// No DOM here so the layout can be unit-tested and reused by other choice screens.

export interface CardLayout {
  /** Left edge of each card, in stage pixels. */
  x: number[];
  /** Top edge shared by every card. */
  y: number;
  /** Inner scale applied to the 390×560 logical card art. */
  scale: number;
  /** Real on-screen card size after scaling. */
  cardW: number;
  cardH: number;
}

const STAGE_W = 1600;
const CARD_W = 390, CARD_H = 560;
const MID_Y = 520, BASE_Y = 240;
const MARGIN = 48, GAP_SMALL = 95, GAP_DENSE = 24;

/** Lay out `count` cards: roomy spacing up to three, then shrink to fit four–six. */
export function cardLayout(count: number): CardLayout {
  if (count <= 3) {
    const span = count * CARD_W + (count - 1) * GAP_SMALL;
    const x0 = (STAGE_W - span) / 2;
    return {
      x: Array.from({ length: count }, (_, i) => x0 + i * (CARD_W + GAP_SMALL)),
      y: BASE_Y, scale: 1, cardW: CARD_W, cardH: CARD_H,
    };
  }
  const scale = (STAGE_W - 2 * MARGIN - GAP_DENSE * (count - 1)) / (CARD_W * count);
  const cardW = CARD_W * scale, cardH = CARD_H * scale;
  return {
    x: Array.from({ length: count }, (_, i) => MARGIN + i * (cardW + GAP_DENSE)),
    y: MID_Y - cardH / 2, scale, cardW, cardH,
  };
}

/** Zero-based slot for a Digit1–Digit6 key, or null for any other key. */
export function digitIndex(code: string): number | null {
  return /^Digit[1-6]$/.test(code) ? Number(code.slice(-1)) - 1 : null;
}