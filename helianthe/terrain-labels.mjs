import { t } from './i18n.mjs?v=add-card-label-1';

// Keep the stored Terrain key for existing cards, decks, artwork and Play snapshots.
export const terrainLabel = terrain => terrain == null ? terrain : t(terrain === 'Symbiosis' ? 'Vestige' : terrain);

export const cardEffectLabel = effect => String(effect || '').replace(/\bSymbiosis\b/gi, 'Vestige').replace(/\bWorld\b/g, 'Region').replace(/\bNodes?\b/g, word => word === 'Node' ? 'Zone' : 'Zones');

export function normalizedPlayEffect(effect) {
  return String(effect || '').replace(/\bVestige\b/gi, 'Symbiosis').replace(/\bRegion\b/gi, 'World').replace(/\bZones?\b/gi, word => word.length === 4 ? 'Node' : 'Nodes').replace(/\s+/g, ' ').trim().toLowerCase();
}
