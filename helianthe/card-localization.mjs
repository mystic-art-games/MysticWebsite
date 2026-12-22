import { language, t } from './i18n.mjs?v=add-card-label-1';
import { cardEffectLabel, polishActionLabels, polishPhaseLabels } from './terrain-labels.mjs';
import { polishCards, polishPatronCredos, polishPatronRules, polishFriendPatronEpithets } from './card-translations-pl.mjs?v=1';

let translationSourcesById = new Map();
let translationSourcesByTitle = new Map();

export function setCardTranslationSources(cards) {
  translationSourcesById = new Map(cards.map(card => [card.id, card]));
  translationSourcesByTitle = new Map();
  for (const card of cards) {
    // When two cards share a title, snapshots must resolve them by ID.
    translationSourcesByTitle.set(card.title, translationSourcesByTitle.has(card.title) ? null : card);
  }
}

function storedTranslationField(card, field) {
  if (card && typeof card === 'object' && Object.hasOwn(card, field)) return card[field];
  const id = card?.card_id || card?.id;
  const source = id ? translationSourcesById.get(id) : translationSourcesByTitle.get(typeof card === 'string' ? card : card?.title);
  return source?.[field];
}

const normalizeEffect = value => cardEffectLabel(value).replace(/\s+/g, ' ').trim();
const polishByTitle = new Map(polishCards.map(([title, name, effect, translatedEffect]) =>
  [title, { name, effect: normalizeEffect(effect), translatedEffect }]));

const minorTitleWords = new Set([
  "a",
  "aby",
  "albo",
  "ale",
  "ani",
  "aż",
  "bo",
  "by",
  "czy",
  "gdy",
  "i",
  "jak",
  "lecz",
  "lub",
  "oraz",
  "więc",
  "że",
  "żeby",
  "bez",
  "dla",
  "do",
  "dzięki",
  "ku",
  "między",
  "na",
  "nad",
  "nade",
  "o",
  "od",
  "ode",
  "po",
  "pod",
  "pode",
  "ponad",
  "przed",
  "przede",
  "przez",
  "przeze",
  "przy",
  "spod",
  "sprzed",
  "u",
  "w",
  "we",
  "wśród",
  "z",
  "za",
  "ze",
  "znad",
  "zza",
  "się"
]);

export function formatPolishCardTitle(title) {
  let first = true;
  return title.replace(/\p{L}+(?:['’]\p{L}+)*/gu, word => {
    const lower = word.toLocaleLowerCase('pl');
    if (!first && minorTitleWords.has(lower)) return lower;
    first = false;
    return word[0].toLocaleUpperCase('pl') + word.slice(1);
  });
}

export function polishCardTitle(card) {
  const title = typeof card === 'string' ? card : card?.title;
  if (!title) return '';
  const translated = storedTranslationField(card, 'polish_name')?.trim() || polishByTitle.get(title)?.name;
  if (translated) return formatPolishCardTitle(translated);
  const [, name, epithet] = /^(.+?), (.+)$/.exec(title) || [];
  if (name && Object.hasOwn(polishFriendPatronEpithets, epithet)) return formatPolishCardTitle(name + ', ' + polishFriendPatronEpithets[epithet]);
  return /^New Card(?: \d+)?$/.test(title) ? title.replace('New Card', 'Nowa Karta') : '';
}

export function localizedCardTitle(card) {
  const title = (typeof card === 'string' ? card : card?.title) || '';
  return language === 'pl' ? polishCardTitle(card) || title : title;
}

export function matchesCardTitle(card, query) {
  return [card.title, localizedCardTitle(card)].some(title => title.toLocaleLowerCase().includes(query));
}

const patronLabels = { Vision: 'Wizja', Scoring: 'Wizja', Ability: 'Zdolność', Credo: 'Credo', Coredo: 'Credo' };

function localizePatronParagraph(paragraph) {
  const match = /^(Vision|Scoring|Ability|Credo|Coredo):\s*([\s\S]*)$/.exec(paragraph.trim());
  if (!match) return paragraph;
  const [, label, wording] = match;
  const text = normalizeEffect(wording);
  const credo = label === 'Credo' || label === 'Coredo';
  if (credo) {
    const credoText = text.replace(/^["“]|["”]$/g, '');
    const translated = Object.hasOwn(polishPatronCredos, credoText) ? polishPatronCredos[credoText] : '';
    return translated ? 'Credo: „' + translated + '”' : paragraph;
  }
  const translated = Object.hasOwn(polishPatronRules, text) ? polishPatronRules[text] : t(text);
  return translated === text ? paragraph : patronLabels[label] + ': ' + capitalizePolishGameTerms(translated);
}

// Published Polish overrides may still use the old term even when their source matches.
export function polishRouteEffect(effect, source) {
  if (!effect || !/\b(?:entangle(?:ments?|d|s)?|routes?|links?|linked)\b/i.test(source || '')) return effect;
  return effect
    .replace(/\bsplątań(?!\p{L})/giu, 'Szlaków')
    .replace(/\bsplątaniu\b/giu, 'Szlaku')
    .replace(/\bsplątaniem\b/giu, 'Szlakiem')
    .replace(/\bsplątania\b/giu, 'Szlaki')
    .replace(/\bsplątanie\b/giu, 'Szlak')
    .replace(/\bkażde połączenie\b/giu, 'każdy Szlak')
    .replace(/\bpołączeń(?!\p{L})/giu, 'Szlaków')
    .replace(/\bkoniec połączenia\b/giu, 'koniec Szlaku')
    .replace(/\bprzenieś połączenie\b/giu, 'Przenieś Szlak')
    .replace(/\bna połączonym terenie\b/giu, 'na terenie ze Szlakiem')
    .replace(/\bteren pod tą kartą Ogniwa jest połączony\b/giu, 'z terenu pod tą kartą Ogniwa prowadzi Szlak')
    .replace(/\bpołącz(yć)? (teren pod tą kartą Ogniwa|dowolny (?:pusty )?teren Przepływu)/giu, (phrase, infinitive, terrain) => {
      const action = infinitive ? 'wytyczyć' : /^[A-Z]/.test(phrase) ? 'Wytycz' : 'wytycz';
      return action + ' Szlak z ' + terrain.replace(/dowolny (pusty )?teren/i, (_, empty) => 'dowolnego ' + (empty ? 'pustego ' : '') + 'terenu').replace(/^teren pod/i, 'terenu pod');
    });
}

export function polishCardEffect(card) {
  // An explicit blank suppresses dictionary translations. Null means untranslated.
  if (storedTranslationField(card, 'polish_effect') === '') return '';
  const original = cardEffectLabel(card?.effect);
  const manual = storedTranslationField(card, 'polish_effect')?.trim();
  const manualSource = storedTranslationField(card, 'polish_effect_source');
  if (manual && typeof manualSource === 'string' && normalizeEffect(manualSource) === normalizeEffect(original)) return capitalizePolishGameTerms(polishRouteEffect(manual, card.effect).replace(/\bwęzłów Świata\b/gu, 'Stref Krainy').replace(/\b[Tt]eren(y|ów|ie|u|em|ach|ami)? (Vestige|Flow|Verdant|Radiance)\b/g, (_, ending = '', terrain) => 'teren' + ending + ' ' + ({ Vestige: 'Dziedzictwa', Flow: 'Przepływu', Verdant: 'Zieleni', Radiance: 'Blasku' })[terrain]));
  if (!original.trim()) return '';
  if (card.card_type === 'Patron') {
    const translated = original.split(/(\r?\n\s*\r?\n)/).map(localizePatronParagraph).join('');
    return translated !== original ? translated : '';
  }
  const translation = polishByTitle.get(card.title);
  // A changed source effect must keep its current wording until it is translated.
  return translation?.effect === normalizeEffect(original) ? capitalizePolishGameTerms(translation.translatedEffect || '') : '';
}

function concisePolishTargets(text) {
  return text
    .replace(/\b(?:tę kartę|ta karta) Ogniwa/giu, phrase => phrase.startsWith('T') ? 'To Ogniwo' : 'to Ogniwo')
    .replace(/\btej karty Ogniwa/giu, 'tego Ogniwa')
    .replace(/\btą kartą Ogniwa/giu, 'tym Ogniwem')
    .replace(/\bna tej karcie Ogniwa/giu, 'na tym Ogniwie')
    .replace(/\btej karcie Ogniwa/giu, 'temu Ogniwu')
    .replace(/\bto Ogniwo zmienia typ na Przepływ\. Jeśli zostałaby usunięta/giu, 'To Ogniwo zmienia typ na Przepływ. Jeśli zostałoby usunięte')
    .replace('pod tym Ogniwem, nawet jeśli się nie przemieściła', 'pod tym Ogniwem, nawet jeśli się nie przemieściło')
    .replace('grupie Zieleni tej karty', 'grupie Zieleni tego Ogniwa')
    .replace('usuń to Ogniwo. Jeśli jej Teren', 'usuń to Ogniwo. Jeśli jego Teren');
}

const markerName = /(?<!\p{L})(?:kryzys(?:u|owi|em|y|ów|om|ami|ach)?|ochron(?:a|y|ie|ę|ą|o|om|ami|ach)?|użyźnie(?:ni(?:e|a|u|em|om|ami|ach)|ń)|lumen(?:u|a|owi|em|ie|y|ów|om|ami|ach)?)(?!\p{L})/giu;
const stateDescription = /(?<!\p{L})(?:kryzysie|(?:chronion|użyźnion)(?:y|a|e|ą|ego|ej|emu|ym|ych|ymi)|chronieni|użyźnieni)(?!\p{L})/giu;

function polishTermCase(text) {
  return text.replace(/^(?!\s*(?:Credo|Coredo):).+$/gm, line => line
    .replace(/(?<!\p{L})(?:archiw(?:um|a|ów|om|ami|ach)|horyzon(?:cie|t(?:u|owi|em|y|ów|om|ami|ach)?))(?!\p{L})/giu,
      word => word[0].toUpperCase() + word.slice(1))
    .replace(markerName, word => word[0].toUpperCase() + word.slice(1))
    .replace(stateDescription, (word, index) => {
      const start = /(?:^|[.!?:])\s*$/u.test(line.slice(0, index));
      return (start ? word[0].toUpperCase() : word[0].toLowerCase()) + word.slice(1);
    }));
}

export function capitalizePolishGameTerms(text) {
  return polishTermCase(text).replace(/^(?!\s*(?:Credo|Coredo):).+$/gm, line =>
    concisePolishTargets(polishPhaseLabels(polishActionLabels(line))).replace(/(?<!\p{L})(?:krain(?:a|y|ie|ę|ą|o|om|ami|ach)?|stref(?:a|y|ie|ę|ą|o|om|ami|ach)?|teren(?:u|em|ie|y|ów|om|ami|ach)?|wydarze(?:ń|ni(?:e|a|u|em|om|ami|ach))|ogniw(?:o|a|u|em|ie|om|ami|ach)?|patron(?:a|em|ie|i|owie|ów|om|ami|ach)?)(?!\p{L})/gu,
      word => word[0].toUpperCase() + word.slice(1)));
}

export function polishPlacedTiming(text) {
  return text.replace(/\bWhen Evoked(?=:)/gi, 'Wywołanie')
    .replace(/\bWhen Placed\b/gi, 'Umieszczenie')
    .replace(/\bWhen Shaped(?=:)/gi, 'Kształtowanie')
    .replace(/\bWhen Revealed(?=:)/gi, 'Ujawnienie')
    .replace(/\bWhen Reclaimed(?=:)/gi, 'Odzyskanie')
    .replace(/\bWhen Removed(?=:)/gi, 'Usunięcie');
}

export function localizedCardEffect(card, locale = language) {
  if (locale === 'pl' && storedTranslationField(card, 'polish_effect') === '') return '';
  const effect = (locale === 'pl' && polishCardEffect(card)) || cardEffectLabel(card?.effect);
  return locale === 'pl' ? polishPlacedTiming(effect) : effect;
}
