import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_BOSS_STAT_BUFF_KEYS = [
  'speed_mult',
  'dmg_mult',
  'hp_mult',
  'max_hp_mult',
  'move_speed_pct',
];

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

/**
 * Load raw card pool, generated Layer-1 specs, demo bindings, and constants.
 */
export function loadSourceInputs(repoRoot, playtestRoot) {
  const cardsPath = path.join(repoRoot, 'design', 'card-pool', 'cards.json');
  const generatedPath = path.join(repoRoot, 'cut-survivors', 'Assets', 'Data', 'Generated', 'cards.json');
  const bindingsPath = path.join(playtestRoot, 'data', 'card-bindings.json');
  const constantsPath = path.join(playtestRoot, 'data', 'constants.json');

  return {
    baseCards: JSON.parse(fs.readFileSync(cardsPath, 'utf8')),
    generatedLayer1: JSON.parse(fs.readFileSync(generatedPath, 'utf8')),
    bindings: JSON.parse(fs.readFileSync(bindingsPath, 'utf8')),
    constants: JSON.parse(fs.readFileSync(constantsPath, 'utf8')),
  };
}

/**
 * Merge all 131 cards and validate schema, templates, safe boss caps, and unique geometry.
 */
export function validateAndCompileCards({ baseCards, generatedLayer1, bindings, constants }) {
  if (!Array.isArray(baseCards) || baseCards.length !== 131) {
    throw new Error(`Expected 131 base cards in design/card-pool/cards.json, got ${baseCards?.length}`);
  }

  const BOSS_PROTOTYPE_ALIASES = {
    melee: 'aoe',
    orbiting: 'aoe',
    aura: 'zone',
  };

  const allowedTemplates = new Set(bindings.playerTemplates || []);
  const allowedPrototypes = new Set(bindings.bossPrototypes || []);
  const generatedMap = new Map((generatedLayer1?.cards || []).map((c) => [c.id, c]));
  const lookSignatures = new Set();
  const compiledCards = [];

  for (const raw of baseCards) {
    const binding = bindings.cards?.[raw.id];
    if (!binding) {
      throw new Error(`Missing binding configuration for card "${raw.id}"`);
    }

    if (!allowedTemplates.has(binding.playerTemplate)) {
      throw new Error(`Card "${raw.id}" uses unknown playerTemplate "${binding.playerTemplate}"`);
    }

    const gen = generatedMap.get(raw.id);
    const maxLevel = raw.id === 'p_empower' ? 1 : (binding.maxLevel ?? 5);
    if (raw.id === 'p_empower' && maxLevel !== 1) {
      throw new Error(`Card "p_empower" must enforce maxLevel = 1, got ${maxLevel}`);
    }
    if (raw.id !== 'p_empower' && maxLevel !== 5) {
      throw new Error(`Card "${raw.id}" must enforce maxLevel = 5, got ${maxLevel}`);
    }

    const milestones = gen?.milestones ?? binding.milestones;
    if (!Array.isArray(milestones) || milestones.length === 0) {
      throw new Error(`Card "${raw.id}" is missing player milestones`);
    }

    const baseCooldown = gen?.baseCooldown ?? binding.baseCooldown ?? 0;
    if (raw.type === 'weapon' || raw.type === 'summon') {
      if (!(baseCooldown > constants.minCardCooldown)) {
        throw new Error(
          `Card "${raw.id}" (${raw.type}) must define baseCooldown > ${constants.minCardCooldown}, got ${baseCooldown}`
        );
      }
    }

    const rawBoss = gen?.bossBehavior ?? binding.bossSpec;
    const canonicalBossProto = BOSS_PROTOTYPE_ALIASES[rawBoss?.prototype] || rawBoss?.prototype;
    if (!rawBoss || !allowedPrototypes.has(canonicalBossProto)) {
      throw new Error(`Card "${raw.id}" has invalid boss prototype "${rawBoss?.prototype}"`);
    }

    const bossParams = rawBoss.params || {};
    if (!(bossParams.warning >= constants.minBossWarningSec)) {
      throw new Error(
        `Card "${raw.id}" boss warning must be >= ${constants.minBossWarningSec}, got ${bossParams.warning}`
      );
    }
    const subPerAttack = bossParams.sub_per_attack ?? 0;
    if (subPerAttack > constants.maxBossSubPerAttack) {
      throw new Error(
        `Card "${raw.id}" boss sub_per_attack must be <= ${constants.maxBossSubPerAttack}, got ${subPerAttack}`
      );
    }

    for (const forbiddenKey of FORBIDDEN_BOSS_STAT_BUFF_KEYS) {
      if (Object.prototype.hasOwnProperty.call(bossParams, forbiddenKey)) {
        throw new Error(`Card "${raw.id}" bossSpec contains forbidden raw stat buff "${forbiddenKey}"`);
      }
    }
    if (raw.id === 'p_comprehension') {
      if (!bossParams.threeStateStance || !bossParams.noBaseStatBuff) {
        throw new Error('Card "p_comprehension" must encode threeStateStance and noBaseStatBuff');
      }
    }

    if (raw.id === 'w_turret' && (raw.type !== 'summon' || !binding.isOffensive)) {
      throw new Error('Card "w_turret" must remain type="summon" with isOffensive=true');
    }

    if (raw.id === 's_rat' || raw.id === 's_hen' || raw.id === 's_cornucopia') {
      if (raw.type !== 'economy' || raw.tags?.[0] !== 'summon' || !binding.dualEconomySummon) {
        throw new Error(`Card "${raw.id}" must keep economy type, tags[0]="summon", and dualEconomySummon=true`);
      }
    }

    const lookSpec = binding.lookSpec;
    if (!lookSpec || !lookSpec.shape || !lookSpec.inner) {
      throw new Error(`Card "${raw.id}" is missing valid geometric lookSpec`);
    }
    if (/circle/i.test(lookSpec.shape) || /circle/i.test(lookSpec.inner)) {
      throw new Error(`Card "${raw.id}" lookSpec must not use single-circle shapes`);
    }
    if (EMOJI_REGEX.test(JSON.stringify(lookSpec))) {
      throw new Error(`Card "${raw.id}" lookSpec must not contain emoji characters`);
    }

    const lookKey = JSON.stringify({
      shape: lookSpec.shape,
      sides: lookSpec.sides,
      inner: lookSpec.inner,
      rotDeg: lookSpec.rotDeg,
      aspect: lookSpec.aspect,
    });
    if (lookSignatures.has(lookKey)) {
      throw new Error(`Duplicate geometric lookSpec signature detected on "${raw.id}": ${lookKey}`);
    }
    lookSignatures.add(lookKey);

    compiledCards.push({
      id: raw.id,
      type: raw.type,
      tier: raw.tier,
      home: raw.home,
      nameZh: raw.name,
      coreZh: raw.core,
      lvDescZh: raw.lv,
      bossDescZh: raw.boss,
      tags: [...(raw.tags || [])],
      maxLevel,
      playerSpec: {
        template: binding.playerTemplate,
        pattern: binding.pattern,
        baseCooldown,
        isOffensiveAction: Boolean(binding.isOffensive),
        dualEconomySummon: Boolean(binding.dualEconomySummon),
        milestones,
      },
      bossSpec: {
        prototype: canonicalBossProto,
        sourcePrototype: rawBoss.prototype,
        params: bossParams,
      },
      lookSpec,
      // #6 Carry compile-time trigger dispatch metadata for handler-based runtime behavior.
      triggers: binding.triggers || null,
    });
  }

  return {
    schemaVersion: 1,
    totalCount: compiledCards.length,
    cards: compiledCards,
  };
}

/**
 * Execute compilation and write web-playtest/data/compiled-cards.json unless checkOnly=true.
 */
export function runCompileCli({ repoRoot, playtestRoot, checkOnly = false }) {
  const inputs = loadSourceInputs(repoRoot, playtestRoot);
  const compiled = validateAndCompileCards(inputs);
  const outPath = path.join(playtestRoot, 'data', 'compiled-cards.json');
  const serialized = `${JSON.stringify(compiled, null, 2)}\n`;

  if (checkOnly) {
    const existingText = fs.readFileSync(outPath, 'utf8');
    if (existingText.replace(/\r\n/g, '\n') !== serialized) {
      throw new Error(`Existing ${outPath} is stale or does not match compiled output`);
    }
    return { count: compiled.totalCount, outPath };
  }

  fs.writeFileSync(outPath, serialized, 'utf8');
  return { count: compiled.totalCount, outPath };
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const playtestRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const repoRoot = path.resolve(playtestRoot, '..');
  const checkOnly = process.argv.includes('--check');
  const { count, outPath } = runCompileCli({ repoRoot, playtestRoot, checkOnly });
  console.log(`[compile-cards] verified ${count} cards -> ${outPath}`);
}
