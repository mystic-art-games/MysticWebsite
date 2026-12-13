import { language, t } from './i18n.mjs?v=add-card-label-1';
import { cardEffectLabel } from './terrain-labels.mjs';
import { polishCards, polishPatronCredos, polishPatronRules, polishFriendPatronEpithets } from './card-translations-pl.mjs?v=1';

const normalizeEffect = value => cardEffectLabel(value).replace(/\s+/g, ' ').trim();
const polishByTitle = new Map(polishCards.map(([title, name, effect, translatedEffect]) =>
  [title, { name, effect: normalizeEffect(effect), translatedEffect }]));

export function localizedCardTitle(card) {
  const title = typeof card === 'string' ? card : card?.title;
  if (language !== 'pl' || !title) return title || '';
  const translated = card?.polish_name?.trim() || polishByTitle.get(title)?.name;
  if (translated) return translated;
  const [, name, epithet] = /^(.+?), (.+)$/.exec(title) || [];
  if (name && Object.hasOwn(polishFriendPatronEpithets, epithet)) return name + ', ' + polishFriendPatronEpithets[epithet];
  return title.replace(/^New Card(?= \d+$|$)/, 'Nowa karta');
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
  return translated === text ? paragraph : patronLabels[label] + ': ' + translated;
}

export function localizedCardEffect(card) {
  const original = cardEffectLabel(card?.effect);
  if (language !== 'pl' || !original.trim()) return original;
  if (card.card_type === 'Patron') return original.split(/(\r?\n\s*\r?\n)/).map(localizePatronParagraph).join('');
  const translation = polishByTitle.get(card.title);
  // A changed source effect must keep its current wording until it is translated.
  return translation?.effect === normalizeEffect(original) ? translation.translatedEffect || original : original;
}
