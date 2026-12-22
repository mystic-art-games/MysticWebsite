import { t } from './i18n.mjs?v=add-card-label-1';

// Keep the stored Terrain key for existing cards, decks, artwork and Play snapshots.
export const terrainLabel = terrain => terrain == null ? terrain : t(terrain === 'Symbiosis' ? 'Vestige' : terrain);

const legacyActions = {
  dissolve: 'remove',
  dissolved: 'removed',
  dissolves: 'removes',
  dissolving: 'removing',
  destroy: 'remove',
  destroying: 'removing',
  destroyed: 'removed',
  recall: 'reclaim',
  recalled: 'reclaimed',
  recalling: 'reclaiming',
  recalls: 'reclaims',
};
const legacyPolishActions = {
  rozpuść: 'usuń',
  rozpuścić: 'usunąć',
  rozpuścisz: 'usuniesz',
  rozpuszcza: 'usuwa',
  rozpuszczanie: 'usuwanie',
  rozpuszczenie: 'usunięcie',
  rozpuszczenia: 'usunięcia',
  rozpuszczona: 'usunięta',
  rozpuszczone: 'usunięte',
  rozpuszczony: 'usunięty',
  rozpuszczoną: 'usuniętą',
  rozpuszczonych: 'usuniętych',
  przywołaj: 'odzyskaj',
  przywołać: 'odzyskać',
  przywołanie: 'odzyskanie',
  przywołania: 'odzyskania',
  zniszcz: 'usuń',
  zniszczone: 'usunięte',
  zniszczony: 'usunięty',
  zniszczona: 'usunięta',
};

// Card records and snapshots can predate the change to Remove and Reclaim.
function replaceWords(text,words){
  return text.replace(/(?<![\p{L}_])\p{L}+(?![\p{L}_])/gu,word => {
  const lower = word.toLowerCase();
  if (!Object.hasOwn(words, lower)) return word;
  const value = words[lower];
  return lower === word ? value : value[0].toUpperCase() + value.slice(1);
  });
}

export const polishActionLabels = text => replaceWords(text, legacyPolishActions);
const actionLabels = text => replaceWords(String(text ?? '').replace(/would be dissolve,/gi, 'would be dissolved,'), legacyActions);

// Older cards and Play messages can still contain the original vocabulary.
export const routeLabel = text => actionLabels(text)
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

// Older cards and saved decks still use full turn descriptions.
function timingLabels(text) {
  // A timing header starts a clause. Leave references inside sentences alone.
  return text.replace(/(^|[.!?]\s+|:\s+)(?:when (placed|revealed|reclaimed|removed)\b[,:]|(?:at )?(dawn|dusk)[,:])\s+(\p{L})/gimu,
    (_, prefix, action, phase, first) => {
      const word = (action || phase).toLowerCase();
      return prefix + (action ? 'When ' : '') + word[0].toUpperCase() + word.slice(1) + ': ' + first.toUpperCase();
    });
}

function polishTimingLabels(text) {
  return text.replace(/(^|[.!?]\s+|:\s+)(?:(?:po|przy) (umieszczeniu|ujawnieniu|odzyskaniu|usunięciu|kształtowaniu)(?=[,:]|\s+(?:obejrzyj|dodaj|usuń|utwórz|możesz|dobierz|wytycz|przenieś|ochroń|wybierz|odzyskaj|użyźnij|umieść|odrzuć|przekształć|zamień|nałóż)(?!\p{L}))[,:]?|(o świcie|świt|o zmierzchu|o zmierzu|zmierzch)( przeciwnika| Patrona \p{L}+)?[,:])\s+(\p{L})/gimu,
    (_, prefix, action, phase, owner, first) => {
      const label = action ? action[0].toUpperCase() + action.slice(1, -1).toLowerCase() + 'e' : /świ/i.test(phase) ? 'Świt' : 'Zmierzch';
      return prefix + label + (owner || '') + ': ' + first.toUpperCase();
    });
}

export function phaseLabels(text) {
  // Only rewrite triggers at the start of a sentence, never durations or deadlines.
  return timingLabels(text).replace(/(^|[.!?]\s+|:\s+)at the (beginning|begining|beginnig|start|end) of (?:your (?:every )?|(?:the |a )?([a-z]+) patron(?:['’]s)? |your opponent['’]s |each |every )turn[,:]?\s+(\p{L})/gimu,
    (match, prefix, timing, patron, first) => {
      const phase = timing.toLowerCase() === 'end' ? 'Dusk' : 'Dawn';
      let owner = '';
      if (patron) owner = patron[0].toUpperCase() + patron.slice(1).toLowerCase() + ' Patron’s ';
      else if (/opponent/i.test(match)) owner = 'Opponent’s ';
      else if (/of (each|every) turn/i.test(match)) owner = 'Every ';
      return prefix + owner + phase + ': ' + first.toUpperCase();
    });
}

export function polishPhaseLabels(text) {
  return polishTimingLabels(text).replace(/(^|[.!?]\s+|:\s+)(na początku|na końcu|na koniec) (?:(?:swojej|twojej|własnej|każdej) )?tury(?: Patrona (\p{L}+)| przeciwnika)?(?! Patrona\b)[,:]?\s+(\p{L})/gimu,
    (match, prefix, timing, patron, first) => {
      const phase = /początku/i.test(timing) ? 'Świt' : 'Zmierzch';
      const owner = patron ? ' Patrona ' + patron : /przeciwnika/i.test(match) ? ' przeciwnika' : '';
      return prefix + (/każdej/i.test(match) ? 'Każdy ' : '') + phase + owner + ': ' + first.toUpperCase();
    });
}

export function conciseTargets(text) {
  // Keep unrestricted creation, placement, quantities and conditions explicit.
  return text.replace(/\bany another Entity\b/gi, match => match.slice(4))
    .replace(/\bIf any of adjacent Flow Entities would be removed/gi, match => match[0] + 'f an adjacent ' + (match.includes('Flow') ? 'Flow Entity' : 'flow entity') + ' would be removed')
    .replace(/\bany (two entities|2 terrains|adjacent zones)\b/gi, '$1')
    .replace(/\bany two terrain's\b/gi, 'two terrains')
    .replace(/\bany (terrain under this entity)\b/gi, 'the $1')
    .replace(/\b(remove|protect|unprotect|choose|relocate|transform|move|reclaim|back|crisis|from|under|on|to|entangle) any ((?:(?:adjacent|empty|protected|unprotected|flow|verdant|vestige|symbiosis|radiance|radiany) )*(?:terrain|entity|event|zone|node))\b/gi,
      (match, action, target, offset, source) => {
        if (/^(on|to)$/i.test(action) && /(?:place(?:d)?|evoke(?:d)?)(?: this entity)? $/i.test(source.slice(0, offset))) return match;
        return action + (/^[aeiou]/i.test(target) ? ' an ' : ' a ') + target;
      });
}

export const cardEffectLabel = effect => conciseTargets(phaseLabels(routeLabel(effect))).replace(/\bSymbiosis\b/gi, 'Vestige').replace(/\b(?:World|Region)\b/g, 'Land').replace(/\bNodes?\b/g, word => word === 'Node' ? 'Zone' : 'Zones');

export function normalizedPlayEffect(effect) {
  return conciseTargets(phaseLabels(actionLabels(effect)))
    // Keep saved effects and current Lumen wording compatible with Play's action keys.
    .replace(/\bgenerate 1 lumen on the terrain under this entity and on each adjacent radiance terrain\./gi, 'add 1 solar counter on terrain under this entity and on each adjacent radiance terrain.')
    .replace(/\bgenerate 2 lumens on the terrain under this entity\./gi, 'add 2 lumens on terrain under this entity.')
    .replace(/\bgenerate (\d+ lumens?)\./gi, 'add $1 on a radiance terrain.')
    .replace(/\bgenerate(?= \d+ lumens?\b)/gi, 'add')
    .replace(/\bconsume(?= \d+ lumens?\b)/gi, 'spend')
    .replace(/Patron\x27s (Dawn|Dusk):/gi, "Patron’s $1:")
    .replace(/\blink (the terrain|any)\b/gi, 'entangle $1')
    .replace(/\bcreate a route from\b/gi, 'entangle')
    .replace(/\bhas a route\b/gi, 'is entangled')
    .replace(/\bon terrain with a route\b/gi, 'on entangled terrain')
    .replace(/\bconnected by a route to\b/gi, 'entangled to')
    .replace(/\b(?:routes|links)\b/gi, 'entanglements')
    .replace(/\ba (?:route|link)\b/gi, 'an entanglement')
    .replace(/\b(?:route|link)\b/gi, 'entanglement')
    .replace(/\blinked\b/gi, 'entangled')
    .replace(/\bVestige\b/gi, 'Symbiosis').replace(/\b(?:Land|Region)\b/gi, 'World').replace(/\bZones?\b/gi, word => word.length === 4 ? 'Node' : 'Nodes').replace(/\s+/g, ' ').trim().toLowerCase();
}
