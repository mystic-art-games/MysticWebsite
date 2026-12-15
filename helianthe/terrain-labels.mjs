import { t } from './i18n.mjs?v=add-card-label-1';

// Keep the stored Terrain key for existing cards, decks, artwork and Play snapshots.
export const terrainLabel = terrain => terrain == null ? terrain : t(terrain === 'Symbiosis' ? 'Vestige' : terrain);

export const linkLabel = text => String(text ?? '').replace(/\bentangle(?:ments?|d|s)?\b/gi, word => {
  const lower = word.toLowerCase();
  const replacement = lower.endsWith('ment') ? 'link' : lower.endsWith('ments') ? 'links'
    : lower.endsWith('ed') ? 'linked' : lower.endsWith('s') ? 'links' : 'link';
  return word[0] === word[0].toUpperCase() ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;
}).replace(/\ban (link(?:ed)?)(?=\b)/gi, (phrase, word) => (phrase[0] === 'A' ? 'A ' : 'a ') + word);

export const cardEffectLabel = effect => linkLabel(effect || '').replace(/\bSymbiosis\b/gi, 'Vestige').replace(/\bWorld\b/g, 'Region').replace(/\bNodes?\b/g, word => word === 'Node' ? 'Zone' : 'Zones');

export function normalizedPlayEffect(effect) {
  return String(effect || '').replace(/\bVestige\b/gi, 'Symbiosis').replace(/\bRegion\b/gi, 'World').replace(/\bZones?\b/gi, word => word.length === 4 ? 'Node' : 'Nodes').replace(/\s+/g, ' ').trim().toLowerCase();
}
