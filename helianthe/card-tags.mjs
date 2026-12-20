import { cardRuleTitle } from './card-rule-titles.mjs';
import { t } from './i18n.mjs?v=1';
// Strategy tags are editorial labels. They do not change card rules.
export const CARD_TAGS = [
  ['cantrip', 'Cantrip', 'Draw exactly one card alongside another effect.'],
  ['card-draw', 'Card Draw', 'Draw one or more cards.'],
  ['card-selection', 'Card Selection', 'See extra cards and choose or discard some.'],
  ['removal', 'Removal', 'Remove a chosen Entity or Terrain.'],
  ['terrain-creation', 'Terrain Creation', 'Create a Terrain card on a blank Zone.'],
  ['transformation', 'Transformation', 'Change a Terrain or Entity type.'],
  ['fertilize', 'Fertilize', 'Place Fertilize tokens.'],
  ['crisis', 'Crisis', 'Apply or move Crisis.'],
  ['restoration', 'Restoration', 'Remove Crisis.'],
  ['protection', 'Protection', 'Add, move, remove, or grant Protection.'],
  ['lumens', 'Lumens', 'Generate, consume, remove, move or count Lumens.'],
  ['recall', 'Reclaim', 'Bring a card back from the Archive.'],
  ['relocation', 'Relocation', 'Move a card or marker to another Zone.'],
  ['entangle', 'Route', 'Create, move, or use a Route.'],
  ['extra-play', 'Extra Play', 'Play an additional card.'],
  ['lockdown', 'Lockdown', 'Prevent placement or Terrain creation.'],
  ['scoring', 'Scoring', 'Change how cards contribute to a victory goal.'],
];

const TAG_IDS = new Set(CARD_TAGS.map(([id]) => id));
export const tagLabel = id => t(CARD_TAGS.find(([tag]) => tag === id)?.[1]) || id;

export function normalizeCardTags(input) {
  const tags = [...new Set((Array.isArray(input) ? input : String(input || '').split(','))
    .map(tag => String(tag).trim().toLocaleLowerCase()).filter(Boolean))];
  if (tags.length > 12) throw new Error(t('Choose up to 12 tags.'));
  if (tags.some(tag => !TAG_IDS.has(tag))) throw new Error(t('Choose tags from the list.'));
  return tags;
}

// Strategy tags follow printed effects, including secondary abilities.
// A blank effect has no tag. These seeds are used while the cards table lacks a tags column.
const TITLES_BY_TAG = {
  'cantrip': ['Breachside Repairs', 'Grid Stabilization', 'Reclamation Pulse', 'Seed Convoy', 'Terrestrial Reorientation', 'Verdant Vineroots'],
  'card-draw': ['Breachside Repairs', 'Confluence', 'Echo-Foundry Ruins', 'Expansive Ivy', 'Feel the Power', 'Festival of New Canopies', 'Garden of Shared Roots', 'Grid Stabilization', 'Kupala Night', 'Mirrorpool Shrine', 'Mossveil Settlement', 'Natural Habitat', 'Nautilus Thought', 'Path of Radiance', 'Reclamation Pulse', 'River Pact Crossing', 'Seed Convoy', 'Solar Commons', 'Terrace Keepers', 'Terrestrial Reorientation', 'The High Seas', 'Verdant Vineroots', 'Wood Wide Web'],
  'card-selection': ['Echo-Foundry Ruins', 'Echoes Beneath the Ruins', 'Festival of New Canopies', 'River Pact Crossing', 'The High Seas'],
  'removal': ['Bramble Briar', 'Canopy Surveyor', 'Compost Front', 'Dematerialize', 'Fertile Rain', 'Fungal Rainwood', 'Glade Surveyor', 'Lilac Overgrowth', 'Memories of Atlantis', 'Reclamation Pulse', 'Regrow', 'Skyfire', 'Sludge Bath', 'Solar Bombardment', 'Through Fire Reborn'],
  'terrain-creation': ['Dreamwell Courtyard', 'Echo-Foundry Ruins', 'Equatorial Forests', 'Garden of Shared Roots', 'Land Gift', 'Lumen Workshop District', 'Spreading Ivy', 'Tropical Rainfall'],
  'transformation': ['Bubble Switch', 'Bubble Transmutation', 'Green Reclamation', 'Symbiotic Accord', 'Waterish Doppelganger', 'Wave of Change'],
  'fertilize': ['Expansive Ivy', 'Fertile Rain', 'Fertilization', 'Greenway Advance', 'Hypervine', 'Land Gift', 'Orchard Warden', 'Seed Convoy', 'Through Fire Reborn', 'Verdant Vineroots'],
  'crisis': ['Sludge Bath', 'Solar Bombardment', 'Solar Converter'],
  'restoration': ['Canopy Surveyor', 'Compost House', 'Nautilus Thought'],
  'protection': ['Controlled Overload', 'Glade Surveyor', 'Grid Stabilization', 'Heart of Aurelia', 'Helianthus Nursery', 'Liquid Protection', 'Moss Bastion', 'Radiant Lock', 'Radiant Protector', 'Reclamation Pulse', 'Solar Converter', 'Static Insulation', 'Tideglass Lagoon', 'Undying Mycelium Network', 'Verdant Faultline'],
  'lumens': ['Kaelor, The First Spark', 'Battery Orchard', 'Beacon Grid', 'Breachside Repairs', 'Controlled Overload', 'Dawnfield Settlement', 'Efficient Grid', 'Electrostatic Spread', 'Feel the Power', 'Grid Stabilization', 'Heart of Aurelia', 'Heliotic Discharge', 'Impulse Transmittion', "Lil' Liss Bandito", 'Path of Radiance', 'Solar Converter', 'Solen, Architect of Dawn', 'Sunwire Avenue', 'Sunwire Spire'],
  'recall': ['Bramble Briar', 'Memories of Atlantis', "Poseidon's Chosen One", 'Regrow', 'Rematerialize', 'Spark of Invention', 'Sunken Archive'],
  'relocation': ['Bubble Swap', 'Bubble Switch', 'Glade Surveyor', 'Grid Reconfiguration', 'Helianthus Nursery', 'Hyphal Reorientation', 'Impulse Transmittion', 'Landshift', "Lil' Liss Bandito", 'March of Marshrooms', 'March of Mushrooms', 'Migration of Wind-Sails', 'Mirrorpool Shrine', 'Terrestrial Reorientation'],
  'entangle': ['Thalos, Tidekeeper of the Deep', 'Chrystofoles, The Rootwright', 'Echoes Beneath the Ruins', 'Fungal Rainwood', 'Garden of Shared Roots', 'Hyphae', 'Hyphal Reorientation', 'Kupala Night', 'Lanternhollow', 'March of Marshrooms', 'March of Mushrooms', 'Shared Canal Gathering', 'Sporebound Relay', 'Terrestrial Reorientation'],
  'extra-play': ['Confluence', 'Entitmania'],
  'lockdown': ["Eldervine's Vigil"],
  'scoring': ['Myrr, The Rootweaver', 'Solen, Architect of Dawn', 'Thalos, Tidekeeper of the Deep', 'Zhyr, Stitcher of the Wild', 'Kaelor, The First Spark', "Nautilus's Thought", 'Night of Remembered Names'],
};

export const CARD_TAG_SEED = Object.freeze(Object.entries(TITLES_BY_TAG).reduce((cards, [tag, titles]) => {
  for (const title of titles) (cards[title] ||= []).push(tag);
  return cards;
}, {}));

// Same title, different effects. Keep these records separate even after a rename.
const tagsByCardId = new Map([
  ['8f986322-2dff-4515-ac93-04387c8d6c0a', ['protection']], // Depthcloak, Flow
  ['fbcfff62-2650-4a63-a327-11b297135a56', ['protection', 'scoring']], // Depthcloak, Vestige
  ['e61ca469-3cc8-4af3-80b6-aeee41195a0b', ['recall', 'lockdown']], // Drownsomnia, Vestige
  ['6a5b0eaf-e22b-4959-9e18-f99f4a0cf6b8', ['entangle']], // Drownsomnia, Flow
]);

export const seedTagsForCard = (title, id) => tagsByCardId.get(id) ?? CARD_TAG_SEED[cardRuleTitle(title)] ?? [];
