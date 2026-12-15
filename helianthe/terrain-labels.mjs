import { t } from './i18n.mjs?v=add-card-label-1';

// Keep the stored Terrain key for existing cards, decks, artwork and Play snapshots.
export const terrainLabel = terrain => terrain == null ? terrain : t(terrain === 'Symbiosis' ? 'Vestige' : terrain);

// Older cards and Play messages can still contain the original vocabulary.
export const routeLabel = text => String(text ?? '')
  .replace(/\b(?:entangle|link) the terrain\b/gi, phrase => /^[A-Z]/.test(phrase) ? 'Create a Route from the Terrain' : 'create a Route from the Terrain')
  .replace(/\b(?:entangle|link) any\b/gi, phrase => /^[A-Z]/.test(phrase) ? 'Create a Route from any' : 'create a Route from any')
  .replace(/\bis (?:entangled|linked)\b/gi, 'has a Route')
  .replace(/\bon (?:entangled|linked) terrain\b/gi, 'on Terrain with a Route')
  .replace(/\b(?:entangled|linked) to\b/gi, 'connected by a Route to')
  .replace(/\b(?:entanglements?|links?)\b/gi, word => word.toLowerCase().endsWith('s') ? 'Routes' : 'Route')
  .replace(/\b(?:entangled|linked) (Flow (?:Zone|Node)|Terrain)\b/gi, (_, terrain) => terrain + ' with a Route')
  .replace(/\bunentangled ((?:[A-Za-z]+ )?Terrain)\b/gi, (_, terrain) => terrain + ' without a Route')
  .replace(/\bunentangled\b/gi, 'not connected by a Route')
  .replace(/\bentangle\b/gi, 'create a Route')
  .replace(/\ban Route\b/gi, phrase => (phrase[0] === 'A' ? 'A ' : 'a ') + 'Route');

export const cardEffectLabel = effect => routeLabel(effect).replace(/\bSymbiosis\b/gi, 'Vestige').replace(/\bWorld\b/g, 'Region').replace(/\bNodes?\b/g, word => word === 'Node' ? 'Zone' : 'Zones');

export function normalizedPlayEffect(effect) {
  return String(effect || '')
    .replace(/\blink (the terrain|any)\b/gi, 'entangle $1')
    .replace(/\bcreate a route from\b/gi, 'entangle')
    .replace(/\bhas a route\b/gi, 'is entangled')
    .replace(/\bon terrain with a route\b/gi, 'on entangled terrain')
    .replace(/\bconnected by a route to\b/gi, 'entangled to')
    .replace(/\b(?:routes|links)\b/gi, 'entanglements')
    .replace(/\ba (?:route|link)\b/gi, 'an entanglement')
    .replace(/\b(?:route|link)\b/gi, 'entanglement')
    .replace(/\blinked\b/gi, 'entangled')
    .replace(/\bVestige\b/gi, 'Symbiosis').replace(/\bRegion\b/gi, 'World').replace(/\bZones?\b/gi, word => word.length === 4 ? 'Node' : 'Nodes').replace(/\s+/g, ' ').trim().toLowerCase();
}
