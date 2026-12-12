// The interface: cut-paper pieces over the battle canvas (plan KTD7). Screens
// take plain view data and give back what the player did; they hold no rules.
import './ui.css';

export * from './curtain';
export * from './paper';
export * from './motion';
export { makeStage } from './stage';
export { makeHud, wantsPointer, type HudView, type SlotView } from './screens/hud';
export { makeDamageFloat, type FloatRow, type FloatView } from './screens/damage-float';
export { showPaste, type PasteAffixView, type PasteChoice, type PasteTargetView, type PasteView } from './screens/paste';
export { showChoice, type Choice, type ChoiceView, type OfferView } from './screens/cards';
export { showCodex, showDamage, showSettings, type CodexEntry, type CodexTab, type DamageRow, type DamageTotals, type Setting } from './screens/panels';
export { SETTLEMENT_BUTTONS, showCopyFallback, showSettlement, type SettlementActions, type SettlementPick, type SettlementRow, type SettlementView } from './screens/settlement';
export { banner, showSheet, type SheetCard, type SheetPick, type SheetView } from './screens/sheets';
export { showStance } from './screens/stance';
export { createGuideStrip, type GuideStrip } from './screens/guide-strip';
export { chartSvg, niceMax, type ChartSpec, type Mark, type Series, type Slice } from './charts/charts';
export { showCharts, type ChartTab } from './screens/charts';
