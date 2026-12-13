// Keep the stored Terrain key for existing cards, decks, artwork and Play snapshots.
export const terrainLabel = terrain => terrain === 'Symbiosis' ? 'Vestige' : terrain;

export const cardEffectLabel = effect => String(effect || '').replace(/\bSymbiosis\b/gi, 'Vestige');

export function normalizedPlayEffect(effect) {
  return String(effect || '').replace(/\bVestige\b/gi, 'Symbiosis').replace(/\s+/g, ' ').trim().toLowerCase();
}
