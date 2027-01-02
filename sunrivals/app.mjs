import { createLanguagePicker, initLanguage, language, t } from './i18n.mjs?v=about-tagline-1';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.mjs';
import { createCommunityApi, resolveLegacyCardAuthors } from './community-api.mjs?v=rarity-1';
import { renderCard, drawFullArtCard, downloadCardPNG, showArtworkSpinner, drawCardSetIcon } from './card-renderer.mjs?v=vestige-1';
import { CardSheetPDF } from './card-sheet-pdf.mjs';
import { PATRONS, FACTION_VISIONS, PATRON_RULES_REVISION, FIRST_BOX_PATRON_IDS, applyPatronOverrides, firstBoxPatronImportRows, patronDisplayName, patronStorageName } from './patrons.mjs?v=aurelia-base-1';
import { CARD_TAGS, normalizeCardTags, seedTagsForCard, tagLabel } from './card-tags.mjs?v=starter-en-1';
import { localizedCardEffect, localizedCardTitle, matchesCardTitle, formatPolishCardTitle, polishCardTitle, polishCardEffect, polishRouteEffect, polishPlacedTiming, capitalizePolishGameTerms, setCardTranslationSources } from './card-localization.mjs?v=vestige-1';
import { terrainLabel, cardEffectLabel, phaseLabels, conciseTargets } from './terrain-labels.mjs';
import { createPlayView } from './play.mjs?v=vestige-1';
import { createBoard } from './board.mjs';

initLanguage(document.querySelector('#site-language'));
for (const label of document.querySelectorAll('[data-card-title]')) {
  label.textContent = localizedCardTitle(label.textContent);
}

const clickSound = new Audio(new URL('./assets/Click.mp3', import.meta.url));
clickSound.volume = 0.22;
document.addEventListener('click', event => {
  if (!event.isTrusted || !(event.target instanceof Element)) return;
  const button = event.target.closest('button, summary, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]');
  if (!button || button.matches(':disabled, [aria-disabled="true"], [data-custom-click-sound]')) return;
  clickSound.currentTime = 0;
  void clickSound.play().catch(() => {});
}, { capture: true });

const DEFAULT_PATRON_NAME = PATRONS[0].name;

document.title = ['127.0.0.1', 'localhost', '::1'].includes(window.location.hostname)
  ? t('Sunrivals — Local Preview')
  : 'Sunrivals';

const $ = selector => document.querySelector(selector);
// Supabase allows this existing callback. The redirect carries the session fragment to Sunrivals.
const AUTH_RETURN_URL = 'https://mysticart.games/helianthe/';
const arrivedFromPasswordRecovery = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';
if (!window.supabase?.createClient) throw new Error('The Supabase client could not be loaded.');
const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
const api = createCommunityApi(client);
const ADMIN_EMAIL = 'dominik.zielinski3@gmail.com';
let authMode = 'sign-in';
let recoveryPending = arrivedFromPasswordRecovery, authReady = false;
let profileSaveStatusTimer = null;
const state = { user: null, isAdmin: false, cards: [], decks: [], profiles: [], ideas: [], card: null, deck: null, profile: null, deckCards: [], deckPreviewCard: null, deckPreviewSerial: 0, deckPatronSerial: 0, artworkUrl: null, artworkLoading: false, artworkError: '', artworkSerial: 0, renderSerial: 0, authVersion: 0, realtimeChannel: null, cardAuthorEdited: false };
const play = createPlayView({ client, getUser: () => state.user, getDecks: () => state.decks, getCards: () => state.cards, getProfiles: () => state.profiles, makeAvatar: avatarElement, requireSignIn: showSignIn, renderCard, getArtworkUrl, getPatronCard: name => patronCardByName(patronByName(name)?.name || name), getPatronFactionIcon, getDefaultPatronName: () => DEFAULT_PATRON_NAME });
let addToDeckCard = null;
let recentDeckCardAddition = null;
const ARTWORK_UPLOAD_LIMIT = 100 * 1024;
const AVATAR_UPLOAD_LIMIT = 80 * 1024;
const DECK_PATRONS_KEY = 'sunrivals-deck-patrons';
const PATRON_CARD_OVERRIDES_KEY = 'sunrivals-patron-card-overrides';
const DELETED_PATRON_CARDS_KEY = 'sunrivals-deleted-patron-cards';
const PATRON_TERRAIN = { Flowbound: 'Flow', Brightworks: 'Radiance', Dreamwardens: 'Symbiosis', Greenweave: 'Verdant' };
const defaultPatronCards = PATRONS.map(patron => ({
  id: `patron:${patron.name}`,
  title: patronDisplayName(patron.name),
  card_type: 'Patron',
  terrain: PATRON_TERRAIN[patron.faction],
  testing_status: 'draft',
  effect: [`Vision: ${patron.scoring}`, patron.ability ? `Ability: ${patron.ability}` : '', `Credo: “${patron.credo}”`].filter(Boolean).join('\n\n'),
  author: 'El Delfin',
  author_ids: [],
  tags: seedTagsForCard(patron.name),
  patron,
}));
let patronSyncVersion = 0;
let cardWriteVersion = 0;
let sharedPatronOverrides = null;
let patronCards = defaultPatronCards;
const terrainCards = ['Radiance', 'Verdant', 'Flow', 'Symbiosis'].map(terrain => ({
  id: `terrain:${terrain.toLowerCase()}`,
  title: terrainLabel(terrain),
  card_type: 'Terrain',
  terrain,
  fullArtTerrain: true,
  fullArtUrl: new URL(`./assets/Terrain_${terrain}_Full_Art.png`, import.meta.url).href,
  tags: [],
}));
terrainCards.push({
  id: 'terrain:card-back',
  title: 'Card Back',
  filterType: 'Others',
  card_type: 'Terrain',
  terrain: 'none',
  fullArtTerrain: true,
  fullArtUrl: new URL('./assets/Terrain_Card_Back.png?v=box-5', import.meta.url).href,
  tags: [],
});
terrainCards.push({
  id: 'terrain:center',
  title: 'Center Card',
  filterType: 'Others',
  card_type: 'Terrain',
  terrain: 'none',
  fullArtTerrain: true,
  fullArtUrl: new URL('./assets/Center_Logo.png?v=a3', import.meta.url).href,
  tags: [],
});
terrainCards.push({
  id: 'terrain:turn-guide',
  title: 'Turn Guide',
  polish_name: 'Przebieg tury',
  filterType: 'Others',
  card_type: 'Terrain',
  terrain: 'none',
  fullArtTerrain: true,
  fullArtUrl: new URL('./assets/Turn_Guide_PL.png', import.meta.url).href,
  tags: [],
});
function renderFactionVisions() {
  const aureliaPatrons = patronCards.filter(card => FIRST_BOX_PATRON_IDS.includes(card.id));
  for (const element of document.querySelectorAll('#factions-view [data-faction-vision]')) {
    const faction = element.dataset.factionVision;
    const card = aureliaPatrons.find(patron => patron.patron.faction === faction);
    const effect = card ? localizedCardEffect(card) : '';
    const vision = effect.match(/^(?:Vision|Wizja|Scoring):[^\S\r\n]*([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n(?:Ability|Zdolność|Credo|Coredo):|(?![\s\S]))/m)?.[1].trim();
    const fallback = language === 'pl' ? t('Aurelia faction vision: ' + faction) : FACTION_VISIONS[faction];
    element.textContent = vision || fallback;
  }
}

for (const element of document.querySelectorAll('#rules-view [data-faction-vision]')) {
  element.textContent = t(FACTION_VISIONS[element.dataset.factionVision]);
}

function renderPatronStories() {
  const gallery = $('.patron-gallery');
  const stories = {
    Greenweave: t('A harvest tells the story of a whole community, from the hands that restored the soil to those that gathered the grain.'),
    Brightworks: t('Every light in Aurelia draws power from somewhere. Behind the promise of progress lies a question about its cost.'),
    Flowbound: t('The docks bring distant villages together. Whoever manages them has a hand in the lives of people on both shores.'),
    Dreamwardens: t('A skill survives when one person takes the time to teach another. That bond is a living part of Aurelia’s heritage.'),
  };
  gallery.replaceChildren();
  for (const [faction, story] of Object.entries(stories)) {
    const card = patronCards.find(item => FIRST_BOX_PATRON_IDS.includes(item.id) && item.patron.faction === faction);
    if (!card) continue;
    const entry = $('#patron-story').content.firstElementChild.cloneNode(true);
    const title = localizedCardTitle(card);
    entry.querySelector('h2').textContent = title;
    entry.querySelector('.patron-community').textContent = t(faction);
    entry.querySelector('p').textContent = story;
    const credo = localizedCardEffect(card).match(/^(?:Credo|Coredo):[ \t]*(.+)$/m)?.[1];
    if (credo) entry.querySelector('blockquote').textContent = credo;
    else entry.querySelector('blockquote').remove();
    const portrait = entry.querySelector('img');
    portrait.src = getPatronFactionIcon(card.patron.name).src;
    if (card.artwork_id) {
      getArtworkUrl(card.artwork_id).then(url => {
        portrait.src = url;
        portrait.classList.add('has-portrait');
      }).catch(() => { /* Keep the faction emblem when artwork is unavailable. */ });
    }
    const button = entry.querySelector('button');
    button.textContent = t('View card');
    button.setAttribute('aria-label', button.textContent + ' · ' + title);
    button.addEventListener('click', () => {
      showTab('cards');
      $('#card-search').value = '';
      clearCardFilters('card');
      renderCardList();
      selectCardFromList(card);
      scrollToCardRow(card.id);
    });
    gallery.append(entry);
  }
}

function readLegacyPatronData(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function refreshTerrainSets() {
  for (const card of terrainCards) {
    if (card.id !== 'terrain:card-back') {
      card.rarity = sharedPatronOverrides?.get(card.id)?.rarity ?? null;
      card.card_set = sharedPatronOverrides?.get(card.id)?.card_set ?? null;
    }
  }
}

function updatePatronImportButton() {
  $('#import-ready-patrons').hidden = !state.isAdmin || !sharedPatronOverrides
    || FIRST_BOX_PATRON_IDS.every(id => sharedPatronOverrides.has(id));
}

function refreshPatronCards() {
  if (sharedPatronOverrides) {
    patronCards = applyPatronOverrides(defaultPatronCards, sharedPatronOverrides);
  } else {
    const overrides = new Map(Object.entries(readLegacyPatronData(PATRON_CARD_OVERRIDES_KEY, {})));
    const deleted = readLegacyPatronData(DELETED_PATRON_CARDS_KEY, []);
    patronCards = applyPatronOverrides(defaultPatronCards, overrides, Array.isArray(deleted) ? deleted : []);
  }
  renderFactionVisions();
  if (!$('#patrons-view').hidden) renderPatronStories();
  updatePatronImportButton();
}

async function saveSharedPatron(patronId, patch) {
  if (!sharedPatronOverrides) throw new Error('Shared Patron storage is unavailable. Try again after the database migration.');
  const saved = await api.savePatronOverride(patronId, patch);
  patronSyncVersion++;
  sharedPatronOverrides.set(saved.patron_id, saved);
  refreshPatronCards();
  play.refreshCollections();
  return patronCards.find(card => card.id === patronId);
}

refreshPatronCards();

function patronImportStatus(message) {
  const notice = $('#patron-import-status');
  notice.textContent = message;
  notice.hidden = !message;
}

async function importReadyPatrons(rows) {
  const button = $('#import-ready-patrons');
  if (!state.isAdmin || !sharedPatronOverrides || button.disabled) return;
  button.disabled = true;
  patronImportStatus(t('Checking existing Patron artwork…'));
  try {
    const missing = rows.filter(row => !sharedPatronOverrides.has(row.patron_id));
    await Promise.all(missing.map(async row => {
      try { await api.fetchArtwork(row.artwork_id); }
      catch { throw new Error(t`The uploaded artwork for ${row.title} could not be found. Import stopped.`); }
    }));
    const added = missing.length ? await api.importPatronOverrides(missing) : [];
    await reloadCollections();
    if (state.card?.patron && !$('#card-field-modal').open) {
      selectCard(patronCards.find(card => card.id === state.card.id) || state.cards[0] || patronCards[0]);
    }
    if (state.deck) void renderDeckPatron(patronByName(state.deck.patron_name));
    patronImportStatus(added.length ? t('Ready Patrons imported. Existing shared cards were kept.') : t('The shared Patron cards already exist.'));
  } catch (cause) {
    patronImportStatus(cause.message);
  } finally {
    button.disabled = false;
  }
}

$('#import-ready-patrons').addEventListener('click', () => {
  if (!state.isAdmin || !sharedPatronOverrides) return;
  try {
    void importReadyPatrons(firstBoxPatronImportRows(readLegacyPatronData(PATRON_CARD_OVERRIDES_KEY, {})));
  } catch {
    patronImportStatus(t('Choose the JSON export from the Chrome session that has all four Ready Patrons.'));
    $('#patron-import-file').click();
  }
});

$('#patron-import-file').addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = '';
  if (!file || !state.isAdmin || !sharedPatronOverrides) return;
  try { await importReadyPatrons(firstBoxPatronImportRows(JSON.parse(await file.text()))); }
  catch (cause) { patronImportStatus(cause.message); }
});

function applyTheme(dark) {
  document.documentElement.classList.toggle('dark-mode', dark);
  document.body.classList.toggle('dark-mode', dark);
  const toggle = $('#theme-toggle');
  toggle.querySelector('.theme-state').textContent = dark ? t('On') : t('Off');
  toggle.setAttribute('aria-pressed', String(dark));
  document.querySelector('meta[name="theme-color"]').content = dark ? '#102f27' : '#153f34';
}

applyTheme(localStorage.getItem('mystic-art-theme') === 'dark');
$('#theme-toggle').addEventListener('click', () => {
  const dark = !document.body.classList.contains('dark-mode');
  localStorage.setItem('mystic-art-theme', dark ? 'dark' : 'light');
  applyTheme(dark);
  if (patronPicker) syncPatronPicker($('#deck-patron-select'));
});

async function compressedArtwork(file) {
  if (!file) return null;
  if (file.size > 20 * 1024 * 1024) throw new Error(t('Artwork must be 20 MB or smaller before compression.'));
  const image = await createImageBitmap(file);
  try {
    let scale = 1;
    for (let pass = 0; pass < 8; pass++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d', { alpha: true });
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= ARTWORK_UPLOAD_LIMIT) {
          const name = file.name.replace(/\.[^.]+$/, '') + '.webp';
          return new File([blob], name, { type: 'image/webp', lastModified: file.lastModified });
        }
      }
      scale *= 0.82;
    }
  } finally { image.close?.(); }
  throw new Error(t('Artwork could not be compressed below 100 KB.'));
}

async function compressedAvatar(file) {
  if (!file) return null;
  if (file.size > 10 * 1024 * 1024) throw new Error(t('Profile photo must be 10 MB or smaller before compression.'));
  const image = await decodeImage(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d', { alpha: false });
    const sourceSize = Math.min(image.width, image.height);
    const sourceX = (image.width - sourceSize) / 2;
    const sourceY = (image.height - sourceSize) / 2;
    context.fillStyle = '#fffdf5';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.76, 0.66, 0.56, 0.46]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob && blob.size <= AVATAR_UPLOAD_LIMIT) return new File([blob], 'profile-photo.webp', { type: 'image/webp' });
    }
  } finally { image.close?.(); }
  throw new Error(t('Profile photo could not be compressed below 80 KB.'));
}

async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(t('Could not prepare the profile photo.')));
    reader.readAsDataURL(file);
  });
}

function fileFromDataUrl(dataUrl) {
  const [header, encoded] = dataUrl.split(',');
  const type = header.match(/^data:([^;]+);base64$/)?.[1] || 'image/webp';
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  return new File([bytes], 'profile-photo.webp', { type });
}

function pendingAvatarKey(email) {
  return `sunrivals-pending-avatar:${String(email || '').trim().toLowerCase()}`;
}

function status(message, error = false) {
  const method = error ? 'error' : 'info';
  console[method](`[Sunrivals] ${message}`);
}

function ownerName(id) {
  if (!id) return 'El Delfin';
  return state.profiles.find(profile => profile.id === id)?.display_name || 'Player';
}

function availablePatrons() {
  const custom = state.cards.filter(card => card.card_type === 'Patron').map(card => ({ name: patronStorageName(card.title), terrain: card.terrain }));
  const customNames = new Set(custom.map(patron => patron.name.toLowerCase()));
  return [...PATRONS.filter(patron => !customNames.has(patron.name.toLowerCase())), ...custom];
}

function patronCardByName(name) {
  return state.cards.find(card => card.card_type === 'Patron' && card.title.toLowerCase() === patronDisplayName(name)?.toLowerCase())
    || patronCards.find(card => card.patron?.name === name);
}

function patronByName(name) {
  const normalized = String(name || '').trim().toLowerCase();
  if (!normalized) return null;
  const patrons = availablePatrons();
  const stored = patrons.find(patron => patron.name.toLowerCase() === normalized);
  if (stored) return stored;
  const current = patrons.find(patron => {
    const card = patronCardByName(patron.name);
    return card && [card.title, polishCardTitle(card)].some(title => title?.toLowerCase() === normalized);
  });
  if (current) return current;
  return patrons.find(patron => {
    const fullName = patron.name.toLowerCase();
    const shortName = patron.name.split(',')[0].trim().toLowerCase();
    const displayName = patronDisplayName(patron.name).toLowerCase();
    return fullName === normalized || shortName === normalized
      || displayName === normalized || displayName.split(',')[0] === normalized;
  }) || null;
}

function savedDeckPatrons() {
  try { return JSON.parse(localStorage.getItem(DECK_PATRONS_KEY) || '{}'); } catch { return {}; }
}

function rememberDeckPatron(deckId, patronName) {
  const saved = savedDeckPatrons();
  if (patronName) saved[deckId] = patronName;
  else delete saved[deckId];
  localStorage.setItem(DECK_PATRONS_KEY, JSON.stringify(saved));
}

function patronFactionClass(faction) {
  return `patron-faction-${String(faction || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function getPatronFactionIcon(name) {
  const patron = patronByName(name);
  if (!patron) return { faction: '', src: '' };
  const terrain = patronPickerTerrain(patron);
  const match = Object.entries(PATRON_TERRAIN).find(([, value]) => value === terrain);
  const faction = match?.[0] || 'Nomads';
  const filename = match ? `Faction_${terrain}.png?v=small-icons` : 'Faction_Nomads_Cairn.png?v=small-icons';
  return { faction, src: new URL(`./assets/${filename}`, import.meta.url).href };
}

function patronPickerTerrain(patron) {
  if (!patron) return '';
  return patron.terrain || patronCardByName(patron.name)?.terrain || PATRON_TERRAIN[patron.faction] || '';
}

function refreshDeckPatronOptions() {
  const select = $('#deck-patron-select');
  const selected = patronByName(select.value)?.name || DEFAULT_PATRON_NAME;
  select.replaceChildren();
  for (const patron of availablePatrons()) select.append(new Option(deckPatronDisplayName(patron), patron.name));
  select.value = selected;
  if (patronPicker) syncPatronPicker(select);
}

function patronPickerColor(patron) {
  if (!patron) return '';
  const dark = document.body.classList.contains('dark-mode');
  const colors = dark
    ? { Flow: '#77b8d1', Radiance: '#e0b65a', Symbiosis: '#bc91dc', Verdant: '#91c99e' }
    : { Flow: '#35758e', Radiance: '#a87318', Symbiosis: '#784997', Verdant: '#488057' };
  return colors[patronPickerTerrain(patron)] || '';
}

let patronPicker = null;
function syncPatronPicker(select) {
  if (!patronPicker) {
    const wrapper = document.createElement('span');
    wrapper.className = 'patron-picker';
    select.before(wrapper);
    wrapper.append(select);
    select.classList.add('patron-select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'patron-picker-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('span');
    menu.className = 'patron-picker-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    wrapper.append(trigger, menu);
    patronPicker = { trigger, menu };
    initArtDecoScrollbars();
    const close = () => { menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); };
    const open = () => { menu.hidden = false; trigger.setAttribute('aria-expanded', 'true'); };
    trigger.addEventListener('click', () => menu.hidden ? open() : close());
    trigger.addEventListener('keydown', event => {
      if (event.key === 'Escape') { close(); return; }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      open();
      const options = [...menu.querySelectorAll('button')];
      (event.key === 'ArrowUp' ? options.at(-1) : options[0])?.focus();
    });
    menu.addEventListener('keydown', event => {
      const options = [...menu.querySelectorAll('button')];
      const index = options.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); close(); trigger.focus(); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        options[(index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
      }
    });
    document.addEventListener('click', event => { if (!wrapper.contains(event.target)) close(); });
    wrapper.addEventListener('focusout', event => { if (!wrapper.contains(event.relatedTarget)) close(); });
  }
  const { trigger, menu } = patronPicker;
  const selected = patronByName(select.value);
  trigger.replaceChildren();
  trigger.className = `patron-picker-trigger${selected ? ` is-patron patron-picker-terrain-${patronPickerTerrain(selected).toLowerCase()}` : ''}`;
  trigger.style.color = patronPickerColor(selected);
  if (selected) {
    const icon = document.createElement('span');
    icon.className = 'patron-picker-icon';
    icon.setAttribute('aria-hidden', 'true');
    trigger.append(icon);
  }
  const selectedName = document.createElement('span');
  selectedName.className = 'patron-picker-name';
  selectedName.textContent = deckPatronDisplayName(selected) || t('No Patron');
  selectedName.style.color = patronPickerColor(selected);
  trigger.append(selectedName);
  trigger.setAttribute('aria-label', `Patron: ${deckPatronDisplayName(selected) || 'No Patron'}`);
  trigger.disabled = select.disabled;
  menu.replaceChildren();
  for (const patron of availablePatrons()) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = `patron-picker-option${patron ? ` is-patron patron-picker-terrain-${patronPickerTerrain(patron).toLowerCase()}` : ''}`;
    option.style.color = patronPickerColor(patron);
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', String((patron?.name || '') === select.value));
    if (patron) {
      const icon = document.createElement('span');
      icon.className = 'patron-picker-icon';
      icon.setAttribute('aria-hidden', 'true');
      option.append(icon);
    }
    const name = document.createElement('span');
    name.className = 'patron-picker-name';
    name.textContent = deckPatronDisplayName(patron) || t('No Patron');
    name.style.color = patronPickerColor(patron);
    option.append(name);
    option.addEventListener('click', () => {
      select.value = patron.name;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      syncPatronPicker(select);
      trigger.focus();
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    menu.append(option);
  }
}

function deckPatronDisplayName(patron) {
  return patron ? localizedCardTitle(patronCardByName(patron.name) || patronDisplayName(patron.name)) : '';
}

function deckPatronElement(deck, className = 'deck-patron') {
  const patron = patronByName(deck?.patron_name);
  const label = document.createElement('span');
  label.className = `${className}${patron ? ` ${patronFactionClass(patron.faction)}` : ''}`;
  label.textContent = deckPatronDisplayName(patron) || t('No Patron');
  return label;
}

function profileById(id) {
  return state.profiles.find(profile => profile.id === id) || null;
}

const avatarArtworkUrls = new Map();
const deckCoverArtworkUrls = new Map();

function avatarElement(profile, className = '') {
  const avatar = document.createElement('span');
  avatar.className = `user-avatar ${className}`.trim();
  avatar.textContent = (profile?.display_name || 'P').trim().charAt(0).toUpperCase() || 'P';
  if (profile?.avatar_id) {
    const image = document.createElement('img');
    image.alt = '';
    avatar.append(image);
    const cachedUrl = avatarArtworkUrls.get(profile.avatar_id);
    if (cachedUrl) {
      image.src = cachedUrl;
    } else {
      void getArtworkUrl(profile.avatar_id).then(url => {
        avatarArtworkUrls.set(profile.avatar_id, url);
        image.src = url;
      }).catch(() => image.remove());
    }
    image.addEventListener('load', () => avatar.classList.add('has-image'));
  }
  return avatar;
}

function authorDisplayElement(ids, fallbackId, { avatarsOnly = false, names = [] } = {}) {
  const display = document.createElement('span');
  display.className = 'author-display';
  const profileIds = Array.isArray(ids) && ids.length ? ids : (fallbackId ? [fallbackId] : []);
  const authors = profileIds.length ? profileIds.map(id => {
    const profile = profileById(id);
    const name = profile?.display_name || ownerName(id);
    return { profile, name };
  }) : names.map(name => ({ profile: null, name }));
  for (const { profile, name } of authors) {
    if (avatarsOnly && authors.length > 1) {
      const avatar = avatarElement(profile || { display_name: name }, 'small');
      avatar.title = name;
      avatar.setAttribute('role', 'img');
      avatar.setAttribute('aria-label', name);
      display.append(avatar);
    } else {
      const person = document.createElement('span');
      person.className = 'author-person';
      person.append(avatarElement(profile, 'small'), document.createTextNode(name));
      display.append(person);
    }
  }
  return display;
}

function renderAccountButton(profile) {
  const account = $('#account-name');
  account.replaceChildren(avatarElement(profile, 'header-avatar'), document.createTextNode(profile?.display_name || 'Profile'));
  account.setAttribute('aria-label', `Open profile for ${profile?.display_name || 'current user'}`);
}

let profileFavoritePreviewSerial = 0;

function renderProfileFavoriteCard(profile) {
  const section = $('#profile-favorite-card');
  const canvas = $('#profile-favorite-card-canvas');
  const empty = $('#profile-favorite-card-empty');
  const serial = ++profileFavoritePreviewSerial;
  section.hidden = false;
  const card = state.cards.find(item => item.id === profile.favorite_card_id);
  canvas.hidden = true;
  empty.hidden = false;
  if (!card) {
    empty.textContent = NO_FAVORITE_CARD_LABEL;
    return;
  }
  showArtworkSpinner(empty);
  canvas.setAttribute('aria-label', localizedCardTitle(card));
  void renderFavoriteCardArtwork(canvas, card, empty, () => serial === profileFavoritePreviewSerial);
}

let favoritePreviewSerial = 0;
let favoritePreviewCard = null;
const favoritePickerStates = new WeakMap();

function hideFavoriteCardPreview() {
  favoritePreviewSerial += 1;
  favoritePreviewCard = null;
  $('#favorite-card-preview').hidden = true;
}

function positionFavoriteCardPreview(x, y) {
  const preview = $('#favorite-card-preview');
  const width = 250;
  const height = 350;
  preview.style.left = `${Math.max(12, Math.min(x + 16, window.innerWidth - width - 12))}px`;
  preview.style.top = `${Math.max(12, Math.min(y + 16, window.innerHeight - height - 12))}px`;
}

async function showFavoriteCardPreview(card, event) {
  const preview = $('#favorite-card-preview');
  const canvas = $('#favorite-card-preview-canvas');
  favoritePreviewCard = card;
  const serial = ++favoritePreviewSerial;
  positionFavoriteCardPreview(event.clientX, event.clientY);
  const note = $('#favorite-card-hover-status');
  canvas.hidden = true;
  showArtworkSpinner(note);
  note.hidden = false;
  preview.hidden = false;
  await renderFavoriteCardArtwork(canvas, card, note, () => serial === favoritePreviewSerial);
}

async function renderFavoriteCardArtwork(canvas, card, note, isCurrent) {
  try {
    const artworkUrl = card.artwork_id ? await getArtworkUrl(card.artwork_id) : '';
    if (!isCurrent()) return;
    const result = await renderCard(canvas, { ...card, author: cardAuthorText(card) }, artworkUrl, isCurrent);
    if (!isCurrent() || result.cancelled) return;
    canvas.hidden = false;
    note.hidden = true;
  } catch {
    if (isCurrent()) note.textContent = t('Artwork could not be loaded.');
  }
}

function setupFavoriteCardPicker(select) {
  if (favoritePickerStates.has(select)) return favoritePickerStates.get(select);
  const wrapper = document.createElement('div');
  wrapper.className = 'favorite-card-picker';
  select.classList.add('favorite-card-native');
  select.parentElement.insertBefore(wrapper, select);
  wrapper.append(select);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'favorite-card-trigger action-choose';
  trigger.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'favorite-card-menu';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = t('Search by card name…');
  search.setAttribute('aria-label', t('Search by card name'));
  const options = document.createElement('div');
  options.setAttribute('role', 'listbox');
  options.setAttribute('aria-label', t('Favorite cards'));
  const empty = document.createElement('p');
  empty.textContent = t('No cards found.');
  empty.hidden = true;
  const searchRow = document.createElement('div');
  searchRow.className = 'favorite-card-search';
  searchRow.append(search);
  menu.append(searchRow, options, empty);
  menu.hidden = true;
  wrapper.append(trigger, menu);
  initArtDecoScrollbars();
  const filter = () => {
    const query = search.value.trim().toLocaleLowerCase();
    let matches = 0;
    for (const option of options.children) {
      option.hidden = Boolean(query) && !option.dataset.cardTitle.includes(query);
      if (!option.hidden) matches++;
    }
    empty.hidden = matches > 0;
    hideFavoriteCardPreview();
  };
  const frame = wrapper.closest('dialog, .panel, .auth-modal-card');
  const positionMenu = () => {
    if (menu.hidden) return;
    const inset = 6;
    const gap = 4;
    const anchor = wrapper.getBoundingClientRect();
    const bounds = frame?.getBoundingClientRect();
    const top = Math.max(bounds?.top ?? 0, 0) + inset;
    const bottom = Math.min(bounds?.bottom ?? document.documentElement.clientHeight, document.documentElement.clientHeight) - inset;
    const below = bottom - anchor.bottom - gap;
    const above = anchor.top - top - gap;
    const opensAbove = below < 160 && above > below;
    menu.classList.toggle('opens-above', opensAbove);
    menu.style.setProperty('--favorite-menu-space', `${Math.max(0, opensAbove ? above : below)}px`);
  };
  if (frame) new ResizeObserver(positionMenu).observe(frame);
  window.addEventListener('resize', positionMenu);
  window.addEventListener('scroll', positionMenu, { capture: true, passive: true });

  const stateForPicker = { wrapper, trigger, menu, options, filter };
  search.addEventListener('input', filter);
  wrapper.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || menu.hidden) return;
    event.preventDefault();
    closeFavoriteCardPicker(menu);
    trigger.focus();
  });
  favoritePickerStates.set(select, stateForPicker);
  trigger.addEventListener('click', event => {
    event.stopPropagation();
    const open = !menu.hidden;
    document.querySelectorAll('.favorite-card-menu').forEach(closeFavoriteCardPicker);
    if (open) return;
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    filter();
    positionMenu();
    search.focus({ preventScroll: true });
  });
  wrapper.addEventListener('mouseleave', hideFavoriteCardPreview);
  return stateForPicker;
}

function closeFavoriteCardPicker(menu) {
  menu.hidden = true;
  menu.closest('.favorite-card-picker').querySelector('.favorite-card-trigger').setAttribute('aria-expanded', 'false');
  hideFavoriteCardPreview();
}

const NO_FAVORITE_CARD_LABEL = t('Not sure yet...');

function populateFavoriteCards(select, selectedId = '') {
  const picker = setupFavoriteCardPicker(select);
  select.replaceChildren(new Option(NO_FAVORITE_CARD_LABEL, ''));
  for (const card of state.cards) select.append(new Option(localizedCardTitle(card), card.id));
  select.value = selectedId || '';
  picker.options.replaceChildren();
  const addOption = card => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'favorite-card-option';
    option.setAttribute('role', 'option');
    const title = card ? localizedCardTitle(card) : NO_FAVORITE_CARD_LABEL;
    option.dataset.cardTitle = [title, card?.title].filter(Boolean).join('\n').toLocaleLowerCase();
    if (card) option.append(cardTypeIconElement(card));
    const label = document.createElement('span');
    label.className = `favorite-card-option-label card-list-title ${terrainClass(card?.terrain)}`;
    label.textContent = title;
    option.append(label);
    option.addEventListener('mouseenter', event => {
      if (card) void showFavoriteCardPreview(card, event);
      else hideFavoriteCardPreview();
    });
    option.addEventListener('mousemove', event => {
      if (favoritePreviewCard === card && !$('#favorite-card-preview').hidden) positionFavoriteCardPreview(event.clientX, event.clientY);
    });
    option.addEventListener('click', () => {
      select.value = card?.id ?? '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      updateFavoriteCardTrigger(select);
      closeFavoriteCardPicker(picker.menu);
      picker.trigger.focus();
    });
    picker.options.append(option);
  };
  addOption(null);
  for (const card of state.cards) addOption(card);
  picker.filter();
  updateFavoriteCardTrigger(select);
}

function updateFavoriteCardTrigger(select) {
  const picker = favoritePickerStates.get(select);
  if (!picker) return;
  const card = state.cards.find(item => item.id === select.value);
  picker.trigger.replaceChildren();
  if (card) {
    picker.trigger.append(cardTypeIconElement(card));
    const label = document.createElement('span');
    label.className = `favorite-card-option-label ${terrainClass(card.terrain)}`;
    label.textContent = localizedCardTitle(card);
    picker.trigger.append(label);
  } else picker.trigger.textContent = NO_FAVORITE_CARD_LABEL;
}

document.addEventListener('click', event => {
  if (event.target.closest('.favorite-card-picker')) return;
  document.querySelectorAll('.favorite-card-menu').forEach(closeFavoriteCardPicker);
});

function authorNames(ids, fallbackId) {
  const profileIds = Array.isArray(ids) && ids.length ? ids : (fallbackId ? [fallbackId] : []);
  return profileIds.map(id => ownerName(id)).filter(Boolean);
}

function cardAuthorNames(card) {
  if (card.author) return card.author.split(',').map(name => name.trim()).filter(Boolean);
  const names = authorNames(card.author_ids);
  if (names.length) return names;
  return authorNames([], card.owner_id);
}

function cardAuthorText(card) {
  return cardAuthorNames(card).join(', ');
}

function initialCardAuthorIds(card) {
  if (!card) return [state.user?.id].filter(Boolean);
  if (card.author) {
    const names = cardAuthorNames(card);
    const ids = names.map(name => state.profiles.find(profile => (profile.display_name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase())?.id);
    return ids.every(Boolean) ? ids : [];
  }
  if (card.author_ids?.length) return card.author_ids;
  return [card.owner_id].filter(Boolean);
}

function renderAuthorOptions(container, selectedIds, originalAuthor = '') {
  container.replaceChildren();
  if (originalAuthor && !selectedIds.length) {
    const current = document.createElement('p');
    current.className = 'form-hint';
    current.textContent = t`Current author: ${originalAuthor}`;
    container.append(current);
  }
  for (const profile of state.profiles) {
    const label = document.createElement('label');
    label.className = 'author-option';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = profile.id;
    input.checked = selectedIds.includes(profile.id);
    label.append(input, avatarElement(profile, 'small'), document.createTextNode(profile.display_name || 'Player'));
    container.append(label);
  }
}

function selectedAuthorIds(container) {
  return [...container.querySelectorAll('input:checked')].map(input => input.value);
}

function deckAuthorChoice(id) {
  const profile = profileById(id);
  const name = profile?.display_name || ownerName(id);
  const choice = document.createElement('span');
  choice.className = 'deck-author-choice';
  const avatar = avatarElement(profile || { display_name: name }, 'small');
  avatar.setAttribute('aria-hidden', 'true');
  avatar.dataset.initial = avatar.firstChild.textContent;
  avatar.firstChild.remove();
  const label = document.createElement('span');
  label.textContent = name;
  choice.append(avatar, label);
  return choice;
}

function renderDeckAuthorPicker(selectedId) {
  const trigger = $('#deck-author-trigger');
  trigger.replaceChildren(...(selectedId ? [deckAuthorChoice(selectedId)] : []));
  const authorIds = new Set(state.profiles.map(profile => profile.id));
  if (selectedId) authorIds.add(selectedId);
  $('#deck-author-options').replaceChildren(...[...authorIds].map(id => {
    const option = button('', () => {
      $('#deck-author-menu:popover-open')?.hidePopover();
      if (id !== selectedId) void saveDeckHeader({ author_ids: [id] });
    }, 'patron-picker-option');
    option.type = 'button';
    if (id === selectedId) option.setAttribute('aria-current', 'true');
    option.append(deckAuthorChoice(id));
    return option;
  }));
}

function cardTypeIconElement(card) {
  const icon = document.createElement('span');
  icon.className = `card-type-icon card-kind-icon kind-${card.card_type.toLowerCase()} ${terrainClass(card.terrain)}`;
  icon.title = card.card_type;
  return icon;
}

function eventIconColor(terrain) {
  return {
    Symbiosis: '#784997', Flow: '#35758e', Verdant: '#488057', Radiance: '#b88425',
  }[terrain] || '#909592';
}

function terrainClass(terrain) {
  return ['Symbiosis', 'Flow', 'Verdant', 'Radiance'].includes(terrain) ? `terrain-${terrain.toLowerCase()}` : 'terrain-event';
}

function cardListIcons(card) {
  const icons = document.createElement('span');
  icons.className = 'card-list-icons';
  if (card.fullArtTerrain) {
    const thumbnail = document.createElement('img');
    thumbnail.className = 'terrain-art-thumbnail';
    thumbnail.style.filter = card.artFilter || '';
    thumbnail.src = card.fullArtUrl;
    thumbnail.alt = '';
    icons.append(thumbnail);
    return icons;
  }
  const faction = document.createElement('span');
  faction.className = `card-faction-icon ${terrainClass(card.terrain)}`;
  faction.title = terrainLabel(card.terrain) || t('No Terrain');
  faction.setAttribute('aria-hidden', 'true');
  const type = document.createElement('span');
  type.className = `card-kind-icon kind-${card.card_type.toLowerCase()} ${terrainClass(card.terrain)}`;
  type.title = card.card_type;
  type.setAttribute('aria-hidden', 'true');
  icons.append(faction, type);
  return icons;
}

function button(label, action, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.addEventListener('click', action);
  return element;
}

const board = createBoard($('#board-view'), {
  getUserId: () => state.user?.id,
  getDecks: () => state.decks,
  getCards: () => state.cards,
  getPatron: deck => patronCardByName(patronByName(deck.patron_name)?.name),
  listDeckCards: id => api.listDeckCards(id),
  getArtworkUrl, renderCard, openCardEditor,
});
const ABOUT_TAB_NAMES = [...document.querySelectorAll('[data-about-tab]')].map(tab => tab.dataset.aboutTab);
const TAB_NAMES = [...ABOUT_TAB_NAMES, 'cards', 'decks', 'board', 'play', 'profiles', 'get-the-game'];
function requestedDeck() {
  const url = new URL(window.location.href);
  if (url.hash.startsWith('#decks?')) {
    const id = new URLSearchParams(url.hash.slice('#decks?'.length)).get('deck');
    return id ? { id } : null;
  }
  const deckPath = url.pathname.match(/^\/sunrivals\/decks\/([^/]+)\/?$/);
  let name = url.searchParams.get('deck');
  if (deckPath) {
    try { name = decodeURIComponent(deckPath[1]); }
    catch { return null; }
  }
  return !url.hash && name ? { name, id: url.searchParams.get('deckId') } : null;
}

function deckUrlName(deck) {
  const name = deck.name.trim().replace(/\s+/g, '_') || 'Deck';
  return name === '.' || name === '..' ? '_' + name : name;
}

function updateDeckUrl(deck) {
  if (requestedTab() !== 'decks') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('deck');
  url.searchParams.delete('deckId');
  url.pathname = '/sunrivals/decks';
  url.hash = '';
  if (deck) {
    const name = deckUrlName(deck);
    url.pathname += '/' + encodeURIComponent(name);
    if (state.decks.some(item => item.id !== deck.id && deckUrlName(item) === name)) {
      url.searchParams.set('deckId', deck.id);
    }
  }
  if (url.href !== window.location.href) window.history.replaceState(null, '', url);
}

function requestedTab() {
  if (requestedDeck()) return 'decks';
  const url = new URL(window.location.href);
  const legacyTab = url.hash.slice(1).toLowerCase();
  const pathTab = url.pathname.match(/^\/sunrivals\/([^/]+)\/?$/)?.[1];
  const name = legacyTab || pathTab || (url.searchParams.has('room') ? 'play' : 'about');
  if (name === 'rules-glossary') return 'glossary';
  return TAB_NAMES.includes(name) ? name : 'about';
}

function showTab(name, { updateUrl = true } = {}) {
  if (!TAB_NAMES.includes(name)) name = 'about';
  document.querySelector('.filter-menu:popover-open')?.hidePopover();
  if (updateUrl && name === 'decks' && state.deck) void selectDeck(null, { updateUrl: false });
  closeMobileMenu();
  if (name !== 'decks') closeDeckCardPreview();
  for (const tab of TAB_NAMES) {
    $(`#${tab}-view`).hidden = tab !== name;
  }
  const inAbout = ABOUT_TAB_NAMES.includes(name);
  $('#about-section').hidden = !inAbout;
  const primaryTab = inAbout ? 'about' : name;
  for (const tab of $('#tabs').querySelectorAll('[data-tab]')) {
    const active = tab.dataset.tab === primaryTab;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  for (const tab of document.querySelectorAll('[data-about-tab]')) {
    const active = tab.dataset.aboutTab === name;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  if (name === 'patrons') renderPatronStories();
  if (inAbout) {
    const selected = $('[data-about-tab][aria-selected="true"]');
    selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const content = document.querySelector('#' + name + '-view .about-content');
    if (content) content.scrollTop = 0;
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (updateUrl) {
    const url = new URL(window.location.href);
    url.searchParams.delete('deck');
    url.searchParams.delete('deckId');
    // Keep Board reloadable even on preview servers without a Board route.
    url.pathname = name === 'board' ? '/sunrivals/' : '/sunrivals/' + name;
    url.hash = name === 'board' ? 'board' : '';
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }
  play.setVisible(name === 'play');
  board.setVisible(name === 'board');
  if (name === 'ideas') void loadIdeas();
}

function ideaAuthor(idea) {
  const profile = profileById(idea.author_id);
  const author = document.createElement('span');
  author.className = 'idea-author';
  author.append(avatarElement(profile || { display_name: idea.author_name }, 'idea-avatar'));
  const name = document.createElement('span');
  name.textContent = profile?.display_name || idea.author_name || t('Player');
  author.append(name);
  return author;
}

function renderIdeas() {
  const list = $('#ideas-list');
  list.replaceChildren();
  $('#ideas-count').textContent = t`${state.ideas.length} ${state.ideas.length === 1 ? 'idea' : 'ideas'}`;
  for (const [index, idea] of state.ideas.entries()) {
    const card = document.createElement('article');
    card.className = `idea-note idea-note-${index % 4}`;
    const marker = document.createElement('span');
    marker.className = 'idea-note-pin';
    marker.setAttribute('aria-hidden', 'true');
    const number = document.createElement('span');
    number.className = 'idea-note-number';
    number.textContent = t`IDEA ${String(index + 1).padStart(2, '0')}`;
    const title = document.createElement('h2');
    title.textContent = idea.title;
    const body = document.createElement('p');
    body.className = 'idea-note-body';
    body.textContent = idea.body;
    card.append(marker, number, title, body);
    if (idea.body.length > 75 || idea.body.split('\n').length > 3) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'idea-note-toggle';
      toggle.textContent = t('Read more');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        const expanded = card.classList.toggle('idea-note-expanded');
        toggle.textContent = expanded ? t('Show less') : t('Read more');
        toggle.setAttribute('aria-expanded', String(expanded));
      });
      card.append(toggle);
    }
    card.append(ideaAuthor(idea));
    list.append(card);
  }
  $('#idea-form').hidden = !state.user;
  $('#idea-signin-prompt').hidden = Boolean(state.user);
  const author = $('#idea-form-author');
  author.replaceChildren();
  if (state.user) author.append(ideaAuthor({ author_id: state.user.id, author_name: ownerName(state.user.id) }));
}

async function loadIdeas() {
  const list = $('#ideas-list');
  list.textContent = t('Loading ideas…');
  try {
    state.ideas = await api.listIdeas();
    renderIdeas();
  } catch (cause) {
    list.textContent = t('Ideas could not be loaded. Please try again later.');
    $('#ideas-count').textContent = '';
    $('#idea-form').hidden = true;
    $('#idea-signin-prompt').hidden = true;
    console.error('Could not load ideas:', cause);
  }
}

function closeMobileMenu() {
  const menu = $('#tabs');
  const toggle = $('#mobile-menu-toggle');
  if (!menu || !toggle) return;
  menu.classList.remove('mobile-menu-open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', t('Open navigation menu'));
}

function refreshCardAuthorFilter() {
  const authors = [...new Set([
    ...patronCards.flatMap(cardAuthorNames),
    ...state.profiles.map(profile => profile.display_name || ownerName(profile.id)),
    ...state.cards.flatMap(cardAuthorNames),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const options = authors.map(author => [author, author]);
  renderFilterOptions('card-filter-author', options, renderCardList, { single: true });
  renderFilterOptions('deck-card-filter-author', options, renderDeckCards, { single: true });
}

function renderFilterOptions(groupId, entries, render, { single = false, iconKind } = {}) {
  const group = $(`#${groupId}`);
  const existing = [...group.children];
  if (existing.length === entries.length && entries.every(([value, label], index) =>
    existing[index].dataset.value === value && existing[index].textContent === label)) return;
  const selected = cardFilterStates(groupId);
  const options = entries.map(([value, label]) => {
    const option = button(label, () => {
      const current = option.getAttribute('aria-pressed');
      const next = { false: 'true', true: 'mixed', mixed: 'false' }[current];
      if (single && next === 'true') {
        for (const item of group.querySelectorAll('[aria-pressed="true"]')) setCardFilterState(item, 'false');
      }
      setCardFilterState(option, next);
      render();
    }, 'filter-option');
    option.type = 'button';
    option.dataset.value = value;
    setCardFilterState(option, selected.get(value) ?? 'false');
    if (iconKind === 'set') {
      const icon = cardTableSetIcon(value);
      if (icon) option.prepend(icon);
    } else if (iconKind && value !== 'Others') {
      const icon = document.createElement('span');
      const terrain = terrainClass(value === 'none' ? '' : value);
      icon.className = iconKind === 'type'
        ? `card-kind-icon kind-${value.toLowerCase()} terrain-event`
        : `card-faction-icon ${terrain}`;
      icon.setAttribute('aria-hidden', 'true');
      option.prepend(icon);
      if (iconKind === 'terrain') option.classList.add('filter-terrain-option', terrain);
    }
    return option;
  });
  group.replaceChildren(...options);
}

function initializeCardFilters(prefix, types, render) {
  renderFilterOptions(`${prefix}-filter-type`, types.map(type => [type, t(type)]), render, { iconKind: 'type' });
  renderFilterOptions(`${prefix}-filter-terrain`, ['Symbiosis', 'Flow', 'Verdant', 'Radiance', 'none']
    .map(terrain => [terrain, terrain === 'none' ? 'Nomads' : terrainLabel(terrain)]), render, { iconKind: 'terrain' });
  renderFilterOptions(`${prefix}-filter-status`, ['draft', 'ready'].map(status => [status, cardTestingStatusLabel(status)]), render, { single: true });
  const sets = [...$('#card-form').elements.card_set.options].map(option => [option.value, option.textContent]);
  renderFilterOptions(`${prefix}-filter-set`, sets, render, { iconKind: 'set' });
  const trigger = $(`#${prefix}-filter-trigger`);
  const table = prefix === 'card' ? $('#cards-view .card-table-shell') : $('.deck-card-table-shell');
  initializePickerMenu(trigger, $(`#${prefix}-filter-menu`), trigger.closest('.card-filters'), table);
}

function initializePickerMenu(trigger, menu, anchor, rightEdgeTarget = null) {
  const sizeToAuthors = menu.classList.contains('author-content-menu');
  const positionMenu = () => {
    const gap = 6;
    const viewport = document.documentElement;
    const button = trigger.getBoundingClientRect();
    const toolbar = anchor.getBoundingClientRect();
    const below = viewport.clientHeight - button.bottom;
    const above = button.top;
    const openBelow = below >= Math.min(280, above);
    const targetRight = rightEdgeTarget?.getBoundingClientRect().right ?? toolbar.right;
    const preferredWidth = rightEdgeTarget ? Math.max(toolbar.right, targetRight) - toolbar.left : Math.min(toolbar.width, 608);
    const availableWidth = viewport.clientWidth - 2 * gap;
    if (sizeToAuthors) menu.style.minWidth = `${Math.min(toolbar.width, availableWidth)}px`;
    const width = sizeToAuthors
      ? menu.getBoundingClientRect().width || Math.min(toolbar.width, availableWidth)
      : Math.min(preferredWidth, availableWidth);
    if (!sizeToAuthors) menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(gap, Math.min(toolbar.left, viewport.clientWidth - width - gap))}px`;
    menu.style.top = openBelow ? `${button.bottom + gap}px` : 'auto';
    menu.style.bottom = openBelow ? 'auto' : `${viewport.clientHeight - button.top + gap}px`;
    menu.style.setProperty('--filter-menu-space', `${Math.max(0, (openBelow ? below : above) - 2 * gap)}px`);
  };
  menu.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') positionMenu();
  });
  menu.addEventListener('toggle', event => {
    const open = event.newState === 'open';
    trigger.setAttribute('aria-expanded', String(open));
    if (open && sizeToAuthors) positionMenu();
  });
  const repositionOpenMenu = () => {
    if (menu.matches(':popover-open')) positionMenu();
  };
  window.addEventListener('resize', repositionOpenMenu);
  window.addEventListener('scroll', repositionOpenMenu, { capture: true, passive: true });
}

function removableChip(label, accessibleLabel, remove) {
  const chip = button(label, remove, 'card-tag active-filter-chip');
  chip.type = 'button';
  chip.setAttribute('aria-label', accessibleLabel);
  const close = document.createElement('span');
  close.className = 'active-filter-remove';
  close.setAttribute('aria-hidden', 'true');
  close.textContent = '×';
  chip.append(close);
  return chip;
}

function renderActiveCardFilters(prefix, render, query = '') {
  const summary = $(`#${prefix}-active-filters`);
  const filters = summary.closest('.card-filters');
  const active = [...filters.querySelectorAll('.filter-option:not([aria-pressed="false"])')].map(option => ({
    group: option.parentElement.id,
    value: option.dataset.value,
    label: option.textContent,
    mode: option.getAttribute('aria-pressed'),
  }));
  if (query) active.unshift({ group: 'card-search', value: query, label: t`Search: ${query}`, mode: 'true' });
  if (!active.length) {
    if (summary.textContent !== t('No active filters')) summary.textContent = t('No active filters');
    return;
  }
  if (summary.children.length === active.length + 1 && active.every(({ group, value, label, mode }, index) => {
    const data = summary.children[index].dataset;
    return data.group === group && data.value === value && data.label === label && data.mode === mode;
  })) return;
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'clear-card-filters';
  clear.textContent = '×';
  clear.title = t('Clear all filters');
  clear.setAttribute('aria-label', clear.title);
  clear.addEventListener('click', () => {
    clearCardFilters(prefix);
    if (prefix === 'card') $('#card-search').value = '';
    render();
    $(`#${prefix}-filter-trigger`).focus();
  });
  summary.replaceChildren(...active.map(({ group, value, label, mode }, index) => {
    const excluded = mode === 'mixed';
    const chip = removableChip(label, excluded ? `Remove exclusion: ${label}` : `Remove filter: ${label}`, () => {
      const source = $(`#${group}`);
      if (group === 'card-search') source.value = '';
      else {
        const option = [...source.children].find(item => item.dataset.value === value);
        if (option) setCardFilterState(option, 'false');
      }
      render();
      const next = summary.children[index] || summary.lastElementChild || $(`#${prefix}-filter-trigger`);
      next.focus();
    });
    if (group.endsWith('-filter-set')) {
      const icon = cardTableSetIcon(value);
      if (icon) chip.prepend(icon);
    }
    if (excluded) {
      const icon = document.createElement('span');
      icon.className = 'filter-exclusion-icon';
      icon.setAttribute('aria-hidden', 'true');
      chip.prepend(icon);
      chip.classList.add('is-excluded');
    }
    Object.assign(chip.dataset, { group, value, label, mode });
    return chip;
  }), clear);
}

function setCardFilterState(option, mode) {
  option.setAttribute('aria-pressed', mode);
  if (mode === 'mixed') option.setAttribute('aria-label', t`Exclude ${option.textContent}`);
  else option.removeAttribute('aria-label');
}

function cardFilterStates(groupId) {
  return new Map([...$(`#${groupId}`).querySelectorAll('.filter-option:not([aria-pressed="false"])')]
    .map(option => [option.dataset.value, option.getAttribute('aria-pressed')]));
}

function cardTags(card) {
  return Array.isArray(card?.tags) ? card.tags : [];
}

function clearCardFilters(prefix) {
  const filters = $(`#${prefix}-filter-menu`);
  for (const option of filters.querySelectorAll('.filter-option:not([aria-pressed="false"])')) setCardFilterState(option, 'false');
}

function renderTagFilters(groupId, cards, render) {
  const tags = [...new Set(cards.flatMap(cardTags))].sort((a, b) => tagLabel(a).localeCompare(tagLabel(b)));
  renderFilterOptions(groupId, tags.map(tag => [tag, tagLabel(tag)]), render);
  $(`#${groupId}`).parentElement.hidden = !tags.length;
}

function readCardFilters(prefix) {
  return Object.fromEntries(['type', 'status', 'set', 'author', 'terrain', 'tags']
    .map(group => [group, cardFilterStates(`${prefix}-filter-${group}`)]));
}

function matchesFilter(selection, values, requireAll = false) {
  const included = [];
  for (const [value, mode] of selection) {
    if (mode === 'mixed' && values.includes(value)) return false;
    if (mode === 'true') included.push(value);
  }
  if (!included.length) return true;
  return requireAll ? included.every(value => values.includes(value)) : included.some(value => values.includes(value));
}

function matchesCardFilters(card, filters) {
  const statuses = card.fullArtTerrain ? [] : [card.testing_status === 'ready' ? 'ready' : 'draft'];
  return matchesFilter(filters.type, [card.filterType ?? card.card_type])
    && matchesFilter(filters.status, statuses)
    && matchesFilter(filters.set, [card.card_set ?? ''])
    && (!filters.author.size || matchesFilter(filters.author, cardAuthorNames(card)))
    && matchesFilter(filters.terrain, [card.terrain || 'none'])
    && matchesFilter(filters.tags, cardTags(card), true);
}

function cardTestingStatusLabel(status) {
  return status === 'ready' ? t('Balanced') : t('Needs Balancing');
}

const checkedCards = new Map();
const fanLayers = new Map();
let activeFanRenders = 0;

async function paintFanLayer(layer) {
  const { card, canvas, width } = layer;
  const current = () => fanLayers.get(card.id) === layer;
  if (card.fullArtTerrain) {
    const image = new Image();
    image.src = card.fullArtUrl;
    await image.decode();
    if (!current()) return;
    const full = document.createElement('canvas');
    drawFullArtCard(full, image, card.artFilter);
    canvas.width = width;
    canvas.height = Math.round(width * 1.4);
    canvas.getContext('2d').drawImage(full, 0, 0, width, canvas.height);
    return;
  }
  const artwork = card.artwork_id ? await getArtworkUrl(card.artwork_id).catch(() => '') : '';
  if (current()) await renderCard(canvas, { ...card, author: cardAuthorText(card) }, artwork, current,
    { getPixelWidth: () => width });
}

function paintPendingFanLayers() {
  for (const layer of fanLayers.values()) {
    if (activeFanRenders >= 3) break;
    if (layer.started) continue;
    layer.started = true;
    activeFanRenders++;
    void paintFanLayer(layer).then(() => { layer.canvas.style.visibility = ''; })
      .catch(error => status(error.message, true))
      .finally(() => {
        activeFanRenders--;
        paintPendingFanLayers();
      });
  }
}

function syncSelectionFan() {
  const fan = $('#selection-fan');
  const cards = checkedCards.size > 1 ? [...checkedCards.values()] : [];
  if (!cards.length) {
    fanLayers.clear();
    fan.replaceChildren();
    return;
  }
  // Keep the first few faces distinct, then compress the spread for large selections.
  const spread = Math.min(20, 9 + (cards.length - 2) * 4);
  fan.style.setProperty('--fan-width', (94 - spread * 1.1) + '%');
  fan.setAttribute('aria-label', $('#selection-count').textContent);
  for (const id of fanLayers.keys()) {
    if (!checkedCards.has(String(id))) fanLayers.delete(id);
  }
  const faces = cards.map((card, index) => {
    const width = index === 0 ? 720 : index < 6 ? 420 : 180;
    let layer = fanLayers.get(card.id);
    if (layer?.card !== card || layer.width !== width) {
      const canvas = document.createElement('canvas');
      canvas.style.visibility = 'hidden';
      canvas.setAttribute('aria-label', localizedCardTitle(card));
      layer = { card, canvas, width };
      fanLayers.set(card.id, layer);
    }
    const position = 0.5 - index / (cards.length - 1);
    layer.canvas.style.zIndex = String(cards.length - index);
    layer.canvas.style.transform = `translateX(${position * 8}%) rotate(${position * spread}deg)`;
    return layer.canvas;
  });
  fan.replaceChildren(...faces);
  paintPendingFanLayers();
}

let selectionAnchor = null;
const bulkEligible = card => ['Entity', 'Event'].includes(card.card_type) && !card.patron && !card.fullArtTerrain;
function syncCardSelection() {
  const count = checkedCards.size;
  const rows = [...$('#card-list').querySelectorAll('[data-card-id]')];
  let visible = 0;
  for (const row of rows) {
    const checked = checkedCards.has(row.dataset.cardId);
    if (checked) visible++;
    row.querySelector('.card-check').checked = checked;
    row.classList.toggle('selected', count ? checked : row.dataset.cardId === String(state.card?.id));
  }
  const all = $('#select-visible');
  all.checked = visible > 0 && visible === rows.length;
  all.indeterminate = visible > 0 && visible < rows.length;
  all.disabled = !rows.length;
  $('#selection-actions').hidden = !count;
  $('#selection-preview').hidden = !count;
  $('#selection-count').textContent = t`Selected cards: ${count}`;
  const eligible = [...checkedCards.values()].every(bulkEligible);
  $('#selection-add').disabled = !eligible || !state.decks.some(ownsDeck);
  $('#selection-hint').hidden = count < 2 || eligible;
  $('#fan-actions').hidden = count < 2;
  $('#cards-view').classList.toggle('bulk-preview', count > 1);
  syncSelectionFan();
  if (count === 1) {
    const only = checkedCards.values().next().value;
    if (only.id !== state.card?.id) selectCard(only);
  }
}

function changeSelection(cards, checked) {
  for (const card of cards) {
    if (checked) checkedCards.set(String(card.id), card);
    else checkedCards.delete(String(card.id));
  }
  if (!checkedCards.size) selectionAnchor = null;
  else if (checked && cards.length === 1) selectionAnchor = cards[0].id;
  if (!$('#selection-pdf').dataset.exporting) $('#selection-status').hidden = true;
  syncCardSelection();
}

$('#selection-preview').addEventListener('click', () => {
  $('#card-heading').textContent = checkedCards.size > 1
    ? t('Cards') : localizedCardTitle(state.card);
  $('#cards-view').classList.add('mobile-editor-open');
  document.body.classList.add('mobile-editor-visible');
});
$('#selection-clear').addEventListener('click', () => {
  changeSelection([...checkedCards.values()], false);
  if ($('#cards-view').classList.contains('mobile-editor-open')) closeMobileEditor();
});
$('#selection-add').addEventListener('click', () => openAddToDeckModal([...checkedCards.values()]));
$('#select-visible').addEventListener('change', event => {
  const cards = new Map([...state.cards, ...patronCards, ...terrainCards].map(card => [String(card.id), card]));
  const visible = [...$('#card-list').querySelectorAll('[data-card-id]')].map(row => cards.get(row.dataset.cardId)).filter(Boolean);
  changeSelection(visible, event.target.checked);
});

function selectCardFromList(card) {
  if (checkedCards.size) changeSelection([...checkedCards.values()], false);
  if (state.card === card) {
    $('#cards-view').classList.add('mobile-editor-open');
    document.body.classList.add('mobile-editor-visible');
    return;
  }
  selectCard(card, { openMobile: true });
}

function syncSelectedCardRow(cardId) {
  const list = $('#card-list');
  if (checkedCards.size) return;
  list.querySelector('.card-list-item.selected')?.classList.remove('selected');
  if (cardId != null) [...list.children].find(row => row.dataset.cardId === String(cardId))?.classList.add('selected');
}

const pendingCardTableEdits = new Set();

function canEditCardTableField(card, field) {
  if (card.fullArtTerrain) {
    return (field === 'card_set' || (field === 'rarity' && card.terrain !== 'none')) && card.id !== 'terrain:card-back' && Boolean(state.user && state.isAdmin);
  }
  return canEditCard(card);
}

function cardTableField(card, field, label, value, options, className, editable = true) {
  if (!editable || !canEditCardTableField(card, field)) {
    const cell = document.createElement('span');
    cell.className = className;
    cell.textContent = options.get(value) ?? value;
    return cell;
  }
  const select = document.createElement('select');
  select.name = field;
  select.className = className + ' card-table-edit';
  select.setAttribute('aria-label', `${label}: ${localizedCardTitle(card)}`);
  for (const [optionValue, optionLabel] of options) select.append(new Option(optionLabel, optionValue));
  if (!options.has(value)) select.append(new Option(value, value));
  select.value = value;
  select.disabled = pendingCardTableEdits.has(card.id);
  select.addEventListener('change', () => void saveCardTableField(card, select, field));
  return select;
}

async function saveCardTableField(card, select, field) {
  if (!canEditCardTableField(card, field) || pendingCardTableEdits.has(card.id)) return;
  const value = select.value;
  const notice = $('#card-table-edit-error');
  notice.hidden = true;
  const restoreFocus = document.activeElement === select;
  const row = select.closest('.card-list-item');
  pendingCardTableEdits.add(card.id);
  for (const control of row.querySelectorAll('select')) control.disabled = true;
  let saved;
  try {
    if (card.fullArtTerrain) {
      if (!sharedPatronOverrides) throw new Error(t('Shared card storage is unavailable.'));
      const override = await api.savePatronOverride(card.id, { [field]: value || null });
      patronSyncVersion++;
      sharedPatronOverrides.set(override.patron_id, override);
      refreshTerrainSets();
      saved = card;
    } else if (card.patron) {
      saved = await saveSharedPatron(card.id, field === 'rarity' ? { rarity: value || null } : {
        [field]: field === 'card_set' ? value || null : value,
        rules_revision: PATRON_RULES_REVISION,
      });
    } else {
      const save = {
        testing_status: api.saveCardStatus,
        online_status: api.saveCardOnlineStatus,
        rarity: api.saveCardRarity,
        card_set: api.saveCardSet,
      }[field];
      saved = await save(state.user.id, card.id, value);
    }
    publishSavedCard(saved);
    status(t('Card saved.'));
  } catch (cause) {
    const message = cause.message || 'Card could not be saved.';
    const needsSetMigration = field === 'card_set' && value === 'friend-patrons' && /card_set_check/i.test(message);
    notice.textContent = needsSetMigration ? t('Friend Patrons cannot be saved until the database migration is applied.') : saved ? t('The card was saved, but its preview could not be refreshed.') : t('Card could not be saved. Try again.');
    notice.hidden = false;
    status(message, true);
  } finally {
    pendingCardTableEdits.delete(card.id);
    renderCardList();
    if (restoreFocus && document.activeElement === document.body && !$('#cards-view').hidden) {
      const updatedRow = [...$('#card-list').children].find(item => item.dataset.cardId === String(card.id));
      updatedRow?.querySelector(`select[name="${field}"]`)?.focus({ preventScroll: true });
    }
  }
}

const setIconUrls = new Map();

function cardTableSetIcon(set) {
  if (set !== 'core' && set !== 'deckbuilding-box' && set !== 'friend-patrons') return null;
  if (!setIconUrls.has(set)) {
    const canvas = document.createElement('canvas');
    canvas.width = 22;
    canvas.height = 22;
    const context = canvas.getContext('2d');
    context.fillStyle = '#141d19';
    context.strokeStyle = context.fillStyle;
    context.lineWidth = 2;
    drawCardSetIcon(context, set, 11, 11);
    setIconUrls.set(set, canvas.toDataURL());
  }
  const icon = document.createElement('img');
  icon.className = 'card-list-set-icon';
  icon.src = setIconUrls.get(set);
  icon.alt = '';
  return icon;
}

function decorateSetSelect(select) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.append(document.createElement('selectedcontent'));
  for (const option of select.options) {
    const icon = cardTableSetIcon(option.value);
    if (icon) option.prepend(icon);
  }
  select.prepend(trigger);
}

function cardTableSetCell(card, setLabels, editable) {
  const set = card.card_set ?? '';
  const field = cardTableField(card, 'card_set', 'Set', set, setLabels, 'card-list-set', editable);
  if (field.tagName === 'SELECT') {
    decorateSetSelect(field);
  } else {
    const icon = cardTableSetIcon(set);
    if (icon) field.prepend(icon);
  }
  return field;
}

decorateSetSelect($('#card-form').elements.card_set);

const deckFilterContents = new Map();

function invalidateDeckFilterContents(deckId) {
  if (deckId) deckFilterContents.delete(deckId);
  else deckFilterContents.clear();
  if (!$('#cards-view').hidden && cardFilterStates('card-filter-deck').size) renderCardList();
}

function loadDeckFilterContents(deckId) {
  const entry = {};
  deckFilterContents.set(deckId, entry);
  void api.listDeckCards(deckId).then(cards => {
    entry.cardIds = new Set(cards.filter(card => card.copies > 0).map(card => card.card_id));
  }).catch(() => {
    entry.failed = true;
  }).finally(() => {
    if (deckFilterContents.get(deckId) !== entry) return;
    if (cardFilterStates('card-filter-deck').has(deckId)) renderCardList();
    if (cardFilterStates('deck-card-filter-deck').has(deckId)) renderDeckCards();
  });
}

function cardTableLabels() {
  const setLabels = new Map([...$('#card-form').elements.card_set.options].map(option => [option.value, option.textContent]));
  const onlineStatusLabels = new Map([...$('#card-form').elements.online_status.options].map(option => [option.value, option.textContent]));
  const statusLabels = new Map(['draft', 'ready'].map(status => [status, cardTestingStatusLabel(status)]));
  return { setLabels, onlineStatusLabels, statusLabels };
}

const rarityLabels = new Map([['', '—'], ['common', 'Common'], ['rare', 'Rare'], ['legendary', 'Legendary']]);
const rarityOrder = [...rarityLabels.keys()];

function appendCardColumns(row, card, { setLabels, onlineStatusLabels, statusLabels }, editable = true) {
  const onlineStatusValue = card.fullArtTerrain ? '—' : card.online_status || 'todo';
  const testingStatus = card.testing_status === 'ready' ? 'ready' : 'draft';
  const statusCell = cardTableField(card, 'testing_status', 'Status', testingStatus, statusLabels,
    `card-testing-status${testingStatus === 'ready' ? ' ready' : ''}`, editable);
  statusCell.hidden = Boolean(card.fullArtTerrain);
  row.append(statusCell);
  const onlineStatusStyle = card.fullArtTerrain ? '' : ` card-testing-status${onlineStatusValue === 'done' ? ' ready' : ''}`;
  row.append(cardTableField(card, 'online_status', 'Online', onlineStatusValue, onlineStatusLabels,
    `card-list-online-status${onlineStatusStyle}`, editable));
  row.append(cardTableField(card, 'rarity', 'Rarity', card.rarity || '', rarityLabels, 'card-list-rarity', editable));
  row.append(cardTableSetCell(card, setLabels, editable));
  const meta = document.createElement('small');
  meta.className = 'card-list-owner';
  const authorIds = initialCardAuthorIds(card);
  const names = authorIds.length ? [] : cardAuthorNames(card);
  if (authorIds.length || names.length > 1) {
    meta.append(authorDisplayElement(authorIds, null, { avatarsOnly: true, names }));
  } else {
    meta.textContent = names.join(', ');
  }
  row.append(meta);
}

function deckColorClass(deck) {
  const patron = patronByName(deck.patron_name || DEFAULT_PATRON_NAME);
  return 'patron-picker-terrain-' + patronPickerTerrain(patron).toLowerCase();
}

function deckMembershipFilter(prefix, list, render, query = '') {
  const decksById = new Map(state.decks.map(deck => [deck.id, deck]));
  const deckOptions = [...decksById.values()].sort((a, b) => a.name.localeCompare(b.name));
  renderFilterOptions(prefix + "-filter-deck", deckOptions.map(deck => [deck.id, deck.name]), render);
  $('#' + prefix + '-filter-deck').parentElement.hidden = !deckOptions.length;
  const deckFilter = cardFilterStates(prefix + "-filter-deck");
  renderActiveCardFilters(prefix, render, query);
  const group = prefix + '-filter-deck';
  for (const element of document.querySelectorAll(`#${group} .filter-option, #${prefix}-active-filters [data-group="${group}"]`)) {
    const deck = decksById.get(element.dataset.value);
    if (!deck) continue;
    if (element.dataset.colorClass) element.classList.remove(element.dataset.colorClass);
    element.dataset.colorClass = deckColorClass(deck);
    element.classList.add('deck-choice', element.dataset.colorClass);
  }
  for (const id of deckFilter.keys()) {
    if (!deckFilterContents.has(id)) loadDeckFilterContents(id);
  }
  const activeDecks = [...deckFilter.keys()].map(id => ({
    id,
    ...deckFilterContents.get(id),
    patronId: patronCardByName(patronByName(decksById.get(id)?.patron_name)?.name)?.id,
  }));
  const failed = activeDecks.filter(deck => deck.failed);
  if (failed.length || activeDecks.some(deck => !deck.cardIds)) {
    if (prefix === 'card') $('#cards-summary').replaceChildren();
    if (failed.length) {
      list.append(button(t('Could not load decks. Retry'), () => {
        for (const deck of failed) deckFilterContents.delete(deck.id);
        render();
      }));
    } else list.textContent = t('Loading decks…');
    return null;
  }
  return card => {
    const memberships = activeDecks.filter(deck => deck.cardIds.has(card.id) || deck.patronId === card.id).map(deck => deck.id);
    return matchesFilter(deckFilter, memberships);
  };
}

function renderCardList() {
  const query = $('#card-search').value.trim().toLocaleLowerCase();
  const list = $('#card-list');
  list.replaceChildren();
  const allCards = [...state.cards, ...patronCards, ...terrainCards];
  renderTagFilters('card-filter-tags', allCards, renderCardList);
  const matchesDeck = deckMembershipFilter('card', list, renderCardList, $('#card-search').value.trim());
  if (!matchesDeck) return;
  const filters = readCardFilters('card');
  const labels = cardTableLabels();
  const { setLabels, onlineStatusLabels, statusLabels } = labels;
  const filteredCards = allCards.filter(card => {
    if (!matchesCardTitle(card, query) || !matchesCardFilters(card, filters)) return false;
    return matchesDeck(card);
  });
  renderCollectionSummary(filteredCards);
  const ordered = sortedCards(filteredCards, 'card', labels);
  function selectRange(card, checked) {
    const start = ordered.findIndex(item => item.id === (selectionAnchor ?? state.card?.id));
    const end = ordered.indexOf(card);
    changeSelection(start < 0 ? [card] : ordered.slice(Math.min(start, end), Math.max(start, end) + 1), checked);
  }
  for (const card of ordered) {
    const row = document.createElement('div');
    row.className = `card-list-item${state.card?.id === card.id ? ' selected' : ''}`;
    row.tabIndex = 0;
    row.setAttribute('role', 'listitem');
    row.addEventListener('click', event => {
      if (event.target.closest('select, input, button, label')) return;
      if (event.shiftKey) {
        selectRange(card, true);
      } else if (event.ctrlKey || event.metaKey) {
        if (!checkedCards.size && state.card && state.card.id !== card.id && [...list.children].some(item => item.dataset.cardId === String(state.card.id))) {
          checkedCards.set(String(state.card.id), state.card);
        }
        changeSelection([card], !checkedCards.has(String(card.id)));
      } else selectCardFromList(card);
    });
    row.addEventListener('keydown', event => {
      if (event.target !== row || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      selectCardFromList(card);
    });
    row.dataset.cardId = card.id;
    const setLabel = setLabels.get(card.card_set ?? '') || card.card_set || '';
    const cardLabel = card.fullArtTerrain ? `${localizedCardTitle(card)} Terrain full art` : `${terrainLabel(card.terrain) || t('Neutral')} ${t(card.card_type)}: ${localizedCardTitle(card)}, ${cardTestingStatusLabel(card.testing_status)}`;
    const onlineStatusValue = card.fullArtTerrain ? '—' : card.online_status || 'todo';
    const onlineStatusLabel = onlineStatusLabels.get(onlineStatusValue) ?? onlineStatusValue;
    row.setAttribute('aria-label', t`${cardLabel}, Set: ${setLabel}, Online: ${onlineStatusLabel}`);
    if (card.artwork_id) {
      const preloadArtwork = () => { void getArtworkUrl(card.artwork_id).catch(() => {}); };
      row.addEventListener('pointerenter', preloadArtwork, { once: true });
      row.addEventListener('focus', preloadArtwork, { once: true });
    }
    const title = document.createElement('span');
    title.className = `card-list-title ${terrainClass(card.terrain)}`;
    title.textContent = localizedCardTitle(card);
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'card-check';
    check.setAttribute('aria-label', t`Select card ${localizedCardTitle(card)}`);
    check.addEventListener('click', event => {
      if (event.shiftKey) selectRange(card, check.checked);
      else changeSelection([card], check.checked);
    });
    const icons = cardListIcons(card);
    icons.prepend(check);
    row.append(icons, title);
    appendCardColumns(row, card, labels);
    list.append(row);
  }
  if (!list.childElementCount) list.textContent = t('No cards found.');
  const current = new Map(allCards.map(card => [String(card.id), card]));
  for (const id of checkedCards.keys()) {
    if (current.has(id)) checkedCards.set(id, current.get(id));
    else checkedCards.delete(id);
  }
  syncCardSelection();
  sizeCardColumns();
}

function scrollToCardRow(cardId) {
  requestAnimationFrame(() => {
    const list = $('#card-list');
    const row = [...list.children].find(item => item.dataset.cardId === String(cardId));
    if (!row) return;
    const distance = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    list.scrollTo({ top: list.scrollTop + distance - (list.clientHeight - row.clientHeight) / 2, behavior: 'smooth' });
  });
}

function navigateCardList(direction) {
  const list = $('#card-list');
  const rows = [...list.children].filter(row => row.dataset.cardId);
  if (!rows.length) return;
  const currentIndex = rows.findIndex(row => row.dataset.cardId === String(state.card?.id));
  const nextIndex = currentIndex < 0 ? (direction > 0 ? 0 : rows.length - 1) : currentIndex + direction;
  const nextRow = rows[nextIndex];
  if (!nextRow) return;
  const card = [...state.cards, ...patronCards, ...terrainCards].find(item => String(item.id) === nextRow.dataset.cardId);
  if (!card) return;
  const focusList = list.contains(document.activeElement);
  selectCardFromList(card);
  if (focusList) [...list.children].find(row => row.dataset.cardId === String(card.id))?.focus();
  scrollToCardRow(card.id);
}

function canEditCard(card) {
  if (card?.fullArtTerrain) return false;
  if (!state.user) return false;
  if (!card) return true;
  return state.isAdmin || card.author_ids?.includes(state.user.id);
}

function canDeleteCard(card) {
  if (!card || card.fullArtTerrain || !state.user) return false;
  if (!card.patron && card.source_path) return false;
  if (state.isAdmin) return true;
  if (card.patron || card.owner_id !== state.user.id) return false;
  const authorIds = card.author_ids?.length ? card.author_ids : initialCardAuthorIds(card);
  return authorIds.includes(state.user.id);
}

function closeCardEditDenied() {
  $('#card-edit-denied-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
}

function requireCardEdit(card) {
  if (!card) return false;
  if (!state.user) return requireAccount();
  if (canEditCard(card)) return true;
  $('#card-edit-denied-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  $('#confirm-card-edit-denied').focus();
  return false;
}

function canEditDeck(deck) {
  return Boolean(state.user && deck && (deck.owner_id === state.user.id || state.isAdmin));
}

function ownsDeck(deck) {
  return Boolean(state.user?.id && deck.owner_id === state.user.id);
}

function updateAddToDeckButtons(card) {
  const isNonDeckCard = Boolean(card?.patron || card?.fullArtTerrain);
  const disabled = !card || isNonDeckCard || !state.decks.some(ownsDeck);
  for (const id of ['add-to-deck', 'deck-add-to-deck', 'patron-add-to-deck']) {
    $(`#${id}`).hidden = id !== 'add-to-deck' || isNonDeckCard;
    $(`#${id}`).disabled = disabled;
  }
}

function openAddToDeckModal(card) {
  if (!card || card.patron || card.fullArtTerrain || !requireAccount()) return;
  const decks = state.decks.filter(ownsDeck);
  if (!decks.length) {
    if (Array.isArray(card)) {
      $('#selection-status').hidden = false;
      $('#selection-status').textContent = t('Create a deck before adding cards.');
    }
    return status(t('Create a deck before adding cards.'), true);
  }
  addToDeckCard = card;
  $('#add-to-deck-title').textContent = Array.isArray(card) ? t`Add selected cards to Deck (${card.length})` : t`Add ${localizedCardTitle(card)} to Deck`;
  const select = $('#add-to-deck-select');
  select.replaceChildren(...decks.map(deck => {
    const option = new Option(deck.name, deck.id);
    option.className = 'deck-choice ' + deckColorClass(deck);
    return option;
  }));
  select.onchange = () => { select.className = select.selectedOptions[0]?.className || ''; };
  select.onchange();
  $('#add-to-deck-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  select.focus();
}

function closeAddToDeckModal() {
  addToDeckCard = null;
  $('#add-to-deck-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
}

function showSignIn() {
  state.user = null;
  state.isAdmin = false;
  stopRealtimeSync();
  $('#sign-in').hidden = false;
  $('#sign-out').hidden = true;
  $('#account-name').hidden = true;
  $('#auth-modal').hidden = false;
  setAuthMode('sign-in');
  document.body.classList.add('auth-modal-open');
  $('#auth-modal-form').elements.email.focus();
  status(t('Sign in or create an account to contribute.'));
}

function showAuthMessage(message, error = false) {
  const element = $('#auth-error-message');
  element.textContent = t(message);
  element.classList.toggle('success', !error);
  element.hidden = !message;
}

function validateSignUpForm(form) {
  const fields = [form.elements.email, form.elements.password, form.elements.display_name, form.elements.favorite_card_id];
  const issues = [];
  const markInvalid = (field, message) => { field.setAttribute('aria-invalid', 'true'); issues.push([field, t(message)]); };
  for (const field of fields) field.removeAttribute('aria-invalid');

  const email = form.elements.email.value.trim();
  if (!email) markInvalid(form.elements.email, 'Email is required.');
  else if (!form.elements.email.checkValidity()) markInvalid(form.elements.email, 'Email must be a valid email address.');

  const password = form.elements.password.value;
  if (!password) markInvalid(form.elements.password, 'Password is required.');
  else if (password.length < form.elements.password.minLength) markInvalid(form.elements.password, t`Password must contain at least ${form.elements.password.minLength} characters.`);

  const displayName = form.elements.display_name.value.trim();
  if (!displayName) markInvalid(form.elements.display_name, 'Display Name is required.');
  else if (displayName.length < form.elements.display_name.minLength) markInvalid(form.elements.display_name, t`Display Name must contain at least ${form.elements.display_name.minLength} characters.`);

  if (!issues.length) return true;
  showAuthMessage(t`Please correct the highlighted fields: ${issues.map(([, message]) => message).join(' ')}`, true);
  issues[0][0].focus();
  return false;
}

function signUpErrorMessage(error) {
  const message = String(error?.message || 'The request failed.');
  if (/already registered|already exists/i.test(message)) return 'An account already exists for this email address. Sign in instead.';
  if (/rate limit/i.test(message)) return 'Too many registration attempts were made. Wait a few minutes and try again.';
  if (/email/i.test(message)) return `Email could not be accepted: ${message}`;
  if (/password/i.test(message)) return `Password could not be accepted: ${message}`;
  return `Could not create the account: ${message}`;
}

function setAuthMode(mode) {
  authMode = mode;
  const signingUp = mode === 'sign-up';
  const requestingReset = mode === 'reset-request';
  const settingPassword = mode === 'new-password';
  const form = $('#auth-modal-form');
  $('#auth-modal-title').textContent = signingUp ? t('Create your Sunrivals account') : requestingReset ? t('Reset your password') : settingPassword ? t('Choose a new password') : t('Sign in to Sunrivals');
  $('#auth-modal-description').textContent = signingUp ? t('Create your profile and choose the card that represents you best.')
    : requestingReset ? t('Enter your email address and we will send you a recovery link.')
    : settingPassword ? t('Enter and confirm your new password.') : t('Sign in to create cards and build your own decks.');
  $('#sign-up-fields').hidden = !signingUp;
  form.elements.email.closest('label').hidden = settingPassword;
  form.elements.password.closest('label').hidden = requestingReset;
  form.elements.email.required = !settingPassword;
  form.elements.password.required = !requestingReset;
  $('#auth-confirm-password-field').hidden = !settingPassword;
  form.elements.confirm_password.required = settingPassword;
  form.elements.display_name.required = signingUp;
  form.elements.password.autocomplete = signingUp || settingPassword ? 'new-password' : 'current-password';
  $('#auth-submit').textContent = signingUp ? t('Create account') : requestingReset ? t('Send recovery link') : settingPassword ? t('Save new password') : t('Sign in');
  $('#auth-mode-toggle').textContent = signingUp || requestingReset ? t('Back to sign in') : t('Create account');
  $('#auth-mode-toggle').classList.toggle('action-add-save', signingUp || requestingReset);
  $('#auth-mode-toggle').hidden = settingPassword;
  $('#auth-forgot').hidden = mode !== 'sign-in';
  if (signingUp) populateFavoriteCards(form.elements.favorite_card_id, form.elements.favorite_card_id.value);
  showAuthMessage('');
}

function showSignUp() {
  if ($('#auth-modal').hidden) showSignIn();
  setAuthMode('sign-up');
  $('#auth-modal-form').elements.email.focus();
}

function showResetRequest() {
  if ($('#auth-modal').hidden) showSignIn();
  setAuthMode('reset-request');
  $('#auth-modal-form').elements.email.focus();
}

function showNewPassword() {
  $('#auth-modal').hidden = false;
  setAuthMode('new-password');
  document.body.classList.add('auth-modal-open');
  $('#auth-modal-form').elements.password.value = '';
  $('#auth-modal-form').elements.confirm_password.value = '';
  $('#auth-modal-form').elements.password.focus();
}

function hideSignIn() {
  $('#auth-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
}

function requireAccount() {
  if (state.user) return true;
  showSignIn();
  return false;
}

function syncTerrain() {
  const form = $('#card-form');
  const required = ['Entity', 'Patron'].includes(form.elements.card_type.value);
  form.elements.terrain.required = required;
  if (required && !form.elements.terrain.value) form.elements.terrain.value = 'Symbiosis';
  syncCardTypeIcons();
}

function syncCardTypeIcons() {
  const { card_type: type, terrain } = $('#card-form').elements;
  const colorClass = terrainClass(terrain.value);
  for (const icon of type.querySelectorAll('[data-kind]')) {
    icon.className = `card-kind-icon kind-${icon.dataset.kind} ${colorClass}`;
  }
}

function releaseArtwork() {
  state.artworkUrl = null;
}

const artworkUrlCache = new Map();
const artworkRequests = new Map();
function getArtworkUrl(artworkId) {
  if (artworkUrlCache.has(artworkId)) return Promise.resolve(artworkUrlCache.get(artworkId));
  if (!artworkRequests.has(artworkId)) {
    const request = api.fetchArtwork(artworkId).then(blob => {
      if (artworkUrlCache.has(artworkId)) return artworkUrlCache.get(artworkId);
      const url = URL.createObjectURL(blob);
      artworkUrlCache.set(artworkId, url);
      return url;
    }).finally(() => artworkRequests.delete(artworkId));
    artworkRequests.set(artworkId, request);
  }
  return artworkRequests.get(artworkId);
}

async function showArtwork(card) {
  const serial = ++state.artworkSerial;
  releaseArtwork();
  state.artworkError = '';
  state.artworkLoading = Boolean(card?.artwork_id);
  if (!card?.artwork_id) {
    renderPreview();
    return;
  }
  const cachedUrl = artworkUrlCache.get(card.artwork_id);
  if (cachedUrl) {
    state.artworkUrl = cachedUrl;
    state.artworkLoading = false;
    renderPreview();
    return;
  }
  renderPreview();
  try {
    const artworkUrl = await getArtworkUrl(card.artwork_id);
    if (serial !== state.artworkSerial) return;
    state.artworkUrl = artworkUrl;
  } catch {
    if (serial !== state.artworkSerial) return;
    state.artworkError = 'Artwork could not be loaded. The image storage may be temporarily unavailable.';
  }
  if (serial !== state.artworkSerial) return;
  state.artworkLoading = false;
  renderPreview();
}

function renderPreview() {
  if ($('#card-field-modal').open) renderEditCardPreview();
  const serial = ++state.renderSerial;
  const canvas = $('#card-canvas');
  const downloadButton = $('#download-png');
  const note = $('#preview-note');
  canvas.style.visibility = 'hidden';
  downloadButton.disabled = true;
  if (state.artworkError) note.textContent = state.artworkError;
  else showArtworkSpinner(note);
  if (state.artworkLoading || state.artworkError) return;
  if (state.card?.fullArtTerrain) {
    const image = new Image();
    image.onload = () => {
      if (serial !== state.renderSerial) return;
      drawFullArtCard(canvas, image, state.card.artFilter);
      canvas.style.visibility = '';
      note.textContent = '';
      downloadButton.disabled = false;
    };
    image.onerror = () => {
      if (serial !== state.renderSerial) return;
      $('#preview-note').textContent = t('Terrain artwork could not be loaded.');
    };
    image.src = state.card.fullArtUrl;
    return;
  }
  const card = { ...state.card, author: state.card ? cardAuthorText(state.card) : '' };
  void renderCard(canvas, card, state.artworkUrl || '', () => serial === state.renderSerial)
    .then(result => {
      if (serial !== state.renderSerial || result.cancelled) return;
      canvas.style.visibility = '';
      note.textContent = result.clipped ? t('Text is too long — shorten the effect before exporting.') : '';
      downloadButton.disabled = result.clipped;
      $('#delete-card').disabled = !canDeleteCard(state.card);
    })
    .catch(cause => {
      if (serial !== state.renderSerial) return;
      note.textContent = cause.message;
    });
}

let editCardRenderSerial = 0;
let editCardArtworkUrl = '';

let cardEditorLanguage = language;
const editedPolishFields = new Set();

function showCardEditorLanguage(next) {
  cardEditorLanguage = next;
  for (const field of $('#card-form').querySelectorAll('[data-card-language]')) {
    field.hidden = field.dataset.cardLanguage !== next;
  }
  showCardEditorLanguagePicker(next);
}

const showCardEditorLanguagePicker = createLanguagePicker($('#card-editor-language'), next => {
  if (savingCard || next === cardEditorLanguage) return;
  showCardEditorLanguage(next);
  renderEditCardPreview();
});

function polishTranslationPatch(fields, card) {
  const patch = {};
  if (editedPolishFields.has('polish_name')) patch.polish_name = formatPolishCardTitle(fields.polish_name.value.trim());
  else if (card && !card.polish_name?.trim() && polishCardTitle(card)) {
    // Keep dictionary translations when the English lookup key changes.
    patch.polish_name = polishCardTitle(card);
  }
  if (editedPolishFields.has('polish_effect')) {
    patch.polish_effect = capitalizePolishGameTerms(fields.polish_effect.value.trim());
    patch.polish_effect_source = fields.effect.value.trim();
  } else if (card && card.polish_effect == null && fields.effect.value === cardEffectLabel(card.effect)) {
    const translated = polishCardEffect(card);
    if (translated) {
      patch.polish_effect = polishPlacedTiming(capitalizePolishGameTerms(translated));
      patch.polish_effect_source = fields.effect.value.trim();
    }
  }
  return patch;
}

function renderEditCardPreview() {
  const form = $('#card-form');
  const fields = form.elements;
  const serial = ++editCardRenderSerial;
  const note = $('#card-edit-preview-note');
  const usesSavedArtwork = !editCardArtworkUrl;
  const canvas = $('#card-edit-canvas');
  canvas.style.visibility = 'hidden';
  if (usesSavedArtwork && state.artworkError) note.textContent = state.artworkError;
  else showArtworkSpinner(note);
  if (usesSavedArtwork && (state.artworkLoading || state.artworkError)) return;
  const card = {
    title: fields.title.value,
    card_type: fields.card_type.value,
    terrain: fields.terrain.value,
    card_set: fields.card_set.value,
    collector_number: state.card?.collector_number,
    effect: fields.effect.value,
    polish_name: state.card?.polish_name,
    polish_effect: state.card?.polish_effect,
    polish_effect_source: state.card?.polish_effect_source,
    ...polishTranslationPatch(fields, state.card),
    author: state.cardAuthorEdited
      ? authorNames(selectedAuthorIds($('#card-author-options'))).join(', ')
      : cardAuthorText(state.card),
  };
  const stillCurrent = () => serial === editCardRenderSerial && $('#card-field-modal').open;
  void renderCard(canvas, card, editCardArtworkUrl || state.artworkUrl || '', stillCurrent, {
    title: cardEditorLanguage === 'pl' ? polishCardTitle(card) || card.title : card.title,
    effect: localizedCardEffect(card, cardEditorLanguage),
  })
    .then(result => {
      if (!stillCurrent() || result.cancelled) return;
      canvas.style.visibility = '';
      note.textContent = result.clipped ? t('Text is too long to fit on the card.') : '';
    })
    .catch(cause => {
      if (stillCurrent()) note.textContent = cause.message;
    });
}

function setEditCardArtwork(file) {
  if (editCardArtworkUrl) URL.revokeObjectURL(editCardArtworkUrl);
  editCardArtworkUrl = file ? URL.createObjectURL(file) : '';
}

function closeCardField() {
  const dialog = $('#card-field-modal');
  dialog.querySelector(':popover-open')?.hidePopover();
  dialog.close();
  ++editCardRenderSerial;
  setEditCardArtwork(null);
}

function updateEditCardButton(selector, card) {
  const control = $(selector);
  control.hidden = !canEditCard(card) || !card;
  control.disabled = control.hidden;
}

function renderCardPickerSelection(source, summary, trigger, kind) {
  const inputs = [...source.querySelectorAll('input:checked')];
  summary.hidden = !inputs.length;
  summary.replaceChildren(...inputs.map((input, index) => {
    const label = input.parentElement.lastChild.textContent.trim();
    const removeLabel = kind === 'tag' ? t`Remove tag: ${label}` : t`Remove author: ${label}`;
    const chip = removableChip(label, removeLabel, () => {
      input.checked = false;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const next = summary.children[index] || summary.lastElementChild || trigger;
      next.focus();
    });
    if (kind === 'author') {
      const avatar = avatarElement(profileById(input.value), 'small');
      avatar.setAttribute('aria-hidden', 'true');
      chip.prepend(avatar);
    }
    chip.disabled = input.disabled;
    return chip;
  }));
}

function renderSelectedCardTags() {
  renderCardPickerSelection($('#card-tag-options'), $('#card-selected-tags'), $('#card-tag-picker-trigger'), 'tag');
}

function renderSelectedCardAuthors() {
  renderCardPickerSelection($('#card-author-options'), $('#card-selected-authors'), $('#card-author-picker-trigger'), 'author');
}

function openCardEditor(card = state.card) {
  const dialog = $('#card-field-modal');
  if (dialog.open || card?.fullArtTerrain || !requireCardEdit(card)) return;
  if (card !== state.card) selectCard(card);
  state.cardAuthorEdited = false;
  const form = $('#card-form');
  form.reset();
  showCardEditorLanguage(language);
  form.elements.title.value = card.title;
  editedPolishFields.clear();
  form.elements.polish_name.value = polishCardTitle(card);
  form.elements.polish_effect.value = polishPlacedTiming(capitalizePolishGameTerms(polishRouteEffect(card.polish_effect, card.effect) || polishCardEffect(card)));
  form.elements.card_type.value = card.card_type;
  form.elements.card_type.disabled = Boolean(card.patron);
  form.elements.terrain.value = card.terrain || '';
  form.elements.testing_status.value = card.testing_status === 'ready' ? 'ready' : 'draft';
  const onlineStatusAvailable = Object.hasOwn(card, 'online_status') || [...(sharedPatronOverrides?.values() ?? [])].some(row => Object.hasOwn(row, 'online_status')) || state.cards.some(item => Object.hasOwn(item, 'online_status'));
  form.elements.online_status.value = card.online_status === 'done' ? 'done' : 'todo';
  form.elements.online_status.disabled = !onlineStatusAvailable;
  $('#card-online-status-note').hidden = onlineStatusAvailable;
  form.elements.effect.value = cardEffectLabel(card.effect);
  form.elements.card_set.value = card.card_set || '';
  syncTerrain();
  renderAuthorOptions($('#card-author-options'), initialCardAuthorIds(card), card.author);

  const tags = $('#card-tag-options');
  const selected = new Set(cardTags(card));
  tags.replaceChildren();
  for (const [id, , description] of CARD_TAGS) {
    const option = document.createElement('label');
    option.className = 'tag-picker-option';
    option.title = t(description);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'card-tag';
    input.value = id;
    input.checked = selected.has(id);
    option.append(input, document.createTextNode(tagLabel(id)));
    tags.append(option);
  }
  renderSelectedCardTags();
  renderSelectedCardAuthors();
  $('#card-field-status').hidden = true;
  $('#card-edit-preview-note').textContent = '';
  const canvas = $('#card-edit-canvas');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  dialog.showModal();
  const visibleTitle = language === 'pl' ? form.elements.polish_name : form.elements.title;
  visibleTitle.focus({ preventScroll: true });
  renderEditCardPreview();
}

function selectCard(card, { openMobile = false } = {}) {
  if ($('#card-field-modal').open) closeCardField();
  ++state.artworkSerial;
  ++state.renderSerial;
  releaseArtwork();
  $('#download-png').disabled = true;
  state.card = card;
  const terrainPreview = Boolean(card?.fullArtTerrain);
  $('#cards-view').classList.toggle('is-terrain-preview', terrainPreview);
  $('#card-canvas').tabIndex = terrainPreview ? -1 : 0;
  $('#card-canvas').setAttribute('aria-label', terrainPreview ? `${localizedCardTitle(card)} Terrain full art` : 'Card preview');
  updateEditCardButton('#edit-card', card);
  const deleteButton = $('#delete-card');
  deleteButton.hidden = !canDeleteCard(card);
  deleteButton.disabled = deleteButton.hidden;
  updateAddToDeckButtons(card);
  $('#card-heading').textContent = localizedCardTitle(card) || t('New card');
  void showArtwork(card);
  syncSelectedCardRow(card?.id);
  if (openMobile) {
    $('#cards-view').classList.add('mobile-editor-open');
    document.body.classList.add('mobile-editor-visible');
  }
}

function closeMobileEditor() {
  $('#card-heading').textContent = localizedCardTitle(state.card) || t('New card');
  $('#cards-view').classList.remove('mobile-editor-open');
  document.body.classList.remove('mobile-editor-visible');
}

function openDeckCardPreview() {
  if (!window.matchMedia('(max-width: 850px)').matches) return;
  $('#decks-view').classList.add('mobile-card-preview-open');
  document.body.classList.add('mobile-card-preview-visible');
}

function closeDeckCardPreview() {
  $('#decks-view')?.classList.remove('mobile-card-preview-open');
  document.body.classList.remove('mobile-card-preview-visible');
}

function renderDeckList() {
  const list = $('#deck-list');
  list.replaceChildren();
  const userId = state.user?.id;
  const authoredByCurrentUser = deck => (deck.author_ids?.length ? deck.author_ids : [deck.owner_id]).includes(userId);
  const sections = userId
    ? [
        ['My Decks', state.decks.filter(authoredByCurrentUser)],
        ['Other Decks', state.decks.filter(deck => !authoredByCurrentUser(deck))],
      ]
    : [['All Decks', state.decks]];
  for (const [heading, decks] of sections) {
    const section = document.createElement('section');
    section.className = 'deck-gallery-section';
    section.setAttribute('aria-label', t(heading));
    const title = document.createElement('h2');
    title.textContent = t(heading);
    const tiles = document.createElement('div');
    tiles.className = 'deck-gallery-tiles';
    section.append(title, tiles);
    list.append(section);
    if (!decks.length) {
      const empty = document.createElement('p');
      empty.className = 'deck-gallery-empty';
      empty.textContent = heading === 'My Decks' ? t('You have no decks yet.') : heading === 'Other Decks' ? t('No other decks yet.') : t('No decks yet.');
      tiles.append(empty);
    }
    for (const deck of decks) {
    const row = button('', () => void selectDeck(deck), `deck-list-item${state.deck?.id === deck.id ? ' selected' : ''}`);
    const cover = document.createElement('span');
    cover.className = 'deck-tile-cover';
    cover.setAttribute('aria-hidden', 'true');
    const image = document.createElement('img');
    image.alt = '';
    image.src = deckCoverArtworkUrls.get(deck.cover_artwork_id) || './assets/site-background.jpg';
    cover.append(image);
    const title = document.createElement('span');
    title.className = 'deck-list-title-wrap';
    const name = document.createElement('strong');
    name.className = 'deck-list-title ' + deckColorClass(deck);
    name.textContent = deck.name;
    title.append(name);
    const meta = document.createElement('small');
    meta.className = 'deck-list-owner';
    meta.append(authorDisplayElement(deck.author_ids, deck.owner_id));
    row.append(cover, title, meta);
    tiles.append(row);
    if (deck.cover_artwork_id && !deckCoverArtworkUrls.has(deck.cover_artwork_id)) {
      void getArtworkUrl(deck.cover_artwork_id).then(url => {
        deckCoverArtworkUrls.set(deck.cover_artwork_id, url);
        if (image.isConnected) image.src = url;
      }).catch(() => {});
    }
  }
  }
}

const deckTitleMeasure = document.createElement('canvas').getContext('2d');

function fitDeckTitle() {
  const title = $('#deck-detail-name');
  const row = title.parentElement;
  if (!row.clientWidth || !title.textContent || !deckTitleMeasure) return;
  const renameWidth = $('#edit-deck').offsetWidth;
  const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
  const available = row.clientWidth - (renameWidth ? renameWidth + gap : 0);
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const maxSize = 1.45 * rem;
  const { fontStyle, fontWeight, fontFamily } = getComputedStyle(title);
  deckTitleMeasure.font = `${fontStyle} ${fontWeight} ${maxSize}px ${fontFamily}`;
  const width = deckTitleMeasure.measureText(title.textContent).width;
  if (!width) return;
  const fitted = Math.min(maxSize, maxSize * (available - 1) / width);
  title.style.fontSize = Math.max(.75 * rem, Math.floor(fitted * 10) / 10) + 'px';
}

function renderDeckHeader() {
  const deck = state.deck;
  const editable = canEditDeck(deck);
  const controlsDisabled = !editable || savingDeckEdit;
  const rename = $('#edit-deck');
  rename.hidden = !editable;
  rename.disabled = controlsDisabled;
  $('#deck-cover-button').disabled = controlsDisabled;
  $('#deck-cover').disabled = controlsDisabled;
  $('#download-all-cards').classList.toggle('is-compact', !editable);
  $('#deck-detail-name').textContent = deck?.name || '';
  fitDeckTitle();
  const patron = deck && patronByName(deck.patron_name || DEFAULT_PATRON_NAME);
  $('#deck-detail-name').className = 'patron-picker-terrain-' + patronPickerTerrain(patron).toLowerCase();
  const patronDetail = $('#deck-detail-patron');
  patronDetail.hidden = editable || !patron;
  const patronSelect = $('#deck-patron-select');
  patronSelect.closest('.deck-patron-field').hidden = !editable;
  patronSelect.disabled = controlsDisabled;
  patronSelect.value = patron?.name || DEFAULT_PATRON_NAME;
  syncPatronPicker(patronSelect);
  patronDetail.className = patron
    ? 'deck-detail-patron patron-picker-terrain-' + patronPickerTerrain(patron).toLowerCase()
    : 'deck-detail-patron';
  $('#deck-detail-patron-name').textContent = deckPatronDisplayName(patron);
  const author = $('#deck-detail-author');
  author.replaceChildren();
  if (deck) author.append(authorDisplayElement(deck.author_ids, deck.owner_id));
  author.hidden = editable;
  const authorTrigger = $('#deck-author-trigger');
  authorTrigger.closest('.deck-author-picker').hidden = !editable;
  authorTrigger.disabled = controlsDisabled;
  if (editable) renderDeckAuthorPicker(deck.author_ids?.[0] || deck.owner_id);
  const image = $('#deck-detail-cover-image');
  image.src = deckCoverArtworkUrls.get(deck?.cover_artwork_id) || './assets/site-background.jpg';
  if (deck?.cover_artwork_id && !deckCoverArtworkUrls.has(deck.cover_artwork_id)) {
    const artworkId = deck.cover_artwork_id;
    void getArtworkUrl(artworkId).then(url => {
      deckCoverArtworkUrls.set(artworkId, url);
      if (state.deck?.cover_artwork_id === artworkId) image.src = url;
    }).catch(() => {});
  }
}

const deckCopyUpdates = new Map();
function hasPendingDeckCopyChanges(deckId) {
  return [...deckCopyUpdates.keys()].some(key => key.startsWith(`${deckId}:`));
}

function selectDeckCardFromList(card) {
  if (state.deckPreviewCard === card) {
    openDeckCardPreview();
    return;
  }
  void showDeckCardPreview(card);
}

function renderDeckCards() {
  const list = $('#deck-cards');
  list.replaceChildren();
  if (!state.deck) { renderDeckSummary(); return; }
  const copiesById = new Map(state.deckCards.map(item => [item.card_id, item.copies]));
  const deckCards = state.cards.filter(card => copiesById.get(card.id) > 0);
  renderTagFilters('deck-card-filter-tags', deckCards, renderDeckCards);
  const filters = readCardFilters('deck-card');
  const matchesDeck = deckMembershipFilter('deck-card', list, renderDeckCards);
  if (!matchesDeck) { renderDeckSummary(); return; }
  const labels = cardTableLabels();
  const mine = Boolean(state.user && (state.deck.owner_id === state.user.id || state.isAdmin));
  const visible = deckCards.filter(card => matchesCardFilters(card, filters) && matchesDeck(card));
  for (const card of sortedCards(visible, 'deck-card', labels, copiesById)) {
    const copies = copiesById.get(card.id);
    const row = document.createElement('div'); row.className = `card-list-item deck-card-row${state.deckPreviewCard?.id === card.id ? ' selected' : ''}`;
    row.dataset.cardId = card.id;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `${terrainLabel(card.terrain) || t('Neutral')} ${t(card.card_type)}: ${localizedCardTitle(card)}`);
    row.tabIndex = 0;
    row.addEventListener('click', () => selectDeckCardFromList(card));
    row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectDeckCardFromList(card); } });
    row.append(cardListIcons(card));
    const label = document.createElement('span'); label.className = `card-list-title ${terrainClass(card.terrain)}`; label.textContent = localizedCardTitle(card);
    row.append(label);
    if (mine) {
      const controls = document.createElement('span');
      controls.className = 'deck-copy-controls';
      const decrement = document.createElement('button');
      decrement.type = 'button';
      decrement.className = 'deck-copy-button action-delete';
      decrement.textContent = '−';
      decrement.setAttribute('aria-label', t`Remove one copy of ${localizedCardTitle(card)}`);
      const count = document.createElement('strong');
      count.className = 'deck-copy-count';
      count.textContent = String(copies);
      count.setAttribute('aria-label', t`${copies} copies of ${localizedCardTitle(card)}`);
      const increment = document.createElement('button');
      increment.type = 'button';
      increment.className = 'deck-copy-button action-add-save';
      increment.textContent = '+';
      increment.setAttribute('aria-label', t`Add one copy of ${localizedCardTitle(card)}`);
      increment.disabled = copies >= 2;
      const changeCopies = nextCopies => {
        const deck = state.deck;
        if (!deck || nextCopies < 0 || nextCopies > 2) return;
        const wasPreviewing = state.deckPreviewCard?.id === card.id;
        state.deckCards = state.deckCards.filter(item => item.card_id !== card.id);
        if (nextCopies) state.deckCards.push({ card_id: card.id, copies: nextCopies });
        if (nextCopies === 0 && wasPreviewing) void showDeckCardPreview(null);
        else renderDeckCards();

        const key = `${deck.id}:${card.id}`;
        const previous = deckCopyUpdates.get(key)?.promise || Promise.resolve();
        const token = Symbol();
        const promise = previous.catch(() => {}).then(() => api.setDeckCard(state.user.id, deck, card.id, nextCopies, state.isAdmin));
        deckCopyUpdates.set(key, { promise, token });
        void promise.then(() => {
          if (deckCopyUpdates.get(key)?.token !== token) return;
          deckCopyUpdates.delete(key);
          invalidateDeckFilterContents(deck.id);
          status(nextCopies === 0 ? t`Removed ${card.title} from ${deck.name}.` : t`Saved ${card.title} in ${deck.name}.`);
        }).catch(async cause => {
          if (deckCopyUpdates.get(key)?.token !== token) return;
          deckCopyUpdates.delete(key);
          if (state.deck?.id === deck.id) {
            state.deckCards = await api.listDeckCards(deck.id).catch(() => state.deckCards);
            renderDeckCards();
            if (wasPreviewing && state.deckCards.some(item => item.card_id === card.id && item.copies > 0)) await showDeckCardPreview(card);
          }
          status(cause.message, true);
        });
      };
      decrement.addEventListener('click', event => { event.stopPropagation(); changeCopies(copies - 1); });
      increment.addEventListener('click', event => { event.stopPropagation(); changeCopies(copies + 1); });
      controls.addEventListener('keydown', event => event.stopPropagation());
      controls.append(decrement, count, increment);
      row.append(controls);
    } else {
      const count = document.createElement('strong'); count.textContent = `×${copies}`; row.append(count);
    }
    appendCardColumns(row, card, labels, false);
    list.append(row);
  }
  sizeCardColumns('deck-card');
  if (!list.childElementCount) list.textContent = state.deckCards.some(item => item.copies > 0) ? t('No cards found.') : t('This deck has no cards.');
  renderDeckSummary();
}

function scrollToDeckCardRow(cardId) {
  requestAnimationFrame(() => {
    const list = $('#deck-cards');
    let row = [...list.children].find(item => item.dataset.cardId === cardId);
    if (!row) {
      clearCardFilters('deck-card');
      renderDeckCards();
      row = [...list.children].find(item => item.dataset.cardId === cardId);
    }
    if (!row) return;
    const distance = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    list.scrollTo({ top: list.scrollTop + distance, behavior: 'smooth' });
  });
}

function navigateDeckCardList(direction) {
  const list = $('#deck-cards');
  const rows = [...list.children].filter(row => row.dataset.cardId);
  if (!rows.length) return;
  const currentIndex = rows.findIndex(row => row.dataset.cardId === String(state.deckPreviewCard?.id));
  const nextIndex = currentIndex < 0 ? (direction > 0 ? 0 : rows.length - 1) : currentIndex + direction;
  const nextRow = rows[nextIndex];
  if (!nextRow) return;
  const card = state.cards.find(item => String(item.id) === nextRow.dataset.cardId);
  if (!card) return;
  const focusList = list.contains(document.activeElement);
  void showDeckCardPreview(card);
  if (focusList) [...list.children].find(row => row.dataset.cardId === String(card.id))?.focus();
  scrollToDeckCardRow(card.id);
}

function closeCardSearchSuggestions(input, suggestions) {
  suggestions.hidden = true;
  input.setAttribute('aria-expanded', 'false');
}

function cardSearchOption(card, onSelect) {
  const option = document.createElement('button');
  option.type = 'button';
  option.className = 'card-search-option card-list-item';
  option.setAttribute('role', 'option');
  option.append(cardTypeIconElement(card));
  const title = document.createElement('span');
  title.className = `card-list-title ${terrainClass(card.terrain)}`;
  title.textContent = localizedCardTitle(card);
  option.append(title);
  option.addEventListener('click', onSelect);
  return option;
}

function renderCardSearchSuggestions() {
  const input = $('#card-search');
  const suggestions = $('#card-search-suggestions');
  const query = input.value.trim().toLocaleLowerCase();
  const cards = [...state.cards, ...patronCards]
    .filter(card => !query || matchesCardTitle(card, query))
    .sort((a, b) => localizedCardTitle(a).localeCompare(localizedCardTitle(b)));
  suggestions.replaceChildren();
  for (const card of cards) suggestions.append(cardSearchOption(card, () => {
    input.value = localizedCardTitle(card);
    closeCardSearchSuggestions(input, suggestions);
    if (state.card === card) renderCardList();
    selectCardFromList(card);
  }));
  suggestions.hidden = !cards.length;
  input.setAttribute('aria-expanded', String(Boolean(cards.length)));
}

function renderDeckCardSuggestions() {
  const input = $('#deck-card-search');
  const suggestions = $('#deck-card-search-suggestions');
  const query = input.value.trim().toLocaleLowerCase();
  const mine = Boolean(state.user && (state.deck?.owner_id === state.user.id || state.isAdmin));
  suggestions.replaceChildren();
  if (!state.deck) { closeCardSearchSuggestions(input, suggestions); return; }
  const cards = state.cards
    .filter(card => !query || matchesCardTitle(card, query))
    .sort((a, b) => localizedCardTitle(a).localeCompare(localizedCardTitle(b)));
  for (const card of cards) {
    suggestions.append(cardSearchOption(card, () => {
      input.value = '';
      closeCardSearchSuggestions(input, suggestions);
      if (!mine) {
        selectDeckCardFromList(card);
        return;
      }
      const deck = state.deck;
      const copies = state.deckCards.find(item => item.card_id === card.id)?.copies || 0;
      if (copies >= 2) { selectDeckCardFromList(card); return; }
      recentDeckCardAddition = { deckId: deck.id, cardId: card.id, expiresAt: performance.now() + 3000 };
      void api.setDeckCard(state.user.id, deck, card.id, copies + 1, state.isAdmin)
        .then(async () => {
          invalidateDeckFilterContents(deck.id);
          const deckCards = await api.listDeckCards(deck.id);
          if (state.deck?.id !== deck.id) return;
          state.deckCards = deckCards;
          await showDeckCardPreview(card);
          scrollToDeckCardRow(card.id);
          status(t`Added ${card.title} to ${deck.name}.`);
        })
        .catch(cause => { recentDeckCardAddition = null; status(cause.message, true); });
    }));
  }
  suggestions.hidden = !cards.length;
  input.setAttribute('aria-expanded', String(Boolean(cards.length)));
}

function summaryGroup(entries, colorized = false) {
  const section = document.createElement('div');
  section.className = `deck-summary-group ${colorized ? 'deck-summary-colors' : 'deck-summary-types'}`;
  for (const [name, count] of Object.entries(entries)) {
    const item = document.createElement('span');
    item.className = `deck-summary-item${colorized ? ` ${terrainClass(name)}` : ''}`;
    const displayName = { Entity: 'Entities', Event: 'Events', Patron: 'Patrons' }[name] || terrainLabel(name);
    item.textContent = `${t(displayName)} ${count}`;
    section.append(item);
  }
  return section;
}

function renderCollectionSummary(cards) {
  const typeCounts = { 'All Cards': cards.length, Entity: 0, Event: 0, Patron: 0, Terrain: 0 };
  const terrainCounts = { Symbiosis: 0, Flow: 0, Verdant: 0, Radiance: 0, Nomads: 0 };
  for (const card of cards) {
    if (Object.hasOwn(typeCounts, card.card_type)) typeCounts[card.card_type]++;
    const terrain = Object.hasOwn(terrainCounts, card.terrain) ? card.terrain : 'Nomads';
    terrainCounts[terrain]++;
  }
  $('#cards-summary').replaceChildren(summaryGroup(typeCounts), summaryGroup(terrainCounts, true));
}

function renderDeckSummary() {
  const summary = $('#deck-summary');
  summary.replaceChildren();
  summary.hidden = !state.deck;
  const download = $('#download-all-cards');
  download.disabled = download.dataset.exporting === 'true' || !state.deck || !(
    state.deckCards.some(entry => entry.copies > 0)
    || patronCardByName(patronByName(state.deck?.patron_name)?.name)
  );
  if (!state.deck) return;

  const typeCounts = { 'All Cards': 0, Entity: 0, Event: 0 };
  const uniqueIds = { Entity: new Set(), Event: new Set() };
  const terrainCounts = { Symbiosis: 0, Flow: 0, Verdant: 0, Radiance: 0, Nomads: 0 };
  for (const entry of state.deckCards) {
    const copies = Number(entry.copies) || 0;
    const card = state.cards.find(item => item.id === entry.card_id);
    if (!card || copies < 1 || !Object.hasOwn(typeCounts, card.card_type)) continue;
    typeCounts['All Cards'] += copies;
    typeCounts[card.card_type] += copies;
    uniqueIds[card.card_type].add(card.id);
    const terrain = Object.hasOwn(terrainCounts, card.terrain) ? card.terrain : 'Nomads';
    terrainCounts[terrain] += copies;
  }

  typeCounts['Unique Entities'] = uniqueIds.Entity.size;
  typeCounts['Unique Events'] = uniqueIds.Event.size;
  summary.append(summaryGroup(typeCounts), summaryGroup(terrainCounts, true));
}

async function renderDeckPreviewArtwork(canvas, card, isCurrent) {
  const artworkUrl = card.artwork_id ? await getArtworkUrl(card.artwork_id) : '';
  if (!isCurrent()) return null;
  return renderCard(canvas, card, artworkUrl, isCurrent);
}

async function renderDeckPatron(patron) {
  const shell = $('.deck-patron-preview-shell');
  const canvas = $('#deck-patron-canvas');
  const downloadButton = $('#patron-download-png');
  const deleteButton = $('#patron-delete-card');
  const note = $('#deck-patron-preview-note');
  const patronCard = patron ? patronCardByName(patron.name) : null;
  updateEditCardButton('#patron-edit-card', patronCard);
  deleteButton.hidden = !canDeleteCard(patronCard);
  updateAddToDeckButtons(null);
  const serial = ++state.deckPatronSerial;
  shell.className = `deck-patron-preview-shell patron-faction-${(patron?.faction || 'none').toLowerCase().replaceAll(/[^a-z]+/g, '-')}${patronCard ? '' : ' is-empty'}`;
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-disabled', 'true');
  canvas.style.pointerEvents = patron ? 'none' : '';
  canvas.style.visibility = patronCard ? 'hidden' : '';
  shell.classList.toggle('is-waiting-for-artwork', Boolean(patronCard));
  if (patronCard) showArtworkSpinner(note);
  else note.textContent = t('Select a Patron to preview it.');
  downloadButton.classList.remove('is-rendering');
  downloadButton.disabled = true;
  deleteButton.classList.remove('is-rendering');
  deleteButton.disabled = true;
  if (!patronCard) return;
  const stagedCanvas = document.createElement('canvas');
  const result = await renderDeckPreviewArtwork(stagedCanvas, patronCard, () => serial === state.deckPatronSerial).catch(() => null);
  if (serial !== state.deckPatronSerial) return;
  if (!result || result.cancelled) {
    note.textContent = t('Artwork could not be loaded.');
    return;
  }
  shell.classList.remove('is-waiting-for-artwork');
  canvas.width = stagedCanvas.width;
  canvas.height = stagedCanvas.height;
  canvas.getContext('2d').drawImage(stagedCanvas, 0, 0);
  canvas.setAttribute('aria-label', stagedCanvas.getAttribute('aria-label'));
  canvas.style.visibility = '';
  canvas.style.pointerEvents = '';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-disabled', 'false');
  downloadButton.disabled = result.clipped;
  deleteButton.disabled = !canDeleteCard(patronCard);
}

async function showDeckCardPreview(card) {
  const serial = ++state.deckPreviewSerial;
  state.deckPreviewCard = card;
  const shell = $('.deck-card-preview-shell');
  const canvas = $('#deck-card-canvas');
  const downloadButton = $('#deck-download-png');
  const deleteButton = $('#deck-delete-card');
  const note = $('#deck-card-preview-note');
  updateEditCardButton('#deck-edit-card', card);
  deleteButton.hidden = !canDeleteCard(card);
  updateAddToDeckButtons(card);
  shell.classList.toggle('is-empty', !card);
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-disabled', 'true');
  canvas.style.pointerEvents = card ? 'none' : '';
  canvas.style.visibility = card ? 'hidden' : '';
  shell.classList.toggle('is-waiting-for-artwork', Boolean(card));
  if (card) showArtworkSpinner(note);
  else note.textContent = t('Select a card to preview it.');
  downloadButton.classList.remove('is-rendering');
  downloadButton.disabled = true;
  deleteButton.classList.remove('is-rendering');
  deleteButton.disabled = true;
  renderDeckCards();
  if (!card) {
    closeDeckCardPreview();
    return;
  }
  openDeckCardPreview();
  const previewCard = { ...card, author: cardAuthorText(card) };
  const stagedCanvas = document.createElement('canvas');
  const result = await renderDeckPreviewArtwork(stagedCanvas, previewCard, () => serial === state.deckPreviewSerial).catch(() => null);
  if (serial !== state.deckPreviewSerial) return;
  if (!result || result.cancelled) {
    note.textContent = t('Artwork could not be loaded.');
    return;
  }
  shell.classList.remove('is-waiting-for-artwork');
  canvas.width = stagedCanvas.width;
  canvas.height = stagedCanvas.height;
  canvas.getContext('2d').drawImage(stagedCanvas, 0, 0);
  canvas.setAttribute('aria-label', stagedCanvas.getAttribute('aria-label'));
  canvas.style.visibility = '';
  canvas.style.pointerEvents = '';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-disabled', 'false');
  downloadButton.disabled = result.clipped;
  deleteButton.disabled = !canDeleteCard(card);
}

function selectDeckFromUrl({ updateUrl = true } = {}) {
  const route = requestedDeck();
  const deck = route && state.decks.find(item => (
    route.id ? String(item.id) === route.id : deckUrlName(item) === route.name
  ));
  const renamedStarter = !deck && !route?.id && /^(Flow|Radiance|Symbiosis|Verdant)_(Core_Set|Aurelia_Reborn)$/.test(route?.name || '')
    ? state.decks.find(item => deckUrlName(item) === route.name.replace(/_(Core_Set|Aurelia_Reborn)$/, '_Visions_of_Aurelia'))
    : null;
  return selectDeck(deck || renamedStarter || null, { updateUrl });
}

let deckSelectionVersion = 0;
async function selectDeck(deck, { updateUrl = true } = {}) {
  const version = ++deckSelectionVersion;
  if (updateUrl) updateDeckUrl(deck);
  $('#deck-card-filter-menu:popover-open')?.hidePopover();
  state.deck = deck;
  $('#deck-download-status').hidden = true;
  $('#deck-download-status').textContent = '';
  closeDeckEdit();
  showDeckHeaderStatus();
  $('#deck-cover').value = '';
  state.deckCards = [];
  $('#decks-view').classList.toggle('deck-detail-open', Boolean(deck));
  void renderDeckPatron(patronByName(deck?.patron_name || DEFAULT_PATRON_NAME));
  renderDeckList();
  renderDeckHeader();
  const canDelete = Boolean(deck && state.user && (deck.owner_id === state.user.id || state.isAdmin));
  $('#duplicate-deck').disabled = !deck || !state.user;
  $('#delete-deck').disabled = !canDelete;
  await showDeckCardPreview(null);
  if (version !== deckSelectionVersion) return;
  const deckCards = deck ? await api.listDeckCards(deck.id) : [];
  if (version !== deckSelectionVersion) return;
  state.deckCards = deckCards;
  const firstDeckCard = state.cards.find(card => state.deckCards.some(item => item.card_id === card.id && item.copies > 0));
  if (firstDeckCard) await showDeckCardPreview(firstDeckCard);
  else renderDeckCards();
}

function nextNewDeckName() {
  const existingNames = new Set(state.decks.map(deck => deck.name));
  let suffix = 0;
  let name = 'New Deck';
  while (existingNames.has(name)) {
    suffix += 1;
    name = `New Deck ${suffix}`;
  }
  return name;
}

function nextDuplicateDeckName(deck) {
  const sourceName = String(deck?.name || 'Deck').trim() || 'Deck';
  const numbered = sourceName.match(/^(.*) (\d+)$/);
  const baseName = (numbered ? numbered[1] : sourceName).trim() || 'Deck';
  let suffix = numbered ? Number(numbered[2]) + 1 : 2;
  const existingNames = new Set(state.decks.map(item => item.name));
  let name = `${baseName} ${suffix}`;
  while (existingNames.has(name)) name = `${baseName} ${++suffix}`;
  return name.slice(0, 100);
}

async function createNewDeck() {
  deckSaveQueue = deckSaveQueue.catch(() => {}).then(async () => {
    await selectDeck(null);
    const values = { name: nextNewDeckName(), patron_name: DEFAULT_PATRON_NAME, author_ids: [state.user.id] };
    const saved = await api.createDeck(state.user.id, values);
    rememberDeckPatron(saved.id, values.patron_name);
    state.decks = [saved, ...state.decks.filter(deck => deck.id !== saved.id)];
    await selectDeck(saved);
    if (state.profile) selectProfile(state.profiles.find(profile => profile.id === state.profile.id) || null);
    status(t('Deck created.'));
  });
  return deckSaveQueue;
}

let deckSaveQueue = Promise.resolve();

let savingDeckEdit = false;

function closeDeckEdit() {
  const modal = $('#deck-edit-modal');
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.classList.remove('auth-modal-open');
}

function openDeckEdit() {
  if (!canEditDeck(state.deck) || savingDeckEdit) return;
  const form = $('#deck-form');
  form.elements.name.value = state.deck.name;
  $('#deck-rename-status').hidden = true;
  $('#deck-edit-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  form.elements.name.select();
}

function showDeckHeaderStatus(message = '', error = false) {
  const element = $('#deck-header-status');
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('error', error);
}

async function saveDeckHeader(changes, { file, rename = false } = {}) {
  const deck = state.deck;
  if (!canEditDeck(deck) || savingDeckEdit) return;
  const userId = state.user.id;
  const isAdmin = state.isAdmin;
  const saveButton = $('#save-deck-edit');
  const stopLoading = rename ? setButtonLoading(saveButton, 'Saving…') : null;
  const previousArtworkId = deck.cover_artwork_id;
  let artwork = null;
  let persisted = false;
  savingDeckEdit = true;
  renderDeckHeader();
  showDeckHeaderStatus(file ? 'Uploading cover…' : '');
  try {
    await deckSaveQueue.catch(() => {});
    if (file) artwork = await api.uploadArtwork(await compressedArtwork(file));
    const saved = Object.hasOwn(changes, 'author_ids')
      ? await api.saveDeckAuthors(userId, deck.id, changes.author_ids, isAdmin)
      : await api.saveDeck(userId, deck.id, {
        ...deck,
        ...changes,
        ...(artwork ? { cover_artwork_id: artwork.id } : {}),
      }, isAdmin);
    persisted = true;
    rememberDeckPatron(saved.id, saved.patron_name);
    state.decks = state.decks.map(item => item.id === saved.id ? saved : item);
    if (state.deck?.id === saved.id) {
      state.deck = saved;
      updateDeckUrl(saved);
      renderDeckSummary();
      if (saved.patron_name !== deck.patron_name) {
        void renderDeckPatron(patronByName(saved.patron_name));
      }
      if (rename) closeDeckEdit();
      showDeckHeaderStatus();
    }
    renderDeckList();
    if (state.profile) selectProfile(state.profiles.find(profile => profile.id === state.profile.id) || null);
    play.refreshCollections();
    if (artwork && previousArtworkId && previousArtworkId !== artwork.id
        && !state.decks.some(item => item.cover_artwork_id === previousArtworkId)) {
      await api.deleteArtwork(previousArtworkId).catch(console.error);
    }
  } catch (cause) {
    if (artwork && !persisted) await api.deleteArtwork(artwork.id).catch(console.error);
    if (state.deck?.id === deck.id) {
      if (rename) {
        const error = $('#deck-rename-status');
        error.textContent = cause.message || t('Deck save failed.');
        error.hidden = false;
      } else {
        showDeckHeaderStatus(cause.message || 'Deck save failed.', true);
      }
    }
  } finally {
    savingDeckEdit = false;
    $('#deck-cover').value = '';
    stopLoading?.();
    renderDeckHeader();
  }
}

function renderProfileList() {
  const list = $('#profile-list');
  list.replaceChildren();
  const ownProfile = state.profiles.find(profile => profile.id === state.user?.id);
  const otherProfiles = state.profiles.filter(profile => profile.id !== state.user?.id);
  const addGroup = (label, profiles, className = '') => {
    if (!profiles.length) return;
    const heading = document.createElement('div');
    heading.className = 'profile-group-title';
    heading.textContent = label;
    list.append(heading);
    for (const profile of profiles) {
      const classes = [className, state.profile?.id === profile.id ? 'selected' : ''].filter(Boolean).join(' ');
      const entry = button('', () => selectProfile(profile), `profile-list-entry ${classes}`.trim());
      const main = document.createElement('span');
      main.className = 'profile-list-main';
      const name = document.createElement('span');
      name.textContent = profile.display_name || t('Player');
      main.append(avatarElement(profile), name);
      entry.append(main);
      list.append(entry);
    }
  };
  addGroup('Your profile', ownProfile ? [ownProfile] : [], 'profile-own');
  addGroup(state.user ? 'Other profiles' : 'All profiles', otherProfiles);
}

function selectProfile(profile) {
  state.profile = profile;
  const mine = profile.id === state.user?.id;
  $('#profile-heading').replaceChildren(avatarElement(profile), document.createTextNode(profile.display_name || 'Player'));
  $('#edit-profile').hidden = !mine;
  $('#profile-bio').textContent = profile.bio || (mine ? t('Add a short bio to your profile.') : t('No bio yet.'));
  renderProfileFavoriteCard(profile);
  renderProfileList();
}

async function reloadCollections() {
  const patronVersion = ++patronSyncVersion;
  const cardVersion = cardWriteVersion;
  const [cards, decks, profiles, patronRows] = await Promise.all([api.listCards(), api.listDecks(), api.listProfiles(), api.listPatronOverrides()]);
  [state.decks, state.profiles] = [decks, profiles];
  if (cardVersion === cardWriteVersion) state.cards = cards;
  if (patronVersion === patronSyncVersion) {
    sharedPatronOverrides = patronRows && new Map(patronRows.map(row => [row.patron_id, row]));
    refreshPatronCards();
    refreshTerrainSets();
  }
  state.cards = resolveLegacyCardAuthors(state.cards, state.profiles).map(card => (
    card.card_type === 'Patron' ? { ...card, title: patronDisplayName(card.title) } : card
  ));
  setCardTranslationSources([...state.cards, ...patronCards]);
  refreshDeckPatronOptions();
  const savedPatrons = savedDeckPatrons();
  const missingOwnPatrons = state.decks.filter(deck => !deck.patron_name && deck.owner_id === state.user?.id);
  state.decks = state.decks.map(deck => ({
    ...deck,
    name: deck.name.replace(/^(Flow|Radiance|Symbiosis|Verdant) Aurelia Reborn$/, '$1 Visions of Aurelia'),
    patron_name: patronByName(deck.patron_name || savedPatrons[deck.id])?.name || DEFAULT_PATRON_NAME,
  }));
  await Promise.all(missingOwnPatrons.map(async deck => {
    const patronName = state.decks.find(item => item.id === deck.id)?.patron_name || DEFAULT_PATRON_NAME;
    const { error } = await client.from('decks').update({ patron_name: patronName }).eq('id', deck.id).eq('owner_id', state.user.id);
    if (error) console.warn('[Sunrivals] Could not save default deck Patron:', error.message);
  }));
  play.refreshCollections();
  refreshCardAuthorFilter();
  updateAddToDeckButtons(state.card || state.deckPreviewCard);
  renderCardList(); renderDeckList(); renderDeckCards(); renderProfileList();
  board.refresh();
  if (state.profile) selectProfile(state.profiles.find(profile => profile.id === state.profile.id) || null);
}

function showProfileSaveStatus(message = 'Saved ✓', error = false) {
  const statusElement = $('#profile-save-status');
  statusElement.textContent = message;
  statusElement.classList.toggle('error', error);
  statusElement.hidden = false;
  clearTimeout(profileSaveStatusTimer);
  profileSaveStatusTimer = setTimeout(() => { statusElement.hidden = true; }, error ? 6000 : 2600);
}

function refreshCardNameDisplays() {
  if ($('#card-search-suggestions')?.hidden === false) renderCardSearchSuggestions();
  if ($('#deck-card-search-suggestions')?.hidden === false) renderDeckCardSuggestions();
  const editForm = $('#profile-form');
  const favoriteSelect = editForm.elements.favorite_card_id;
  if (editForm.closest('dialog').open) populateFavoriteCards(favoriteSelect, favoriteSelect.value);
  const signUpFavorite = $('#auth-modal-form').elements.favorite_card_id;
  if (signUpFavorite?.options.length) {
    populateFavoriteCards(signUpFavorite, signUpFavorite.value);
  }
  if (state.deck) renderDeckHeader();
}

function syncCardPreviews(id) {
  const currentCard = cardId => [...state.cards, ...patronCards, ...terrainCards].find(card => card.id === cardId);
  const matches = card => card && (!id || card.id === id);
  if (matches(state.card) && !$('#card-field-modal').open) {
    selectCard(currentCard(state.card.id) || state.cards[0] || patronCards[0]);
  }
  if (matches(state.deckPreviewCard)) void showDeckCardPreview(currentCard(state.deckPreviewCard.id) ?? null);
  if (state.deck) void renderDeckPatron(patronByName(state.deck.patron_name));
  refreshCardNameDisplays();
}

function publishSavedCard(card) {
  if (!card.patron && !card.fullArtTerrain) {
    cardWriteVersion++;
    state.cards = state.cards.map(item => item.id === card.id ? { ...item, ...card } : item);
    state.cards = resolveLegacyCardAuthors(state.cards, state.profiles);
  }
  setCardTranslationSources([...state.cards, ...patronCards]);
  refreshDeckPatronOptions();
  refreshCardAuthorFilter();
  renderCardList();
  if (card.patron || card.card_type === 'Patron') renderDeckList();
  renderDeckCards();
  if (state.profile?.favorite_card_id === card.id) renderProfileFavoriteCard(state.profile);
  play.refreshCollections();
  syncCardPreviews(card.id);
  board.refresh();
}

function startRealtimeSync() {
  if (state.realtimeChannel) return;
  const refreshCards = async () => {
    try {
      await reloadCollections();
      syncCardPreviews();
    } catch (cause) { status(cause.message, true); }
  };
  const refreshProfiles = async () => {
    const selectedCardAuthors = selectedAuthorIds($('#card-author-options'));

    try {
      await reloadCollections();
      renderAuthorOptions($('#card-author-options'), selectedCardAuthors, state.card?.author);
      if (state.deck) renderDeckHeader();
      const cardEditable = canEditCard(state.card);
      for (const input of $('#card-author-options').querySelectorAll('input')) input.disabled = !cardEditable;
      renderSelectedCardAuthors();

    } catch (cause) { status(cause.message, true); }
  };
  const refreshDecks = async () => {
    const selectedDeckId = state.deck?.id;
    const selectedPreviewId = state.deckPreviewCard?.id;
    if (selectedDeckId && hasPendingDeckCopyChanges(selectedDeckId)) return;
    try {
      await reloadCollections();
      if (selectedDeckId && hasPendingDeckCopyChanges(selectedDeckId)) return;
      if (!selectedDeckId || state.deck?.id !== selectedDeckId) return;
      const updatedDeck = state.decks.find(deck => deck.id === selectedDeckId);
      if (!updatedDeck) { await selectDeck(null); return; }
      state.deck = updatedDeck;
      updateDeckUrl(updatedDeck);
      renderDeckHeader();
      const deckCards = await api.listDeckCards(updatedDeck.id);
      if (state.deck?.id !== selectedDeckId) return;
      state.deckCards = deckCards;
      const previewCard = state.cards.find(card => card.id === selectedPreviewId);
      if (previewCard) await showDeckCardPreview(previewCard);
      else renderDeckCards();
      if (recentDeckCardAddition?.deckId === updatedDeck.id && performance.now() < recentDeckCardAddition.expiresAt) {
        scrollToDeckCardRow(recentDeckCardAddition.cardId);
      }
    } catch (cause) { status(cause.message, true); }
  };
  const channel = client.channel('sunrivals-workspace')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cards' }, refreshCards)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshProfiles)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'decks' }, refreshDecks)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'deck_cards' }, payload => {
      invalidateDeckFilterContents(payload.new?.deck_id || payload.old?.deck_id);
      void refreshDecks();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ideas' }, () => { if (!$('#ideas-view').hidden) void loadIdeas(); });
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'patron_card_overrides' }, refreshCards);
  state.realtimeChannel = channel.subscribe();
}

function stopRealtimeSync() {
  deckFilterContents.clear();
  if (!state.realtimeChannel) return;
  void client.removeChannel(state.realtimeChannel);
  state.realtimeChannel = null;
}

async function applyPendingAvatar(user, profile) {
  let dataUrl = '';
  try { dataUrl = localStorage.getItem(pendingAvatarKey(user.email)) || ''; }
  catch { return profile; }
  if (!dataUrl) return profile;
  let artwork = null;
  try {
    artwork = await api.uploadArtwork(fileFromDataUrl(dataUrl));
    const saved = await api.saveProfile(user.id, {
      display_name: profile.display_name,
      bio: profile.bio,
      favorite_card_id: profile.favorite_card_id,
      avatar_id: artwork.id,
    });
    localStorage.removeItem(pendingAvatarKey(user.email));
    return saved;
  } catch (cause) {
    if (artwork) await api.deleteArtwork(artwork.id).catch(console.error);
    console.error('Pending profile photo upload failed', cause);
    return profile;
  }
}

function updateAuthenticatedControls() {
  void play.refreshIdentity();
  const signedIn = Boolean(state.user);
  for (const id of ['new-card', 'new-deck', 'duplicate-deck', 'delete-deck']) {
    $(`#${id}`).hidden = !signedIn;
  }
  const patronCard = patronCardByName(patronByName(state.deck?.patron_name)?.name);
  $('#delete-card').hidden = !canDeleteCard(state.card);
  $('#deck-delete-card').hidden = !canDeleteCard(state.deckPreviewCard);
  $('#patron-delete-card').hidden = !canDeleteCard(patronCard);
  updatePatronImportButton();
  updateEditCardButton('#edit-card', state.card);
  updateEditCardButton('#deck-edit-card', state.deckPreviewCard);
  updateEditCardButton('#patron-edit-card', patronCard);
}

async function loadWorkspace() {
  const version = ++state.authVersion;
  status(t('Loading your Sunrivals workspace…'));
  try {
    const user = await api.currentUser();
    if (!user || version !== state.authVersion) return;
    state.user = user;
    state.isAdmin = user.email?.trim().toLowerCase() === ADMIN_EMAIL;
    updateAuthenticatedControls();
    let ensuredProfile = await api.ensureProfile(user);
    ensuredProfile = await applyPendingAvatar(user, ensuredProfile);
    await api.publishOwnedDecks(user.id).catch(error => console.error('Could not publish existing decks:', error));
    await reloadCollections();
    startRealtimeSync();
    if (version !== state.authVersion) return;
    $('#auth-view').hidden = true;
    hideSignIn();
    $('#tabs').hidden = false;
    $('#sign-in').hidden = true;
    $('#sign-out').hidden = false;
    showTab(requestedTab(), { updateUrl: !requestedDeck() });
    selectCard(state.cards[0] || patronCards[0]);
    await selectDeckFromUrl();
    const profile = state.profiles.find(profile => profile.id === user.id) || state.profiles[0];
    selectProfile(profile);
    renderAccountButton(profile);
    $('#account-name').hidden = false;
    status(t('Ready.'));
  } catch (cause) {
    console.error(cause);
    if (state.user) {
      updateAuthenticatedControls();
      hideSignIn();
      $('#auth-view').hidden = true;
      $('#tabs').hidden = false;
      $('#sign-in').hidden = true;
      $('#sign-out').hidden = false;
      renderAccountButton(state.profiles.find(profile => profile.id === state.user.id));
      $('#account-name').hidden = false;
      showTab(requestedTab());
      renderCardList();
      status(t('Your session is active, but some workspace data could not be loaded.'), true);
    } else {
      await loadPublicWorkspace();
    }
  }
}

async function loadPublicWorkspace() {
  if ($('#card-field-modal').open) closeCardField();
  ++state.authVersion;
  stopRealtimeSync();
  state.user = null; state.isAdmin = false; state.cards = []; state.decks = []; state.profiles = [];
  updateAuthenticatedControls();
  state.card = null; state.deck = null; state.profile = null; ++state.artworkSerial; ++state.renderSerial;
  releaseArtwork();
  status(t('Loading public Sunrivals cards…'));
  try {
    await reloadCollections();
    startRealtimeSync();
    $('#auth-view').hidden = true;
    $('#tabs').hidden = false;
    $('#sign-in').hidden = false;
    $('#sign-out').hidden = true;
    $('#account-name').hidden = true;
    selectCard(state.cards[0] || patronCards[0]);
    if (state.profiles[0]) selectProfile(state.profiles[0]);
    showTab(requestedTab(), { updateUrl: !requestedDeck() });
    await selectDeckFromUrl();
    status(t('Browsing publicly. Sign in to create cards and decks.'));
  } catch (cause) {
    console.error(cause);
    $('#auth-view').hidden = true;
    $('#tabs').hidden = false;
    $('#sign-in').hidden = false;
    $('#sign-out').hidden = true;
    $('#account-name').hidden = true;
    showTab(requestedTab());
    hideSignIn();
  }
}

async function submitAuthForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const stopLoading = setButtonLoading(form.querySelector('button[type="submit"]'), 'Signing in…');
  try {
    const { error } = await client.auth.signInWithPassword({ email: form.elements.email.value.trim(), password: form.elements.password.value });
    if (error) {
      const message = error.code === 'email_not_confirmed'
        ? 'Confirm your email address using the link we sent you, then try signing in again.'
        : 'No account was found for this email address, or the password is incorrect.';
      showAuthMessage(message, true);
    } else await loadWorkspace();
  } catch (cause) {
    showAuthMessage('Sign in failed. Please try again.', true);
  } finally {
    stopLoading();
  }
}

async function submitPasswordRecovery(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  if (authMode === 'reset-request') {
    const email = form.elements.email.value.trim();
    if (!email || !form.elements.email.checkValidity()) return showAuthMessage('Enter a valid email address.', true);
    const stopLoading = setButtonLoading(button, 'Sending…');
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: AUTH_RETURN_URL });
      showAuthMessage(error ? `Could not send the recovery link: ${error.message}` : 'If this account exists, a recovery link has been sent to that email address.', Boolean(error));
    } catch (cause) { showAuthMessage('Could not send the recovery link. Try again.', true); }
    finally { stopLoading(); }
    return;
  }
  const password = form.elements.password.value;
  if (password.length < 6) return showAuthMessage('Use a password with at least 6 characters.', true);
  if (password !== form.elements.confirm_password.value) return showAuthMessage('The passwords do not match.', true);
  const stopLoading = setButtonLoading(button, 'Saving…');
  try {
    const { error } = await client.auth.updateUser({ password });
    if (error) return showAuthMessage(`Could not update the password: ${error.message}`, true);
    recoveryPending = false;
    form.elements.password.value = '';
    form.elements.confirm_password.value = '';
    hideSignIn();
    await loadWorkspace();
    status(t('Password updated. You are signed in.'));
  } catch (cause) { showAuthMessage('Could not update the password. Try the recovery link again.', true); }
  finally { stopLoading(); }
}

function setButtonLoading(button, label) {
  const originalLabel = button.textContent;
  button.disabled = true;
  button.classList.add('is-loading');
  button.setAttribute('aria-busy', 'true');
  button.textContent = t(label);
  return () => {
    button.disabled = false;
    button.classList.remove('is-loading');
    button.removeAttribute('aria-busy');
    button.textContent = originalLabel;
  };
}

$('#auth-form').addEventListener('submit', submitAuthForm);
$('#auth-modal-form').addEventListener('submit', event => authMode === 'sign-up' ? submitSignUp(event) : authMode === 'sign-in' ? submitAuthForm(event) : submitPasswordRecovery(event));
for (const field of $('#auth-modal-form').querySelectorAll('input, select, textarea')) {
  const clearError = () => { field.removeAttribute('aria-invalid'); showAuthMessage(''); };
  field.addEventListener('input', clearError);
  field.addEventListener('change', clearError);
}

async function submitSignUp(event) {
  event?.preventDefault();
  const form = event?.currentTarget || $('#auth-modal-form');
  if (!validateSignUpForm(form)) return;
  status(t('Creating account…'));
  let avatar = null;
  try {
    const sourceAvatar = $('#sign-up-avatar').files?.[0];
    avatar = sourceAvatar ? await compressedAvatar(sourceAvatar) : null;
  } catch (cause) {
    showAuthMessage(cause.message, true);
    return;
  }
  let response;
  try {
    response = await client.auth.signUp({
      email: form.elements.email.value.trim(), password: form.elements.password.value,
      options: {
        emailRedirectTo: AUTH_RETURN_URL,
        data: {
          display_name: form.elements.display_name.value.trim(),
          bio: form.elements.bio.value.trim(),
          favorite_card_id: form.elements.favorite_card_id.value,
        },
      },
    });
  } catch (cause) {
    showAuthMessage(signUpErrorMessage(cause), true);
    return;
  }
  const { data, error } = response;
  if (error) showAuthMessage(signUpErrorMessage(error), true);
  else {
    if (avatar) {
      try { localStorage.setItem(pendingAvatarKey(form.elements.email.value), await fileDataUrl(avatar)); }
      catch { showAuthMessage('Account created, but the profile photo could not be retained. Add it after signing in.', true); return; }
    }
    if (data.session) await loadWorkspace();
    else showAuthMessage('Account created. Check your email to confirm it, then sign in. Your profile photo will be uploaded after sign-in.');
  }
}

$('#sign-up').addEventListener('click', showSignUp);
$('#auth-page-forgot').addEventListener('click', showResetRequest);
$('#auth-forgot').addEventListener('click', showResetRequest);
$('#auth-mode-toggle').addEventListener('click', () => authMode === 'sign-up' || authMode === 'reset-request' ? setAuthMode('sign-in') : showSignUp());

$('#sign-out').addEventListener('click', async () => {
  const { error } = await client.auth.signOut();
  if (error) status(error.message, true);
  else await loadPublicWorkspace();
});

$('#sign-in').addEventListener('click', showSignIn);
$('#account-name').addEventListener('click', () => {
  if (!state.user) return;
  showTab('profiles');
  const ownProfile = state.profiles.find(profile => profile.id === state.user.id);
  if (ownProfile) selectProfile(ownProfile);
});
$('#close-auth-modal').addEventListener('click', hideSignIn);
$('#close-auth-dialog').addEventListener('click', hideSignIn);
$('#browse-without-account').addEventListener('click', loadPublicWorkspace);

$('#edition-play').addEventListener('click', () => showTab('play'));
const launchRequest = language === 'pl'
  ? 'Proszę o jednorazowe powiadomienie o premierze gry pudełkowej Sunrivals – Wizje Aurelii.'
  : 'Please email me once when the physical edition of Sunrivals – Visions of Aurelia launches.';
const launchDialog = $('#launch-dialog');
$('#edition-notify').addEventListener('click', () => launchDialog.showModal());
launchDialog.querySelector('.auth-modal-close').addEventListener('click', () => launchDialog.close());
launchDialog.addEventListener('close', () => $('#launch-form').reset());
$('#launch-form').addEventListener('submit', event => {
  event.preventDefault();
  const body = [launchRequest, $('#launch-email').value.trim()].join('\r\n');
  window.location.href = 'mailto:contact@mysticart.games?subject=Sunrivals&body=' + encodeURIComponent(body);
});
for (const tab of $('#tabs').querySelectorAll('button[data-tab]')) tab.addEventListener('click', () => showTab(tab.dataset.tab));
for (const tab of document.querySelectorAll('[data-about-tab]')) {
  tab.addEventListener('click', () => showTab(tab.dataset.aboutTab));
  tab.addEventListener('keydown', event => {
    const index = ABOUT_TAB_NAMES.indexOf(tab.dataset.aboutTab);
    const count = ABOUT_TAB_NAMES.length;
    const next = event.key === 'ArrowRight' ? (index + 1) % count
      : event.key === 'ArrowLeft' ? (index + count - 1) % count
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
    if (next === null) return;
    event.preventDefault();
    showTab(ABOUT_TAB_NAMES[next]);
    $(`[data-about-tab="${ABOUT_TAB_NAMES[next]}"]`).focus();
  });
}
$('#idea-signin').addEventListener('click', showSignIn);
$('#idea-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!requireAccount()) return;
  const form = event.currentTarget;
  const message = $('#idea-form-message');
  message.hidden = true;
  const stopLoading = setButtonLoading(form.querySelector('button[type="submit"]'), 'Posting…');
  try {
    await api.createIdea(state.user.id, {
      title: form.elements.title.value,
      body: form.elements.body.value,
      author_name: profileById(state.user.id)?.display_name || 'Player',
    });
    form.reset();
    await loadIdeas();
    message.textContent = t('Your idea is on the board.');
    message.classList.remove('error');
    message.hidden = false;
  } catch (cause) {
    message.textContent = cause.message || t('Could not post your idea.');
    message.classList.add('error');
    message.hidden = false;
  } finally { stopLoading(); }
});
for (const button of document.querySelectorAll('[data-open-tab]')) {
  button.addEventListener('click', () => showTab(button.dataset.openTab));
}
for (const button of document.querySelectorAll('[data-scroll-target]')) {
  button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.scrollTarget);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
window.addEventListener('hashchange', () => {
  const tab = requestedTab();
  const hash = window.location.hash.slice(1).toLowerCase();
  const legacyTab = TAB_NAMES.includes(hash) || hash === 'rules-glossary';
  showTab(tab, { updateUrl: legacyTab });
  if (tab === 'decks' && !legacyTab) {
    void selectDeckFromUrl({ updateUrl: false }).catch(error => status(error.message, true));
  }
});
$('#mobile-menu-toggle').addEventListener('click', () => {
  const menu = $('#tabs');
  const toggle = $('#mobile-menu-toggle');
  const open = !menu.classList.contains('mobile-menu-open');
  menu.classList.toggle('mobile-menu-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', t(open ? 'Close navigation menu' : 'Open navigation menu'));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMobileMenu();
});
document.addEventListener('click', event => {
  if (!event.target.closest('.header-controls')) closeMobileMenu();
});
const cardColumnCells = {
  name: '.card-list-title',
  status: '.card-testing-status:not(.card-list-online-status)',
  online: '.card-list-online-status',
  rarity: '.card-list-rarity',
  set: '.card-list-set',
  author: '.card-list-owner',
};
const cardColumnMeasure = document.createElement('canvas').getContext('2d');

function cardTableElements(prefix) {
  const list = prefix === 'card' ? $('#card-list') : $('#deck-cards');
  const table = list.closest('.card-table-shell, .deck-card-table-shell');
  return { table, list, heading: table.querySelector('.list-table-head') };
}

function sizeCardColumns(prefix = 'card') {
  const { table, list, heading } = cardTableElements(prefix);
  const measure = (element, text = element.textContent) => {
    const style = getComputedStyle(element);
    cardColumnMeasure.font = [style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    const width = cardColumnMeasure.measureText(text.trim()).width;
    return width + [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
      .reduce((total, value) => total + (parseFloat(value) || 0), 0);
  };
  for (const [column, selector] of Object.entries(cardColumnCells)) {
    if (table.classList.contains('hide-card-column-' + column)) continue;
    const label = column === 'name' ? heading.children[1] : heading.querySelector('[data-card-column="' + column + '"]');
    let width = measure(label);
    for (const cell of list.querySelectorAll('.card-list-item > ' + selector)) {
      if (cell.hidden) continue;
      if (cell instanceof HTMLSelectElement) {
        for (const option of cell.options) {
          const iconSpace = option.querySelector('.card-list-set-icon') ? parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.15 : 0;
          width = Math.max(width, measure(cell, option.textContent) + iconSpace);
        }
      } else {
        const inlineElements = [...cell.querySelectorAll('.card-list-set-icon, .user-avatar')];
        const inlineWidth = inlineElements.reduce((total, element) => total + element.getBoundingClientRect().width + 7, 0);
        width = Math.max(width, measure(cell) + inlineWidth);
      }
    }
    table.style.setProperty('--card-' + column + '-width', Math.ceil(width + 2) + 'px');
  }
  const listStyle = getComputedStyle(list);
  const contentWidth = list.clientWidth - parseFloat(listStyle.paddingLeft) - parseFloat(listStyle.paddingRight);
  table.style.setProperty('--card-list-width', Math.max(0, contentWidth) + 'px');
}

function initializeCardColumns(prefix) {
  const { table, list, heading } = cardTableElements(prefix);
  const resize = () => sizeCardColumns(prefix);
  const menu = $('#' + prefix + '-column-menu');
  const trigger = $('#' + prefix + '-column-trigger');
  const storageKey = 'sunrivals-hidden-' + prefix + '-columns';
  const compact = window.matchMedia('(max-width: 600px)');
  const options = [...menu.querySelectorAll('input[type="checkbox"]')];
  let hidden = [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) hidden = saved;
  } catch {}
  for (const option of options) option.checked = !hidden.includes(option.value);

  function applyColumns() {
    const tracks = ['[icons] var(--card-icons-width)', '[name] minmax(var(--card-name-width, 0px), 1fr)'];
    if (prefix === 'deck-card') tracks.push('[copies] 5rem');
    for (const option of options) {
      const column = option.value;
      const available = column !== 'author' || !compact.matches;
      const visible = option.checked && available;
      option.closest('label').hidden = !available;
      table.classList.toggle('hide-card-column-' + column, !visible);
      if (visible) tracks.push('[' + column + '] var(--card-' + column + '-width)');
    }
    table.style.setProperty('--card-columns', tracks.join(' '));
  }

  menu.addEventListener('change', () => {
    applyColumns();
    try {
      localStorage.setItem(storageKey, JSON.stringify(options.filter(option => !option.checked).map(option => option.value)));
    } catch {}
  });
  compact.addEventListener('change', applyColumns);
  initializePickerMenu(trigger, menu, trigger);
  list.addEventListener('scroll', () => {
    heading.style.translate = -list.scrollLeft + 'px 0';
  }, { passive: true });
  new ResizeObserver(resize).observe(list);
  document.fonts.ready.then(resize);
  menu.addEventListener('change', resize);
  compact.addEventListener('change', resize);
  applyColumns();
  resize();
}

const cardSorts = new Map();

function sortedCards(cards, prefix, labels, copies) {
  const levels = cardSorts.get(prefix) || [];
  const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'accent' });
  const fields = {
    name: localizedCardTitle,
    copies: card => copies.get(card.id),
    type: card => t(card.filterType || card.card_type),
    faction: card => !card.terrain || card.terrain === 'none' ? 'Nomads' : terrainLabel(card.terrain),
    status: card => card.fullArtTerrain ? '' : labels.statusLabels.get(card.testing_status || 'draft'),
    online: card => card.fullArtTerrain ? '' : labels.onlineStatusLabels.get(card.online_status || 'todo'),
    rarity: card => rarityOrder.indexOf(card.rarity || ''),
    set: card => labels.setLabels.get(card.card_set || '') ?? card.card_set,
    author: card => cardAuthorNames(card).join(', '),
  };
  const rows = cards.map(card => ({
    card, name: localizedCardTitle(card),
    keys: levels.map(level => fields[level.key](card) ?? ''),
  }));
  rows.sort((a, b) => {
    for (const [i, level] of levels.entries()) {
      const result = collator.compare(a.keys[i], b.keys[i]);
      if (result) return level.desc ? -result : result;
    }
    return collator.compare(a.name, b.name);
  });
  return rows.map(row => row.card);
}

function initializeCardSort(prefix, render) {
  const trigger = $('#' + prefix + '-sort-trigger');
  const menu = $('#' + prefix + '-sort-menu');
  const options = menu.querySelector('.filter-menu-options');
  const fields = new Map([['name', t('Card name')], ['type', t('Type')], ['faction', t('Faction')],
    ['status', t('Status')], ['online', t('Online')], ['rarity', 'Rarity'], ['set', t('Set')], ['author', t('Author')]]);
  if (prefix === 'deck-card') fields.set('copies', t('Copies'));
  let levels = [{ key: 'name', desc: false }];
  const snapshot = () => levels.map(level => ({ ...level }));
  cardSorts.set(prefix, snapshot());
  initializePickerMenu(trigger, menu, trigger);
  menu.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    levels = cardSorts.get(prefix).map(level => ({ ...level }));
    draw();
  });

  function update(focusIndex) {
    draw();
    options.querySelectorAll('select')[focusIndex]?.focus();
  }

  function updateTrigger() {
    const summary = levels.map(({ key, desc }) => fields.get(key) + (desc ? ' ↓' : ' ↑')).join(' · ');
    trigger.title = t('Sort by') + ' ' + summary;
    trigger.setAttribute('aria-label', trigger.title);
  }

  function draw() {
    options.replaceChildren();
    const available = [...fields.keys()].filter(key => !levels.some(level => level.key === key));
    levels.forEach((level, index) => {
      const row = document.createElement('div');
      row.className = 'card-sort-level';
      const select = document.createElement('select');
      select.setAttribute('aria-label', t('Sort by') + ' ' + (index + 1));
      for (const [key, label] of fields) {
        if (key === level.key || available.includes(key)) select.add(new Option(label, key));
      }
      select.value = level.key;
      select.addEventListener('change', () => { level.key = select.value; update(index); });
      const action = (symbol, label, handler) => {
        const control = button(symbol, handler, 'card-tag sort-control');
        control.title = label;
        control.setAttribute('aria-label', label + ' · ' + fields.get(level.key));
        return control;
      };
      const direction = action(level.desc ? '↓' : '↑', level.desc ? t('Descending') : t('Ascending'),
        () => { level.desc = !level.desc; update(index); });
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'sort-grip';
      handle.disabled = levels.length === 1;
      handle.title = t('Drag to reorder or use the up and down arrow keys');
      handle.setAttribute('aria-label', handle.title + ' · ' + fields.get(level.key));
      function moveTo(target) {
        if (target === index || target < 0 || target >= levels.length) return;
        levels.splice(target, 0, levels.splice(index, 1)[0]);
        draw();
        options.querySelectorAll('.sort-grip')[target].focus();
      }
      handle.addEventListener('keydown', event => {
        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        moveTo(index + (event.key === 'ArrowUp' ? -1 : 1));
      });
      handle.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || options.querySelector('.dragging')) return;
        const rows = [...options.querySelectorAll('.card-sort-level')];
        const centers = rows.map(item => item.offsetTop + item.offsetHeight / 2);
        const bounds = options.getBoundingClientRect();
        const start = event.clientY + options.scrollTop;
        let y = event.clientY;
        let target = index;
        let frame;
        handle.setPointerCapture(event.pointerId);
        row.classList.add('dragging');
        function position(final = false) {
          if (!menu.matches(':popover-open') || !handle.isConnected) return;
          const speed = final ? 0 : y < bounds.top + 20 ? -5 : y > bounds.bottom - 20 ? 5 : 0;
          if (speed) options.scrollTop += speed;
          const delta = y + options.scrollTop - start;
          const center = centers[index] + delta;
          target = centers.reduce((best, value, i) =>
            Math.abs(value - center) < Math.abs(centers[best] - center) ? i : best, index);
          rows.forEach((item, i) => {
            const slot = i < index && i >= target ? i + 1 : i > index && i <= target ? i - 1 : i;
            item.style.translate = '0 ' + (i === index ? delta : centers[slot] - centers[i]) + 'px';
          });
          if (!final) frame = requestAnimationFrame(() => position());
        }
        const track = e => { if (e.pointerId === event.pointerId) y = e.clientY; };
        function finish(e) {
          if (e.pointerId !== event.pointerId) return;
          cancelAnimationFrame(frame);
          if (e.type === 'pointerup') { y = e.clientY; position(true); }
          handle.removeEventListener('pointermove', track);
          handle.removeEventListener('pointerup', finish);
          handle.removeEventListener('lostpointercapture', finish);
          row.classList.remove('dragging');
          rows.forEach(item => item.style.removeProperty('translate'));
          if (e.type === 'pointerup') moveTo(target);
        }
        handle.addEventListener('pointermove', track);
        handle.addEventListener('pointerup', finish);
        handle.addEventListener('lostpointercapture', finish);
        position();
      });
      const remove = action('×', t('Remove sort level'), () => {
        levels.splice(index, 1);
        update(Math.min(index, levels.length - 1));
      });
      remove.disabled = levels.length === 1;
      row.append(handle, String(index + 1), select, direction, remove);
      options.append(row);
    });
    const footer = document.createElement('div');
    footer.className = 'card-sort-actions';
    const add = button(t('Add level'), () => {
      const index = levels.at(-1).key === 'name' ? levels.length - 1 : levels.length;
      levels.splice(index, 0, { key: available[0], desc: false });
      update(index);
    }, 'card-tag sort-control');
    add.disabled = !available.length;
    footer.append(add, button(t('Apply'), () => {
      cardSorts.set(prefix, snapshot());
      updateTrigger();
      menu.hidePopover();
      render();
    }, 'action-add-save sort-apply'));
    options.append(footer);
  }
  updateTrigger();
  draw();
}

initializeCardSort('card', renderCardList);
initializeCardSort('deck-card', renderDeckCards);

initializeCardColumns('card');
initializeCardColumns('deck-card');
$('#card-search').addEventListener('input', renderCardList);
initializeCardFilters('card', ['Entity', 'Event', 'Patron', 'Terrain', 'Others'], renderCardList);
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || $('#cards-view').hidden) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  if ([...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.getClientRects().length)) return;
  const focusedControl = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="listbox"], .card-filters');
  if (focusedControl && focusedControl.id !== 'card-search') return;
  if (!$('#card-list').querySelector('[data-card-id]')) return;
  event.preventDefault();
  navigateCardList(event.key === 'ArrowDown' ? 1 : -1);
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || $('#decks-view').hidden || !state.deck) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  if ([...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.getClientRects().length)) return;
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="listbox"]')) return;
  if (!$('#deck-cards').querySelector('[data-card-id]')) return;
  event.preventDefault();
  navigateDeckCardList(event.key === 'ArrowDown' ? 1 : -1);
});
$('#deck-card-search').addEventListener('input', renderDeckCardSuggestions);
$('#deck-card-search').addEventListener('focus', renderDeckCardSuggestions);
$('#deck-card-search').addEventListener('click', renderDeckCardSuggestions);
document.addEventListener('click', event => {
  for (const [input, suggestions] of [
    ['#deck-card-search', '#deck-card-search-suggestions'],
  ]) {
    const searchInput = $(input);
    const suggestionList = $(suggestions);
    const scrollRail = suggestionList.parentElement.querySelector('.dropdown-scroll-rail');
    if (event.target !== searchInput && !suggestionList.contains(event.target) && !scrollRail?.contains(event.target)) {
      closeCardSearchSuggestions(searchInput, suggestionList);
    }
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  closeCardSearchSuggestions($('#deck-card-search'), $('#deck-card-search-suggestions'));
});
initializeCardFilters('deck-card', ['Entity', 'Event', 'Patron', 'Terrain', 'Others'], renderDeckCards);
$('#new-card').addEventListener('click', async () => {
  if (!requireAccount()) return;
  const create = $('#new-card');
  create.disabled = true;
  try {
    const names = new Set(state.cards.map(card => card.title.trim().toLocaleLowerCase()));
    let title = 'New Card';
    for (let suffix = 2; names.has(title.toLocaleLowerCase()); suffix++) title = `New Card ${suffix}`;
    const created = await api.createCard(state.user.id, {
      title, card_type: 'Entity', terrain: 'Symbiosis', testing_status: 'draft', effect: '',
      author: authorNames([state.user.id], state.user.id).join(', '), author_ids: [state.user.id],
    });
    await reloadCollections();
    $('#card-search').value = '';
    clearCardFilters('card');
    selectCard(state.cards.find(card => card.id === created.id) || created);
    scrollToCardRow(created.id);
    status(t('Card created. Select it to edit.'));
  } catch (cause) { status(cause.message, true); }
  finally { create.disabled = false; }
});
$('#close-mobile-editor').addEventListener('click', closeMobileEditor);
for (const [canvasId, buttonId, getCard] of [
  ['card-canvas', 'edit-card', () => state.card],
  ['deck-card-canvas', 'deck-edit-card', () => state.deckPreviewCard],
  ['deck-patron-canvas', 'patron-edit-card', () => patronCardByName(patronByName(state.deck?.patron_name)?.name)],
]) {
  const open = () => openCardEditor(getCard());
  const canvas = $(`#${canvasId}`);
  canvas.tabIndex = 0;
  canvas.addEventListener('click', open);
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  });
  $(`#${buttonId}`).addEventListener('click', open);
}
for (const id of ['card-edit-denied-backdrop', 'close-card-edit-denied', 'confirm-card-edit-denied']) {
  $(`#${id}`).addEventListener('click', closeCardEditDenied);
}
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#card-edit-denied-modal').hidden) closeCardEditDenied(); });
$('#card-field-cancel').addEventListener('click', () => {
  if (!savingCard) closeCardField();
});
const cardEditorDialog = $('#card-field-modal');
let pressedCardEditorBackdrop = false;
cardEditorDialog.addEventListener('pointerdown', event => {
  pressedCardEditorBackdrop = event.target === cardEditorDialog;
});
cardEditorDialog.addEventListener('click', event => {
  if (pressedCardEditorBackdrop && event.target === cardEditorDialog && !savingCard) closeCardField();
  pressedCardEditorBackdrop = false;
});
cardEditorDialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (!savingCard) closeCardField();
});
$('#close-deck-card-preview').addEventListener('click', closeDeckCardPreview);
$('#card-form').addEventListener('input', event => {
  if (['polish_name', 'polish_effect'].includes(event.target.name)) editedPolishFields.add(event.target.name);
  if (event.target.name === 'card_type') syncTerrain();
  if (event.target.name === 'terrain') syncCardTypeIcons();
  if (event.target.name === 'card-tag') renderSelectedCardTags();
  if (event.target.closest('#card-author-options')) {
    state.cardAuthorEdited = true;
    renderSelectedCardAuthors();
  }
  if (event.target.id === 'card-artwork') setEditCardArtwork(event.target.files[0]);
  renderEditCardPreview();
});
for (const [buttonId, getCard] of [
  ['add-to-deck', () => state.card],
  ['deck-add-to-deck', () => state.deckPreviewCard],
  ['patron-add-to-deck', () => patronCardByName(patronByName(state.deck?.patron_name)?.name)],
]) {
  $(`#${buttonId}`).addEventListener('click', () => openAddToDeckModal(getCard()));
}
$('#add-to-deck-backdrop').addEventListener('click', closeAddToDeckModal);
$('#close-add-to-deck').addEventListener('click', closeAddToDeckModal);
$('#cancel-add-to-deck').addEventListener('click', closeAddToDeckModal);
$('#confirm-add-to-deck').addEventListener('click', async () => {
  const card = addToDeckCard;
  const deck = state.decks.find(item => item.id === $('#add-to-deck-select').value && ownsDeck(item));
  if (!card || !deck || !state.user) return closeAddToDeckModal();
  const button = $('#confirm-add-to-deck');
  const stopLoading = setButtonLoading(button, 'Adding…');
  try {
    if (Array.isArray(card)) {
      const message = $('#selection-status');
      message.hidden = false;
      message.textContent = t('Adding…');
      try {
        const existing = new Map((await api.listDeckCards(deck.id)).map(entry => [entry.card_id, Number(entry.copies)]));
        const additions = card.filter(bulkEligible).map(item => ({
          card_id: item.id, copies: (existing.get(item.id) || 0) + 1,
        })).filter(item => item.copies <= 2);
        if (additions.length) {
          await api.addDeckSelection(state.user.id, deck, additions);
          invalidateDeckFilterContents(deck.id);
        }
        message.textContent = t`Added to ${deck.name}: ${additions.length}. Skipped at copy limit: ${card.length - additions.length}.`;
      } catch (error) {
        message.textContent = error.message;
        return;
      } finally {
        closeAddToDeckModal();
      }
      if (state.deck?.id === deck.id) {
        state.deckCards = await api.listDeckCards(deck.id);
        renderDeckCards();
      }
      return;
    }
    const deckCards = state.deck?.id === deck.id ? state.deckCards : await api.listDeckCards(deck.id);
    const copies = deckCards.find(item => item.card_id === card.id)?.copies || 0;
    if (copies >= 2) {
      closeAddToDeckModal();
      return status(t`${deck.name} already has two copies of ${localizedCardTitle(card)}.`);
    }
    await api.setDeckCard(state.user.id, deck, card.id, copies + 1);
    invalidateDeckFilterContents(deck.id);
    if (state.deck?.id === deck.id) {
      state.deckCards = await api.listDeckCards(deck.id);
      renderDeckCards();
    }
    closeAddToDeckModal();
  } catch (cause) {
    status(cause.message, true);
  } finally {
    stopLoading();
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#add-to-deck-modal').hidden) closeAddToDeckModal();
});
$('#download-png').addEventListener('click', async () => {
  try { await downloadCardPNG($('#card-canvas'), localizedCardTitle(state.card)); }
  catch (cause) { status(cause.message, true); }
});
for (const [buttonId, canvasId, getCard] of [
  ['deck-download-png', 'deck-card-canvas', () => state.deckPreviewCard],
  ['patron-download-png', 'deck-patron-canvas', () => patronCardByName(patronByName(state.deck?.patron_name)?.name)],
]) {
  $(`#${buttonId}`).addEventListener('click', async () => {
    const card = getCard();
    if (!card) return;
    try { await downloadCardPNG($(`#${canvasId}`), localizedCardTitle(card)); }
    catch (cause) { status(cause.message, true); }
  });
}
for (const [buttonId, getCard] of [
  ['deck-delete-card', () => state.deckPreviewCard],
  ['patron-delete-card', () => patronCardByName(patronByName(state.deck?.patron_name)?.name)],
]) {
  $(`#${buttonId}`).addEventListener('click', () => {
    const card = getCard();
    if (!canDeleteCard(card)) return;
    selectCard(card);
    $('#delete-card').click();
  });
}
$('#delete-card').addEventListener('click', async () => {
  const card = state.card;
  if (!canDeleteCard(card)) return;
  $('#delete-card-description').textContent = t`Delete “${localizedCardTitle(card)}”? This cannot be undone.`;
  $('#delete-card-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  $('#cancel-delete-card').focus();
});

const closeDeleteCardModal = () => {
  $('#delete-card-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
};

$('#delete-card-backdrop').addEventListener('click', closeDeleteCardModal);
$('#close-delete-card').addEventListener('click', closeDeleteCardModal);
$('#cancel-delete-card').addEventListener('click', closeDeleteCardModal);

$('#confirm-delete-card').addEventListener('click', async () => {
  const card = state.card;
  if (!canDeleteCard(card)) return closeDeleteCardModal();
  const artworkId = card.artwork_id;
  const deleteButton = $('#delete-card');
  const confirmButton = $('#confirm-delete-card');
  let deleted = false;
  deleteButton.disabled = true;
  confirmButton.disabled = true;
  try {
    if (card.patron) await saveSharedPatron(card.id, { deleted: true });
    else await api.deleteCard(state.user.id, card.id, state.isAdmin);
    deleted = true;
    if (!card.patron) state.cards = state.cards.filter(item => item.id !== card.id);
    if (state.deckPreviewCard?.id === card.id) void showDeckCardPreview(null);
    if (card.patron && patronByName(state.deck?.patron_name)?.name === card.patron.name) void renderDeckPatron(null);
    state.card = null;
    closeDeleteCardModal();
    renderCardList();
    selectCard(state.cards[0] || patronCards[0]);
    if (!card.patron) await reloadCollections();
    status(t('Card deleted.'));
  } catch (cause) {
    closeDeleteCardModal();
    status(cause.message, true);
  } finally {
    confirmButton.disabled = false;
    deleteButton.disabled = !canDeleteCard(state.card);
  }
  if (artworkId && deleted && !card.patron) {
    await api.deleteArtwork(artworkId).catch(error => console.error('Artwork cleanup failed', error));
  }
});

let savingCard = false;
async function saveCardForm() {
  const dialog = $('#card-field-modal');
  if (!dialog.open || savingCard || !requireCardEdit(state.card)) return;
  const editingCard = state.card;
  const userId = state.user.id;
  const form = $('#card-form');
  const modalStatus = $('#card-field-status');
  modalStatus.hidden = true;
  if (!form.elements.title.validity.valid) {
    showCardEditorLanguage('en');
    renderEditCardPreview();
  }
  if (!form.reportValidity()) return;
  const submitted = new FormData(form);
  if (submitted.getAll('card-tag').length > 12) {
    modalStatus.textContent = t('Choose up to 12 tags.');
    modalStatus.hidden = false;
    return;
  }
  savingCard = true;
  form.inert = true;
  $('#card-field-cancel').disabled = true;
  const stopModalLoading = setButtonLoading($('#card-field-save'), 'Saving…');
  let persistedCard = null;
  let cleanupWarning = '';
  try {
    const values = Object.fromEntries(submitted);
    if (values.effect === cardEffectLabel(editingCard.effect)) values.effect = editingCard.effect ?? '';
    else if (values.effect) values.effect = conciseTargets(phaseLabels(values.effect));
    delete values['card-tag'];
    delete values.polish_name;
    delete values.polish_effect;
    const translations = polishTranslationPatch(form.elements, editingCard);
    Object.assign(values, translations);
    values.card_type = form.elements.card_type.value;
    values.collector_number = editingCard.collector_number;
    values.tags = normalizeCardTags(submitted.getAll('card-tag'));
    if (editingCard.legacy_tags && JSON.stringify(values.tags) === JSON.stringify(cardTags(editingCard))) values.tags = [];
    const selectedAuthors = selectedAuthorIds($('#card-author-options'));
    values.author_ids = state.cardAuthorEdited ? selectedAuthors : (editingCard.author_ids || selectedAuthors);
    values.author = state.cardAuthorEdited ? authorNames(values.author_ids).join(', ') : (editingCard.author ?? authorNames(values.author_ids).join(', '));
    const sourceFile = form.querySelector('#card-artwork').files[0];
    const file = sourceFile ? await compressedArtwork(sourceFile) : null;
    const previousArtworkId = editingCard.artwork_id || null;
    let card;
    if (editingCard.patron) {
      if (!sharedPatronOverrides) throw new Error('Shared Patron storage is unavailable. Try again after the database migration.');
      const patronId = editingCard.id;
      const artwork = file ? await api.uploadArtwork(file) : null;
      const { title, terrain, effect, testing_status, online_status, tags, author_ids, author, card_set, collector_number } = values;
      card = await saveSharedPatron(patronId, {
        title, terrain, effect, testing_status, tags, author_ids, author, rules_revision: PATRON_RULES_REVISION,
        ...translations,
        ...(online_status === undefined ? {} : { online_status }),
        ...((card_set || collector_number || editingCard.card_set || editingCard.collector_number) ? {
          card_set: card_set || null, collector_number: collector_number || null,
        } : {}),
        ...(artwork ? { artwork_id: artwork.id } : {}),
      });
      if (artwork) artworkUrlCache.set(artwork.id, URL.createObjectURL(file));
    } else if (file) {
      const artwork = await api.uploadArtwork(file);
      try { card = await api.saveCard(userId, editingCard.id, { ...values, artwork_id: artwork.id }); }
      catch (cause) {
        await api.deleteArtwork(artwork.id).catch(error => console.error('New artwork cleanup failed', error));
        throw cause;
      }
      artworkUrlCache.set(artwork.id, URL.createObjectURL(file));
    } else {
      card = await api.saveCard(userId, editingCard.id, values);
    }
    persistedCard = card;
    if ([editingCard.title, localizedCardTitle(editingCard)].includes($('#card-search').value)) {
      $('#card-search').value = localizedCardTitle(card);
    }
    closeCardField();
    publishSavedCard(card);
    scrollToCardRow(card.id);
    if (file && !editingCard.patron && previousArtworkId && previousArtworkId !== card.artwork_id) {
      try { await api.deleteArtwork(previousArtworkId); }
      catch (cause) { cleanupWarning = cause.message; console.error('Old artwork cleanup failed', cause); }
    }
    status(cleanupWarning ? t`Card saved. ${cleanupWarning}` : t('Card saved.'), Boolean(cleanupWarning));
  } catch (cause) {
    if (persistedCard) {
      publishSavedCard(persistedCard);
    }
    status(cause.message, true);
    modalStatus.textContent = persistedCard
      ? t('Some changes were saved. Review the card before trying again.')
      : /permission denied for table (cards|patron_card_overrides)\b/i.test(cause.message)
        ? t('The database denied permission to save this card. Contact an administrator.')
        : t('Card could not be saved. Try again.');
    modalStatus.hidden = false;
  } finally {
    savingCard = false;
    form.inert = false;
    $('#card-field-cancel').disabled = false;
    stopModalLoading();
  }
}
$('#card-form').addEventListener('submit', event => { event.preventDefault(); void saveCardForm(); });

$('#new-deck').addEventListener('click', () => {
  if (requireAccount()) void createNewDeck().catch(cause => status(cause.message, true));
});
$('#back-to-decks').addEventListener('click', () => { void selectDeck(null); });
$('#download-all-cards').addEventListener('click', async () => {
  const deck = state.deck;
  if (!deck) return;
  const cards = state.deckCards.flatMap(entry => {
    const card = state.cards.find(item => item.id === entry.card_id);
    return card && entry.copies > 0 ? [{ card, copies: Number(entry.copies) }] : [];
  });
  const patron = patronCardByName(patronByName(deck.patron_name)?.name);
  if (patron) cards.unshift({ card: patron, copies: 1 });
  await exportCardSheets(cards, deck.name, $('#download-all-cards'), $('#deck-download-status'));
  renderDeckSummary();
});

$('#selection-pdf').addEventListener('click', async () => {
  const cards = [...checkedCards.values()].map(card => ({ card, copies: 1 }));
  await exportCardSheets(cards, t('Cards'), $('#selection-pdf'), $('#selection-status'));
});

async function exportCardSheets(cards, filename, button, message) {
  const total = cards.reduce((count, entry) => count + entry.copies, 0);
  if (!total || button.dataset.exporting) return;
  const stopLoading = setButtonLoading(button, 'Preparing…');
  button.dataset.exporting = 'true';
  message.hidden = false;
  try {
    const pdf = new CardSheetPDF();
    let rendered = 0;
    for (const { card, copies } of cards) {
      message.textContent = t`Rendering ${++rendered} of ${cards.length} card designs…`;
      const canvas = document.createElement('canvas');
      if (card.fullArtTerrain) {
        const image = new Image();
        image.src = card.fullArtUrl;
        await image.decode();
        drawFullArtCard(canvas, image, card.artFilter);
        await pdf.addCard(canvas, copies);
        continue;
      }
      let artworkUrl = '';
      if (card.artwork_id) {
        try { artworkUrl = await getArtworkUrl(card.artwork_id); }
        catch { /* Match the single-card preview's default artwork fallback. */ }
      }
      const result = await renderCard(canvas, { ...card, author: cardAuthorText(card) }, artworkUrl);
      if (result.clipped) throw new Error(t`${card.title} has text that does not fit on the card.`);
      await pdf.addCard(canvas, copies);
    }
    message.textContent = t`Preparing ${Math.ceil(total / 9)} print sheets…`;
    const documentBlob = pdf.toBlob();
    const name = String(filename || 'Deck').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '') || 'Deck';
    const url = URL.createObjectURL(documentBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sunrivals - ${name}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    message.textContent = t`Downloaded ${total} cards as PDF.`;
  } catch (cause) {
    message.textContent = cause.message || t('Could not download this deck.');
    status(message.textContent, true);
  } finally {
    delete button.dataset.exporting;
    stopLoading();
  }
}
$('#edit-deck').addEventListener('click', openDeckEdit);
$('#deck-edit-backdrop').addEventListener('click', closeDeckEdit);
$('#close-deck-edit').addEventListener('click', closeDeckEdit);
$('#cancel-deck-edit').addEventListener('click', closeDeckEdit);
$('#duplicate-deck').addEventListener('click', async () => {
  if (!state.user || !state.deck) return;
  const duplicate = $('#duplicate-deck'); duplicate.disabled = true;
  try {
    const deck = await api.duplicateDeck(state.user.id, state.deck, state.deckCards, nextDuplicateDeckName(state.deck));
    await reloadCollections();
    await selectDeck(state.decks.find(item => item.id === deck.id) || deck);
    status(t('Deck duplicated.'));
  } catch (cause) { status(cause.message, true); }
  finally { duplicate.disabled = !state.deck || !state.user; }
});
$('#delete-deck').addEventListener('click', () => {
  const deck = state.deck;
  if (!deck || !state.user || (!canEditDeck(deck) && !state.isAdmin)) return;
  $('#delete-deck-description').textContent = t`Delete “${deck.name}”? This cannot be undone.`;
  $('#delete-deck-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  $('#cancel-delete-deck').focus();
});
const closeDeleteDeckModal = () => {
  $('#delete-deck-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
};
$('#delete-deck-backdrop').addEventListener('click', closeDeleteDeckModal);
$('#close-delete-deck').addEventListener('click', closeDeleteDeckModal);
$('#cancel-delete-deck').addEventListener('click', closeDeleteDeckModal);
$('#confirm-delete-deck').addEventListener('click', async () => {
  const deck = state.deck;
  if (!deck || !state.user) return closeDeleteDeckModal();
  const button = $('#delete-deck');
  const confirmButton = $('#confirm-delete-deck');
  button.disabled = true;
  confirmButton.disabled = true;
  try {
    await api.deleteDeck(state.user.id, deck.id, state.isAdmin);
    state.deck = null;
    state.deckCards = [];
    state.decks = state.decks.filter(item => item.id !== deck.id);
    closeDeleteDeckModal();
    await selectDeck(null);
    if (state.profile) selectProfile(state.profiles.find(profile => profile.id === state.profile.id) || null);
    status(t('Deck deleted.'));
  } catch (cause) {
    closeDeleteDeckModal();
    status(cause.message, true);
  } finally {
    confirmButton.disabled = false;
    button.disabled = !state.deck || !state.user || (!canEditDeck(state.deck) && !state.isAdmin);
  }
});
$('#deck-patron-select').addEventListener('change', event => {
  void saveDeckHeader({ patron_name: event.target.value });
});
initializePickerMenu($('#deck-author-trigger'), $('#deck-author-menu'), $('#deck-author-trigger'));
$('#deck-cover').addEventListener('change', event => {
  const deckId = state.deck?.id;
  if (!canEditDeck(state.deck) || savingDeckEdit) return;
  const aspect = Number(getComputedStyle($('#deck-cover-button')).getPropertyValue('--deck-cover-aspect'));
  const isCurrent = () => state.deck?.id === deckId && canEditDeck(state.deck) && !savingDeckEdit;
  void openImageCrop(event.currentTarget, {
    cover: true,
    aspect,
    isCurrent,
    onSave: file => saveDeckHeader({}, { file }),
    onError: message => showDeckHeaderStatus(message, true),
  });
});
$('#deck-cover-button').addEventListener('click', () => $('#deck-cover').click());
$('#deck-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = event.currentTarget.elements.name.value.trim();
  if (name) {
    void saveDeckHeader({ name }, { rename: true });
  } else {
    const error = $('#deck-rename-status');
    error.textContent = t('Deck name is required.');
    error.hidden = false;
  }
});

const profileEditDialog = $('#profile-edit-dialog');
const favoritePreviewHome = $('#favorite-card-preview').parentElement;

$('#edit-profile').addEventListener('click', () => {
  const profile = state.profile;
  if (!state.user || profile?.id !== state.user.id || profileEditDialog.open) return;
  const form = $('#profile-form');
  form.elements.display_name.value = profile.display_name;
  form.elements.bio.value = profile.bio;
  populateFavoriteCards(form.elements.favorite_card_id, profile.favorite_card_id);
  const avatarButton = button('', () => $('#profile-avatar').click(), 'profile-avatar-edit');
  avatarButton.setAttribute('aria-label', t('Change profile photo'));
  avatarButton.append(avatarElement(profile));
  $('#profile-edit-avatar').replaceChildren(avatarButton);
  profileEditDialog.append($('#favorite-card-preview'));
  profileEditDialog.showModal();
});

$('#cancel-profile-edit').addEventListener('click', () => profileEditDialog.close());
profileEditDialog.addEventListener('close', () => {
  closeFavoriteCardPicker($('#profile-form .favorite-card-menu'));
  favoritePreviewHome.append($('#favorite-card-preview'));
  croppedProfileAvatar = null;
  $('#profile-avatar-selection').hidden = true;
  $('#profile-save-status').hidden = true;
});

$('#profile-form').addEventListener('submit', async event => {
  event.preventDefault();
  const submitButton = event.currentTarget.querySelector('button[type="submit"]');
  const stopLoading = setButtonLoading(submitButton, 'Saving…');
  let uploadedAvatar = null;
  try {
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const previousAvatarId = state.profile?.avatar_id || null;
    const sourceAvatar = croppedProfileAvatar;
    if (sourceAvatar) uploadedAvatar = await api.uploadArtwork(await compressedAvatar(sourceAvatar));
    values.avatar_id = uploadedAvatar?.id || previousAvatarId;
    const savedProfile = await api.saveProfile(state.user.id, values);
    state.profiles = state.profiles.map(profile => profile.id === savedProfile.id ? savedProfile : profile);
    const ownProfile = savedProfile;
    selectProfile(ownProfile);
    renderAccountButton(ownProfile);
    profileEditDialog.close();
    croppedProfileAvatar = null;
    $('#profile-avatar-selection').hidden = true;
    if (uploadedAvatar && previousAvatarId && previousAvatarId !== uploadedAvatar.id) await api.deleteArtwork(previousAvatarId).catch(console.error);
    $('#profile-save-status').hidden = true;
  } catch (cause) {
    if (uploadedAvatar) await api.deleteArtwork(uploadedAvatar.id).catch(console.error);
    showProfileSaveStatus(cause.message, true);
  } finally {
    stopLoading();
  }
});

const imageCropDialog = $('#profile-crop');
const imageCropForm = imageCropDialog.querySelector('form');
const imageCropCanvas = imageCropDialog.querySelector('canvas');
let imageCrop = null;
let imageCropRequest = 0;
let croppedProfileAvatar = null;

function drawImageCrop() {
  if (!imageCrop) return;
  const { image } = imageCrop;
  const { zoom, x, y } = imageCropForm.elements;
  const aspect = imageCropCanvas.width / imageCropCanvas.height;
  const width = Math.min(image.width, image.height * aspect) / zoom.valueAsNumber;
  const height = width / aspect;
  const left = (image.width - width) * x.valueAsNumber / 100;
  const top = (image.height - height) * y.valueAsNumber / 100;
  const context = imageCropCanvas.getContext('2d', { alpha: false });
  context.fillStyle = '#fffdf5';
  context.fillRect(0, 0, imageCropCanvas.width, imageCropCanvas.height);
  context.drawImage(image, left, top, width, height, 0, 0, imageCropCanvas.width, imageCropCanvas.height);
}

async function openImageCrop(input, { cover = false, aspect = 1, isCurrent, onSave, onError }) {
  const file = input.files?.[0];
  input.value = '';
  if (!file || imageCropDialog.open) return;
  const request = ++imageCropRequest;
  const canOpen = () => request === imageCropRequest && isCurrent();
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error(t('Choose an image that is 10 MB or smaller.'));
    const image = await decodeImage(file);
    if (!canOpen() || imageCropDialog.open) {
      image.close?.();
      return;
    }
    imageCrop = { image, canOpen, onSave, onError };
    const resolution = cover ? 760 : 256;
    imageCropCanvas.width = Math.max(1, Math.round(resolution * Math.min(aspect, 1)));
    imageCropCanvas.height = Math.max(1, Math.round(resolution / Math.max(aspect, 1)));
    imageCropDialog.classList.toggle('is-cover-crop', cover);
    $('#profile-crop-title').textContent = cover ? t('Crop deck cover') : t('Crop profile photo');
    imageCropForm.reset();
    drawImageCrop();
    imageCropDialog.showModal();
  } catch (cause) {
    if (canOpen()) onError(cause.message);
  }
}

$('#profile-avatar').addEventListener('change', event => {
  const profileId = state.user?.id;
  void openImageCrop(event.currentTarget, {
    isCurrent: () => Boolean(profileId && profileEditDialog.open && state.user?.id === profileId && state.profile?.id === profileId),
    onSave: file => {
      croppedProfileAvatar = file;
      const selection = $('#profile-avatar-selection');
      selection.textContent = t('Photo cropped. Select Save profile to apply.');
      selection.hidden = false;
    },
    onError: message => showProfileSaveStatus(message, true),
  });
});

imageCropForm.addEventListener('input', drawImageCrop);
imageCropForm.addEventListener('submit', event => {
  if (event.submitter?.value !== 'save') return;
  event.preventDefault();
  const crop = imageCrop;
  if (!crop) return;
  imageCropCanvas.toBlob(blob => {
    if (imageCrop !== crop || !imageCropDialog.open || !crop.canOpen()) return;
    if (!blob) {
      imageCropDialog.close();
      crop.onError('Image could not be cropped.');
      return;
    }
    imageCropDialog.close();
    void crop.onSave(new File([blob], 'cropped-image.png', { type: 'image/png' }));
  }, 'image/png');
});

imageCropDialog.addEventListener('close', () => {
  imageCrop?.image.close?.();
  imageCrop = null;
});

$('#profile-form').addEventListener('input', () => {
  $('#profile-save-status').hidden = true;
  clearTimeout(profileSaveStatusTimer);
});

const closeDeleteAccountModal = () => {
  $('#delete-account-modal').hidden = true;
  document.body.classList.remove('auth-modal-open');
};

const openDeleteAccountModal = () => {
  $('#delete-account-modal').hidden = false;
  document.body.classList.add('auth-modal-open');
  $('#cancel-delete-account').focus();
};

$('#delete-account').addEventListener('click', () => {
  if (!state.user) return;
  profileEditDialog.close();
  openDeleteAccountModal();
});

$('#delete-account-backdrop').addEventListener('click', closeDeleteAccountModal);
$('#close-delete-account').addEventListener('click', closeDeleteAccountModal);
$('#cancel-delete-account').addEventListener('click', closeDeleteAccountModal);

$('#confirm-delete-account').addEventListener('click', async () => {
  if (!state.user) return;
  const button = $('#delete-account');
  const confirmButton = $('#confirm-delete-account');
  closeDeleteAccountModal();
  button.disabled = true;
  confirmButton.disabled = true;
  try {
    const { error } = await client.rpc('delete_current_user');
    if (error) throw new Error(error.message || t('Could not delete the account.'));
    try { localStorage.removeItem(pendingAvatarKey(state.user.email)); } catch {}
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
    await loadPublicWorkspace();
  } catch (cause) {
    showProfileSaveStatus(cause.message || 'Could not delete the account.', true);
    button.disabled = false;
    confirmButton.disabled = false;
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#delete-account-modal').hidden) closeDeleteAccountModal();
  if (event.key === 'Escape' && !$('#delete-card-modal').hidden) closeDeleteCardModal();
  if (event.key === 'Escape' && !$('#delete-deck-modal').hidden) closeDeleteDeckModal();
});

function initArtDecoScrollbars() {
  for (const element of document.querySelectorAll('.item-list, .deck-cards, .about-content, .edition-scroll, .card-search-suggestions, .favorite-card-menu, .patron-picker-menu, .play-archive-browser-list, .filter-menu-options, #cards-view .card-preview-shell')) {
    const dropdown = element.matches('.card-search-suggestions, .favorite-card-menu, .patron-picker-menu');
    const existingWrapper = dropdown ? element.parentElement : (element.parentElement?.classList.contains('art-scroll-wrap') ? element.parentElement : null);
    if (existingWrapper && element.dataset.artScrollReady === 'true') continue;
    const wrapper = existingWrapper || document.createElement('div');
    if (!existingWrapper) {
      wrapper.className = 'art-scroll-wrap';
      element.parentNode.insertBefore(wrapper, element);
      wrapper.append(element);
    }
    const rail = dropdown ? document.createElement('div') : (existingWrapper?.querySelector('.art-scroll-rail') || document.createElement('div'));
    rail.className = 'art-scroll-rail';
    if (dropdown) rail.classList.add('dropdown-scroll-rail');
    rail.setAttribute('aria-hidden', 'true');
    const thumb = dropdown ? document.createElement('button') : (existingWrapper?.querySelector('.art-scroll-thumb') || document.createElement('button'));
    thumb.className = 'art-scroll-thumb';
    thumb.type = 'button';
    thumb.tabIndex = -1;
    if (!thumb.parentElement) rail.append(thumb);
    if (!rail.parentElement) wrapper.append(rail);
    element.dataset.artScrollReady = 'true';
    const update = () => {
      const maxScroll = element.scrollHeight - element.clientHeight;
      if (dropdown) {
        rail.style.top = `${element.offsetTop + 4}px`;
        rail.style.height = `${Math.max(0, element.clientHeight - 8)}px`;
      }
      rail.style.display = !element.hidden && maxScroll > 0 ? '' : 'none';
      const railHeight = rail.clientHeight;
      const thumbHeight = Math.min(railHeight, 44);
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.display = maxScroll > 0 ? '' : 'none';
      thumb.style.transform = `translateY(${maxScroll > 0 ? (element.scrollTop / maxScroll) * (railHeight - thumbHeight) : 0}px)`;
    };
    element.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(element);
    new ResizeObserver(update).observe(wrapper);
    new MutationObserver(update).observe(element, { childList: true, subtree: true, attributes: dropdown, attributeFilter: dropdown ? ['hidden'] : undefined });
    thumb.addEventListener('pointerdown', event => {
      event.preventDefault();
      thumb.setPointerCapture(event.pointerId);
      const startY = event.clientY;
      const startScroll = element.scrollTop;
      const move = moveEvent => {
        const maxScroll = element.scrollHeight - element.clientHeight;
        const travel = rail.clientHeight - thumb.offsetHeight;
        if (maxScroll > 0 && travel > 0) element.scrollTop = startScroll + (moveEvent.clientY - startY) * maxScroll / travel;
      };
      thumb.addEventListener('pointermove', move);
      thumb.addEventListener('pointerup', () => thumb.removeEventListener('pointermove', move), { once: true });
    });
    update();
    requestAnimationFrame(update);
    requestAnimationFrame(() => requestAnimationFrame(update));
  }
}

function alignDeckSummaryWithPreviews() {
  const toolbar = $('#decks-view .deck-detail-toolbar');
  const summary = toolbar.querySelector('#deck-summary');
  const topbar = toolbar.querySelector('.deck-detail-topbar');
  const controls = topbar.querySelector('.deck-detail-controls');
  const identity = topbar.querySelector('.deck-detail-identity');
  const layout = $('#decks-view .deck-card-layout');
  const filters = layout.querySelector('.deck-card-filters-row');
  const search = $('#deck-card-search');
  const patronField = toolbar.querySelector('.deck-patron-field');
  const previews = ['.deck-card-preview-shell', '.deck-patron-preview-shell'].map(selector =>
    [...$(selector).querySelectorAll('.card-terrain-aura, .deck-empty-preview')]
  );
  const observer = new ResizeObserver(() => {
    const searchBox = search.getBoundingClientRect();
    const patronBox = patronField.getBoundingClientRect();
    if (searchBox.width && patronBox.width) {
      const width = searchBox.right - patronBox.left;
      if (width > 0) toolbar.style.setProperty('--deck-patron-width', width + 'px');
      else toolbar.style.removeProperty('--deck-patron-width');
    }
    const [leftCard, rightCard] = previews.map(elements =>
      elements.map(element => element.getBoundingClientRect()).find(rect => rect.width > 0)
    );
    if (!leftCard || !rightCard) return;
    const toolbarRight = toolbar.getBoundingClientRect().right;
    const searchMargin = Number.parseFloat(getComputedStyle(filters).marginTop) || 0;
    const summaryTop = summary.getBoundingClientRect().top;
    const minSearchTop = identity.getBoundingClientRect().bottom + searchMargin;
    const tableTopOffset = Math.max(0, layout.getBoundingClientRect().top + searchMargin - Math.max(summaryTop, minSearchTop));
    const statusVisible = toolbar.querySelector(':is(#deck-header-status, #deck-download-status):not([hidden])');
    const spareHeight = topbar.getBoundingClientRect().bottom - controls.getBoundingClientRect().bottom;
    const lift = statusVisible ? 0 : Math.max(0, spareHeight - 4);
    toolbar.style.setProperty('--deck-summary-lift', lift + 'px');
    toolbar.style.setProperty('--deck-preview-span', (rightCard.right - leftCard.left) + 'px');
    toolbar.style.setProperty('--deck-preview-right-inset', (toolbarRight - rightCard.right) + 'px');
    layout.style.setProperty('--deck-table-top-offset', tableTopOffset + 'px');
  });
  for (const element of [toolbar, topbar, controls, summary, layout, search, patronField, ...previews.flat()]) observer.observe(element);
}

for (const trigger of document.querySelectorAll('.card-field-pickers > [popovertarget]')) {
  initializePickerMenu(trigger, trigger.popoverTargetElement, trigger.parentElement);
}
import { setupGlossary } from './glossary.mjs?v=vestige-1';

function initRules() {
  const details = $('#rules-details');
  const sections = [...details.querySelectorAll(':scope > .guide-section')];
  const headings = sections.map(section => section.querySelector('h2'));
  const list = $('#rules-view .item-list');
  const picker = $('#rules-set');
  function showSet() {
    for (const block of details.querySelectorAll('[data-rules-set]')) {
      block.hidden = block.dataset.rulesSet !== picker.value;
    }
  }
  showSet();
  picker.addEventListener('change', () => {
    showSet();
    list.firstElementChild.click();
    list.scrollTop = 0;
  });
  initReferenceList(list, details, headings, index => {
    sections.forEach((section, i) => { section.hidden = i !== index; });
  });
}

function initReferenceList(list, panel, entries, showEntry) {
  function select(index) {
    const row = list.children[index];
    for (const button of list.children) {
      button.classList.toggle('selected', button === row);
      button.setAttribute('aria-pressed', String(button === row));
      button.tabIndex = button === row ? 0 : -1;
    }
    showEntry(index);
    panel.scrollTop = 0;
  }
  entries.forEach((term, index) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'card-list-item';
    row.textContent = term.textContent;
    row.setAttribute('aria-controls', panel.id);
    row.addEventListener('click', () => select(index));
    row.addEventListener('keydown', event => {
      const last = entries.length - 1;
      const next = { ArrowUp: Math.max(0, index - 1), ArrowDown: Math.min(last, index + 1), Home: 0, End: last }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      list.children[next].focus();
    });
    list.append(row);
  });
  select(0);
}

initRules();
setupGlossary(language, initReferenceList);
initArtDecoScrollbars();
alignDeckSummaryWithPreviews();
new ResizeObserver(fitDeckTitle).observe($('.deck-detail-name-row'));
void document.fonts.ready.then(fitDeckTitle);

client.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') void loadPublicWorkspace();
  if (event === 'PASSWORD_RECOVERY') {
    recoveryPending = true;
    if (authReady) showNewPassword();
  }
});
$('#tabs').hidden = false;
showTab(requestedTab(), { updateUrl: false });

const { data: { session }, error } = await client.auth.getSession();
if (error) status(error.message, true);
else if (session) await loadWorkspace();
else await loadPublicWorkspace();
authReady = true;
if (recoveryPending && session) showNewPassword();
