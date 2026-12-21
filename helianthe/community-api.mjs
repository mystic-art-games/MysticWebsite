import { t } from './i18n.mjs?v=1';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.mjs';
import { normalizeCardTags, seedTagsForCard } from './card-tags.mjs?v=aurelia-tags-1';

const TERRAINS = new Set(['Symbiosis', 'Flow', 'Verdant', 'Radiance']);
const CARD_TYPES = new Set(['Entity', 'Event', 'Patron']);
const TESTING_STATUSES = new Set(['draft', 'ready']);
const PREVIOUS_VERDANT_NAME = ['Ever', 'green'].join('');

function result(response) {
  if (response.error) throw new Error(response.error.message || t('The request failed.'));
  return response.data;
}

function text(value, maxLength) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function normalizeCardTerrain(card) {
  if (card?.terrain !== PREVIOUS_VERDANT_NAME) return card;
  return {
    ...card,
    terrain: 'Verdant',
    effect: typeof card.effect === 'string' ? card.effect.replaceAll(PREVIOUS_VERDANT_NAME, 'Verdant') : card.effect,
  };
}

export function resolveLegacyCardAuthors(cards, profiles) {
  const profileIdsByName = new Map(
    profiles.map(profile => [String(profile.display_name || '').trim().toLocaleLowerCase(), profile.id]),
  );
  return cards.map(card => {
    if (!card.legacy_author_ids) return card;
    const authorIds = String(card.author || '')
      .split(',')
      .map(name => profileIdsByName.get(name.trim().toLocaleLowerCase()))
      .filter(Boolean);
    return {
      ...card,
      author_ids: [...new Set(authorIds.length ? authorIds : [card.owner_id].filter(Boolean))],
    };
  });
}

async function writeCardWithLegacyFallback(write, input) {
  let values = input;
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await write(values);
    if (!response.error) return response;
    const message = response.error.message || '';
    if (/\b(card_set|collector_number)\b/i.test(message) && Object.hasOwn(values, 'card_set')) {
      if (values.card_set || values.collector_number) throw new Error('Apply the card sets database migration before saving set details.');
      const { card_set, collector_number, ...legacyValues } = values;
      values = legacyValues;
    } else if (/\bonline_status\b/i.test(message) && Object.hasOwn(values, 'online_status')) {
      if (values.online_status === 'done') throw new Error('Apply the database migration for the Online field before marking the card Done.');
      const { online_status, ...legacyValues } = values;
      values = legacyValues;
    } else if (/author_ids/i.test(message) && Object.hasOwn(values, 'author_ids')) {
      const { author_ids, ...legacyValues } = values;
      values = legacyValues;
    } else if (/testing_status/i.test(message) && Object.hasOwn(values, 'testing_status')) {
      if (values.testing_status === 'ready') throw new Error('Apply the card testing status database migration before marking cards ready.');
      const { testing_status, ...legacyValues } = values;
      values = legacyValues;
    } else if (/\btags\b/i.test(message) && Object.hasOwn(values, 'tags')) {
      if (values.tags.length) throw new Error('Apply the card tags database migration before saving card tags.');
      const { tags, ...legacyValues } = values;
      values = legacyValues;
    } else if (/cards_terrain_check/i.test(message) && values.terrain === 'Verdant') {
      values = { ...values, terrain: PREVIOUS_VERDANT_NAME };
    } else return response;
  }
  return write(values);
}

async function writeDeckWithLegacyFallback(write, input) {
  let values = input;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await write(values);
    if (!response.error) return response;
    const message = response.error.message || '';
    if (/cover_artwork_id/i.test(message) && Object.hasOwn(values, 'cover_artwork_id')) {
      if (values.cover_artwork_id) throw new Error('Deck covers are not enabled in the database yet. Apply the deck cover migration, then try again.');
      const { cover_artwork_id, ...legacyValues } = values;
      values = legacyValues;
    } else if (/\bonline_status\b/i.test(message) && Object.hasOwn(values, 'online_status')) {
      if (values.online_status === 'done') throw new Error('Apply the database migration for the Online field before marking the card Done.');
      const { online_status, ...legacyValues } = values;
      values = legacyValues;
    } else if (/author_ids/i.test(message) && Object.hasOwn(values, 'author_ids')) {
      const { author_ids, ...legacyValues } = values;
      values = legacyValues;
    } else return response;
  }
  return write(values);
}

export function cardInput(form) {
  const title = text(form.title, 200);
  const card_type = text(form.card_type, 20);
  const terrain = text(form.terrain, 20) || null;
  const testing_status = text(form.testing_status || 'draft', 20);
  if (!title) throw new Error(t('Card title is required.'));
  if (!CARD_TYPES.has(card_type)) throw new Error(t('Choose Entity, Event, or Patron.'));
  if ((card_type === 'Entity' || card_type === 'Patron') && !terrain) throw new Error(t`Choose a Faction for the ${card_type}.`);
  if (terrain && !TERRAINS.has(terrain)) throw new Error(t('Unknown Faction.'));
  if (!TESTING_STATUSES.has(testing_status)) throw new Error(t('Choose Needs Balancing or Balanced.'));
  const onlineStatus = form.online_status;
  if (onlineStatus !== undefined && onlineStatus !== 'todo' && onlineStatus !== 'done') throw new Error(t('Choose To Do or Done.'));
  const tags = normalizeCardTags(form.tags);
  return {
    title, card_type, terrain, testing_status, tags,
    ...(onlineStatus === undefined ? {} : { online_status: onlineStatus }),
    card_set: form.card_set || null,
    collector_number: form.collector_number || null,
    effect: text(form.effect, 6000),
    ...(form.polish_name === undefined ? {} : { polish_name: text(form.polish_name, 200) }),
    ...(form.polish_effect === undefined ? {} : {
      polish_effect: form.polish_effect === null ? null : text(form.polish_effect, 6000),
      polish_effect_source: form.polish_effect === null ? null : text(form.polish_effect_source, 6000),
    }),
    author: text(form.author, 500),
    author_ids: Array.isArray(form.author_ids) ? form.author_ids : [],
  };
}

export function deckInput(form) {
  const name = text(form.name, 100);
  if (!name) throw new Error(t('Deck name is required.'));
  return { name, patron_name: text(form.patron_name, 200), is_public: true, author_ids: Array.isArray(form.author_ids) ? form.author_ids : [], cover_artwork_id: text(form.cover_artwork_id, 36) || null };
}

export function createCommunityApi(client) {
  return {
    async currentUser() {
      const { data, error } = await client.auth.getUser();
      if (error) throw new Error(error.message);
      return data.user;
    },

    async ensureProfile(user) {
      if (!user?.id) throw new Error(t('Sign in first.'));
      let existing;
      try {
        existing = result(await client.from('profiles').select('id,display_name,bio,favorite_card_id,avatar_id').eq('id', user.id).maybeSingle());
      } catch {
        try {
          existing = result(await client.from('profiles').select('id,display_name,bio,favorite_card_id').eq('id', user.id).maybeSingle());
        } catch {
          existing = result(await client.from('profiles').select('id,display_name,bio').eq('id', user.id).maybeSingle());
        }
      }
      if (existing) return existing;
      const metadata = user.user_metadata || {};
      const displayName = text(metadata.display_name, 60) || `Player ${user.id.slice(0, 6)}`;
      const row = { id: user.id, display_name: displayName, bio: text(metadata.bio, 500), favorite_card_id: text(metadata.favorite_card_id, 36) || null };
      let response = await client.from('profiles').insert(row).select('id,display_name,bio,favorite_card_id,avatar_id').single();
      if (response.error && /favorite_card_id/i.test(response.error.message || '')) {
        response = await client.from('profiles').insert({ id: row.id, display_name: row.display_name, bio: row.bio }).select('id,display_name,bio').single();
      }
      if (response.error?.code === '23505') return result(await client.from('profiles').select('id,display_name,bio').eq('id', user.id).single());
      return result(response);
    },

    async publishOwnedDecks(userId) {
      if (!userId) throw new Error(t('Sign in first.'));
      return result(await client.from('decks').update({ is_public: true }).eq('owner_id', userId).eq('is_public', false).select('id'));
    },

    async listProfiles() {
      try {
        return result(await client.from('profiles').select('id,display_name,bio,favorite_card_id,avatar_id,created_at').order('created_at', { ascending: true }));
      } catch {
        try {
          const profiles = result(await client.from('profiles').select('id,display_name,bio,favorite_card_id,created_at').order('created_at', { ascending: true }));
          return profiles.map(profile => ({ ...profile, avatar_id: null }));
        } catch {
          const profiles = result(await client.from('profiles').select('id,display_name,bio,created_at').order('created_at', { ascending: true }));
          return profiles.map(profile => ({ ...profile, favorite_card_id: null, avatar_id: null }));
        }
      }
    },

    async listIdeas() {
      return result(await client.from('ideas').select('id,author_id,author_name,title,body,created_at').order('created_at', { ascending: true }));
    },

    async createIdea(userId, values) {
      if (!userId) throw new Error(t('Sign in to post an idea.'));
      const title = text(values.title, 120);
      const body = text(values.body, 1500);
      if (title.length < 3 || body.length < 3) throw new Error(t('Add a title and a short description.'));
      const author_name = text(values.author_name, 60) || 'Player';
      return result(await client.from('ideas').insert({ author_id: userId, author_name, title, body }).select('id,author_id,author_name,title,body,created_at').single());
    },

    async saveProfile(userId, values) {
      if (!userId) throw new Error(t('Sign in first.'));
      const displayName = text(values.display_name, 60);
      if (displayName.length < 2) throw new Error(t('Display name must contain at least 2 characters.'));
      const patch = { display_name: displayName, bio: text(values.bio, 500), favorite_card_id: text(values.favorite_card_id, 36) || null, avatar_id: text(values.avatar_id, 36) || null, updated_at: new Date().toISOString() };
      return result(await client.from('profiles').update(patch).eq('id', userId).select('id,display_name,bio,favorite_card_id,avatar_id').single());
    },

    async listCards() {
      const columns = ['id', 'owner_id', 'source_path', 'title', 'polish_name', 'polish_effect', 'polish_effect_source', 'card_type', 'terrain', 'effect', 'author', 'author_ids', 'artwork_id', 'legacy_image_ref', 'testing_status', 'online_status', 'rarity', 'tags', 'card_set', 'collector_number', 'updated_at'];
      for (;;) {
        const response = await client.from('cards').select(columns.join(',')).order('title', { ascending: true });
        if (!response.error) return result(response).map(card => normalizeCardTerrain({
          tags: columns.includes('tags') ? card.tags : seedTagsForCard(card.title, card.id),
          testing_status: 'draft', author_ids: [], ...card,
          legacy_author_ids: !columns.includes('author_ids'),
          legacy_tags: !columns.includes('tags'),
        }));
        const missing = ['tags', 'testing_status', 'online_status', 'author_ids', 'card_set', 'collector_number', 'polish_effect', 'polish_effect_source'].find(column => columns.includes(column) && new RegExp(`\\b${column}\\b`, 'i').test(response.error.message || ''));
        if (!missing) throw new Error(response.error.message || t('Could not load cards.'));
        columns.splice(columns.indexOf(missing), 1);
      }
    },

    async listPatronOverrides() {
      const response = await client.from('patron_card_overrides').select();
      if (['PGRST205', '42P01'].includes(response.error?.code)) return null;
      return result(response);
    },

    async savePatronOverride(patronId, patch) {
      const update = () => client.from('patron_card_overrides').update(patch).eq('patron_id', patronId).select().maybeSingle();
      const saved = result(await update());
      if (saved) return saved;
      const inserted = await client.from('patron_card_overrides').insert({ ...patch, patron_id: patronId }).select().single();
      if (inserted.error?.code === '23505') {
        const concurrent = result(await update());
        if (concurrent) return concurrent;
        throw new Error(t('Only a Patron author or designated administrator can edit this card.'));
      }
      return result(inserted);
    },

    async importPatronOverrides(rows) {
      return result(await client.from('patron_card_overrides')
        .upsert(rows, { onConflict: 'patron_id', ignoreDuplicates: true, defaultToNull: false }).select());
    },

    async createCard(userId, values) {
      if (!userId) throw new Error(t('Sign in first.'));
      const row = { ...cardInput(values), owner_id: userId };
      const response = await writeCardWithLegacyFallback(
        candidate => client.from('cards').insert(candidate).select().single(), row,
      );
      return normalizeCardTerrain(result(response));
    },

    async saveCard(userId, cardId, values) {
      if (!userId || !cardId) throw new Error(t('Select your own card.'));
      const patch = { ...cardInput(values), updated_at: new Date().toISOString() };
      if (values.artwork_id !== undefined) patch.artwork_id = values.artwork_id || null;
      const update = valuesToSave => client.from('cards').update(valuesToSave).eq('id', cardId).select();
      const response = await writeCardWithLegacyFallback(update, patch);
      const rows = result(response);
      if (!rows?.length) throw new Error(t('Only a card author or designated administrator can edit this card.'));
      return normalizeCardTerrain(rows[0]);
    },

    async saveCardStatus(userId, cardId, testingStatus) {
      if (!userId || !cardId) throw new Error(t('Select your own card.'));
      if (!TESTING_STATUSES.has(testingStatus)) throw new Error(t('Choose Needs Balancing or Balanced.'));
      const response = await client.from('cards').update({ testing_status: testingStatus, updated_at: new Date().toISOString() }).eq('id', cardId).select();
      const rows = result(response);
      if (!rows?.length) throw new Error(t('Only a card author or designated administrator can edit this card.'));
      return normalizeCardTerrain(rows[0]);
    },

    async saveCardOnlineStatus(userId, cardId, onlineStatus) {
      if (!userId || !cardId) throw new Error(t('Select your own card.'));
      if (onlineStatus !== 'todo' && onlineStatus !== 'done') throw new Error(t('Choose To Do or Done.'));
      const rows = result(await client.from('cards')
        .update({ online_status: onlineStatus, updated_at: new Date().toISOString() })
        .eq('id', cardId).select());
      if (!rows?.length) throw new Error(t('Only a card author or designated administrator can edit this card.'));
      return normalizeCardTerrain(rows[0]);
    },

    async saveCardRarity(userId, cardId, rarity) {
      if (!userId || !cardId) throw new Error(t('Select your own card.'));
      const rows = result(await client.from('cards')
        .update({ rarity: rarity || null, updated_at: new Date().toISOString() })
        .eq('id', cardId).select());
      if (!rows?.length) throw new Error(t('Only a card author or designated administrator can edit this card.'));
      return normalizeCardTerrain(rows[0]);
    },

    async saveCardSet(userId, cardId, cardSet) {
      if (!userId || !cardId) throw new Error(t('Select your own card.'));
      const { data, error } = await client.from('cards')
        .update({ card_set: cardSet || null, updated_at: new Date().toISOString() })
        .eq('id', cardId).select();
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error(t('Only a card author or designated administrator can edit this card.'));
      return normalizeCardTerrain(data[0]);
    },

    async deleteCard(userId, cardId, isAdmin = false) {
      if (!userId || !cardId) throw new Error(t('Select a card first.'));
      let query = client.from('cards').delete().eq('id', cardId);
      if (!isAdmin) query = query.eq('owner_id', userId);
      const response = await query.select('id');
      const rows = result(response);
      if (!rows?.length) throw new Error(t('Only the card creator or designated administrator can delete this card.'));
      return rows[0];
    },

    async listDecks() {
      try {
        return result(await client.from('decks').select('id,owner_id,name,patron_name,author_ids,cover_artwork_id,is_public,created_at,updated_at').order('created_at', { ascending: false }));
      } catch {
        try {
          const decks = result(await client.from('decks').select('id,owner_id,name,patron_name,author_ids,is_public,created_at,updated_at').order('created_at', { ascending: false }));
          let covers = [];
          try {
            covers = result(await client.from('decks').select('id,cover_artwork_id'));
          } catch { /* Keep legacy deck listing available when the cover column is unavailable. */ }
          const coverByDeckId = new Map(covers.map(deck => [deck.id, deck.cover_artwork_id || null]));
          return decks.map(deck => ({ ...deck, cover_artwork_id: coverByDeckId.get(deck.id) || null }));
        } catch {
          try {
            const decks = result(await client.from('decks').select('id,owner_id,name,patron_name,cover_artwork_id,is_public,created_at,updated_at').order('created_at', { ascending: false }));
            return decks.map(deck => ({ ...deck, author_ids: deck.owner_id ? [deck.owner_id] : [] }));
          } catch {
            const decks = result(await client.from('decks').select('id,owner_id,name,patron_name,is_public,created_at,updated_at').order('created_at', { ascending: false }));
            return decks.map(deck => ({ ...deck, author_ids: deck.owner_id ? [deck.owner_id] : [], cover_artwork_id: null }));
          }
        }
      }
    },

    async createDeck(userId, values) {
      if (!userId) throw new Error(t('Sign in first.'));
      const row = { ...deckInput(values), owner_id: userId, is_public: true };
      return result(await writeDeckWithLegacyFallback(
        candidate => client.from('decks').insert(candidate).select().single(), row,
      ));
    },

    async saveDeck(userId, deckId, values, isAdmin = false) {
      if (!userId || !deckId) throw new Error(t('Select a deck first.'));
      const patch = { ...deckInput(values), updated_at: new Date().toISOString() };
      const rows = result(await writeDeckWithLegacyFallback(
        valuesToSave => {
          let query = client.from('decks').update(valuesToSave).eq('id', deckId);
          if (!isAdmin) query = query.eq('owner_id', userId);
          return query.select();
        }, patch,
      ));
      if (!rows?.length) throw new Error(t('Only the deck owner or designated administrator can edit this deck.'));
      return rows[0];
    },

    async saveDeckAuthors(userId, deckId, authorIds, isAdmin = false) {
      if (!userId || !deckId) throw new Error(t('Select a deck first.'));
      let query = client.from('decks').update({ author_ids: authorIds, updated_at: new Date().toISOString() }).eq('id', deckId);
      if (!isAdmin) query = query.eq('owner_id', userId);
      const rows = result(await query.select());
      if (!rows?.length) throw new Error(t('Only the deck owner or designated administrator can change the author.'));
      return rows[0];
    },

    async duplicateDeck(userId, deck, cards, name = `${deck.name} 2`) {
      if (!userId || !deck?.id) throw new Error(t('Select a deck to duplicate.'));
      const copy = await this.createDeck(userId, {
        name: String(name).slice(0, 100),
        patron_name: deck.patron_name,
        author_ids: [userId],
      });
      if (!cards?.length) return copy;
      const rows = cards.map(card => ({ deck_id: copy.id, card_id: card.card_id, copies: card.copies }));
      try {
        result(await client.from('deck_cards').insert(rows));
      } catch (error) {
        await client.from('decks').delete().eq('id', copy.id).eq('owner_id', userId);
        throw error;
      }
      return copy;
    },

    async deleteDeck(userId, deckId, isAdmin = false) {
      if (!userId || !deckId) throw new Error(t('Select your own deck.'));
      let query = client.from('decks').delete().eq('id', deckId);
      if (!isAdmin) query = query.eq('owner_id', userId);
      result(await query);
    },

    async listDeckCards(deckId) {
      if (!deckId) return [];
      return result(await client.from('deck_cards').select('card_id,copies').eq('deck_id', deckId));
    },

    async addDeckSelection(userId, deck, entries, isAdmin = false) {
      if (!userId || (deck?.owner_id !== userId && !isAdmin)) throw new Error(t('Only the deck owner or designated administrator can change its cards.'));
      const rows = entries.map(({ card_id, copies }) => {
        if (!card_id || ![1, 2].includes(copies)) throw new Error(t('Copies must be between 0 and 3.'));
        return { deck_id: deck.id, card_id, copies };
      });
      return result(await client.from('deck_cards').upsert(rows, { onConflict: 'deck_id,card_id' }).select());
    },

    async setDeckCard(userId, deck, cardId, copies, isAdmin = false) {
      if (!userId || (deck?.owner_id !== userId && !isAdmin)) throw new Error(t('Only the deck owner or designated administrator can change its cards.'));
      if (!cardId || !Number.isInteger(copies) || copies < 0 || copies > 3) throw new Error(t('Copies must be between 0 and 3.'));
      if (copies === 0) return result(await client.from('deck_cards').delete().eq('deck_id', deck.id).eq('card_id', cardId).select());
      return result(await client.from('deck_cards').upsert({ deck_id: deck.id, card_id: cardId, copies }, { onConflict: 'deck_id,card_id' }).select());
    },

    async uploadArtwork(file) {
      if (!file || file.size > 5 * 1024 * 1024) throw new Error(t('Artwork must be 5 MB or smaller.'));
      const { data: { session }, error } = await client.auth.getSession();
      if (error || !session) throw new Error(t('Sign in to upload artwork.'));
      const response = await fetch(`${SUPABASE_URL}/functions/v1/card-art`, {
        method: 'POST',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}`, 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || t`Artwork upload failed (HTTP ${response.status}).`);
      if (!payload.artwork?.id) throw new Error(t('Artwork upload returned no image ID.'));
      return payload.artwork;
    },

    async deleteArtwork(artworkId) {
      if (!artworkId) return;
      const { data: { session }, error } = await client.auth.getSession();
      if (error || !session) throw new Error(t('Sign in to delete artwork.'));
      const response = await fetch(`${SUPABASE_URL}/functions/v1/card-art?id=${encodeURIComponent(artworkId)}`, {
        method: 'DELETE',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t('Old artwork cleanup failed.'));
      }
    },

    async fetchArtwork(artworkId) {
      if (!artworkId) return null;
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw new Error(error.message);
      const url = `${SUPABASE_URL}/functions/v1/card-art?id=${encodeURIComponent(artworkId)}`;
      const token = session?.access_token || SUPABASE_PUBLISHABLE_KEY;
      const response = await fetch(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(t('Artwork request failed.'));
      return response.blob();
    },

    mediaUrl(artworkId) {
      return artworkId ? `${SUPABASE_URL}/functions/v1/card-art?id=${encodeURIComponent(artworkId)}` : '';
    },
  };
}
