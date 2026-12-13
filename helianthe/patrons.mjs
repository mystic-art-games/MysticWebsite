export const FACTION_VISIONS = {
  Greenweave: 'Win immediately when all 20 spaces of the shared layout contain Terrain of any type and no Verdant Terrain is in Crisis.',
  Brightworks: 'Win immediately when Radiance Terrain without Crisis holds at least 15 Lumens in total.',
  Dreamwardens: 'Win immediately when at least 8 Vestige Entities occupy Nodes without Crisis, regardless of those Nodes’ Terrain or the Entities’ Patron, owner or controller.',
  Flowbound: 'Win immediately with at least 5 Entanglements in one connected Flow group. Every entangled Flow Node in that group must be free from Crisis.',
};

export const PATRON_RULES_REVISION = 'flow-and-vestige';

// Replace only the scoring paragraph; retain artwork, flavor and other edits.
export function updatePatronVision(effect, patron) {
  const scoring = `Vision: ${FACTION_VISIONS[patron.faction]}`;
  let text = String(effect || '');
  if (/(^|\n)(?:Vision|Scoring):/.test(text)) text = text.replace(/(^|\n)(?:Vision|Scoring):[^\n]*(?:\n(?!(?:\n|Ability:|Credo:))[^\n]*)*/, (_, prefix) => prefix + scoring);
  else text = [text, scoring].filter(Boolean).join('\n\n');
  if (patron.name === 'Solen, Architect of Dawn') text = text.replace(/fewer than 2\b/g, 'fewer than 5');
  return text;
}

// Keep the stored name for decks and Play rules that reference it.
const VERDANT_PATRON_NAME = 'Zhyr, Stitcher of the Wild';
const VERDANT_PATRON_LABEL = 'Alder, Steward of the Living Soil';
const PREVIOUS_VERDANT_PATRON_LABEL = 'Alder, Gardener of Ruins';

export function patronDisplayName(name) {
  return patronStorageName(name) === VERDANT_PATRON_NAME ? VERDANT_PATRON_LABEL : name;
}

export function patronStorageName(name) {
  return name === VERDANT_PATRON_LABEL || name === PREVIOUS_VERDANT_PATRON_LABEL ? VERDANT_PATRON_NAME : name;
}

export const PATRONS = [
  { name: 'Aeryn, Keeper of the Currents', faction: 'Flowbound', credo: 'No community should become an island.', ability: '' },
  { name: 'Kaelor, The First Spark', faction: 'Brightworks', credo: 'Stagnation is extinction in disguise.', ability: '' },
  { name: 'Lyra, Weaver of Renewal', faction: 'Dreamwardens', credo: 'Change must be woven, not forced.', ability: '' },
  { name: 'Myrr, The Rootweaver', faction: 'Dreamwardens', credo: 'The deepest roads grow beneath us.', ability: 'Once per turn, after a Vestige Node is shaped or has its Crisis removed, draw 1 card, then discard 1 card.' },
  { name: 'Nox, Dreamtender', faction: 'Dreamwardens', credo: 'Memory is the root of wisdom.', ability: '' },
  { name: 'Solen, Architect of Dawn', faction: 'Brightworks', credo: 'Let the city shine without burning.', ability: 'Once per turn, after a Radiance Node is shaped or has its Crisis removed, add 1 Lumen to it if it has fewer than 5, or draw 1 card instead.' },
  { name: 'Thalos, Tidekeeper of the Deep', faction: 'Flowbound', credo: 'Return the water cleaner than you found it.', ability: '' },
  { name: VERDANT_PATRON_NAME, faction: 'Greenweave', credo: 'Every scar can become soil.', ability: '' },
].map(patron => ({ ...patron, scoring: FACTION_VISIONS[patron.faction] }));

export const FIRST_BOX_PATRON_IDS = [
  'patron:Myrr, The Rootweaver',
  'patron:Solen, Architect of Dawn',
  'patron:Thalos, Tidekeeper of the Deep',
  `patron:${VERDANT_PATRON_NAME}`,
];

const OVERRIDE_FIELDS = ['title', 'terrain', 'testing_status', 'online_status', 'effect', 'polish_name', 'polish_effect', 'polish_effect_source', 'tags', 'author_ids', 'author', 'artwork_id', 'rules_revision', 'card_set', 'collector_number'];

export function patronOverrideFields(override) {
  return Object.fromEntries(OVERRIDE_FIELDS.filter(field => override?.[field] != null).map(field => [field, override[field]]));
}

export function applyPatronOverrides(defaults, overrides, deletedIds = []) {
  const deleted = new Set(deletedIds);
  return defaults.flatMap(card => {
    const stored = overrides.get(card.id);
    if (stored?.deleted || deleted.has(card.id)) return [];
    const override = patronOverrideFields(stored);
    if (override.effect != null && override.rules_revision !== PATRON_RULES_REVISION) {
      override.effect = updatePatronVision(override.effect, card.patron);
    }
    return [{ ...card, ...override, title: patronDisplayName(override.title ?? card.title) }];
  });
}

export function firstBoxPatronImportRows(overrides) {
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  return FIRST_BOX_PATRON_IDS.map(patron_id => {
    const card = patronOverrideFields(overrides?.[patron_id]);
    const patron = PATRONS.find(item => `patron:${item.name}` === patron_id);
    const name = patronDisplayName(patron.name);
    if (card.testing_status !== 'ready' || !uuid.test(card.artwork_id || '')
      || typeof card.title !== 'string' || typeof card.effect !== 'string') {
      throw new Error(`The Chrome export must contain the complete Ready card and artwork for ${name}.`);
    }
    if (card.rules_revision !== PATRON_RULES_REVISION) card.effect = updatePatronVision(card.effect, patron);
    return { ...card, patron_id, title: patronDisplayName(card.title), rules_revision: PATRON_RULES_REVISION };
  });
}
