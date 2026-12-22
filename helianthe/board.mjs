import { language, t } from './i18n.mjs?v=edition-price-1';
import { localizedCardTitle, localizedCardEffect } from './card-localization.mjs?v=term-case-1';
import { terrainLabel } from './terrain-labels.mjs';
import { tagLabel } from './card-tags.mjs?v=aurelia-tags-1';

// Stable IDs keep renamed decks on the board and exclude copies with identical titles.
const decks = [
  ['92cbe6e4-ec45-41f0-92cf-4cf5d86a615b', '#64ca90', 'Zielona'],
  ['c6ae98d9-bb3e-4586-b320-0522d8bb6e46', '#ffbc51', 'Świetlista'],
  ['ebd39d9a-a5e7-42b6-a6f6-013034cb0461', '#69c5f8', 'Błękitna'],
  ['e0b4724f-05ad-49fb-aeea-d987bf8a3396', '#dc9bf7', 'Kulturowa'],
].map(([id, color, label]) => ({ id, color, label }));
const tr = (en, pl) => language === 'pl' ? pl : en;
const modes = {
  free: tr('Freeform', 'Swobodnie'),
  deck: tr('By deck', 'Według talii'),
  type: tr('By type', 'Według typu'),
  terrain: tr('By Terrain', 'Według Terenu'),
  timing: tr('By activation', 'Według aktywacji'),
};
const timings = {
  'When Placed': 'Umieszczenie', 'When Revealed': 'Ujawnienie',
  'When Reclaimed': 'Odzyskanie', 'When Removed': 'Usunięcie',
  'When Shaped': 'Kształtowanie', Dawn: 'Świt', Dusk: 'Zmierzch',
};
const width = 240, gap = 24;
const tileHeight = compact => compact ? 240 : 336;
const clamp = zoom => Math.max(.035, Math.min(3, zoom));
const element = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function activation(card) {
  if (card.card_type === 'Patron') return t('Patron');
  const effect = localizedCardEffect(card, 'en').replaceAll('*', '').replace(/When Evoked:/gi, 'When Placed:');
  const header = Object.keys(timings).find(key => effect.includes(key + ':'));
  if (header) return tr(header, timings[header]);
  return card.card_type === 'Event' ? tr('Event resolution', 'Rozpatrzenie Wydarzenia') : tr('Other effects', 'Pozostałe efekty');
}

function groupName(card, mode) {
  if (mode === 'timing') return activation(card);
  if (mode === 'terrain') return card.terrain && card.terrain !== 'none' ? terrainLabel(card.terrain) : t('Neutral');
  return t(card.card_type);
}

// Equal row heights across decks preserve empty cells for comparison.
function arrange(items, columns, mode, compact) {
  const step = width + gap, pitch = tileHeight(compact) + gap;
  const labels = [], positions = {};
  let y = 0;
  if (mode === 'deck') {
    for (const deck of columns) {
      labels.push({ x: 0, y, deck, text: deck.name });
      items.filter(item => item.deck === deck).forEach(({ id }, i) => {
        positions[id] = { x: i * step, y: y + 56 };
      });
      y += pitch + 80;
    }
  } else {
    const groups = new Map();
    for (const item of items) {
      const key = groupName(item.card, mode);
      if (!groups.has(key)) groups.set(key, new Map(columns.map(deck => [deck, []])));
      groups.get(key).get(item.deck).push(item);
    }
    const across = Math.min(3, Math.max(1, ...Array.from(groups.values()).flatMap(row => Array.from(row.values(), cell => cell.length))));
    for (const [heading, row] of groups) {
      let height = 1;
      columns.forEach((deck, col) => {
        const x = col * (step * across + 46);
        const cell = row.get(deck);
        if (mode !== 'free') labels.push({ x, y, deck, narrow: across === 1, text: heading + ' · ' + deck.label + '  (' + cell.length + ')' });
        height = Math.max(height, Math.ceil(cell.length / across));
        cell.forEach(({ id }, i) => {
          positions[id] = { x: x + i % across * step, y: y + 60 + Math.floor(i / across) * pitch };
        });
      });
      y += height * pitch + 96;
    }
  }
  return { labels, positions };
}

export function createBoard(root, { getDecks, getCards, getPatron, getUserId, listDeckCards, getArtworkUrl, renderCard, openCardEditor }) {
  root.innerHTML = `
    <div class="board-tools">
      <div class="board-decks"></div>
      <div class="board-controls">
        <input type="search" placeholder="${tr('Find title or effect', 'Szukaj nazwy lub efektu')}" aria-label="${tr('Search', 'Szukaj')}">
        <select class="board-type" aria-label="${tr('Type','Typ')}"></select>
        <select class="board-tag" aria-label="${tr('Strategy','Strategia')}"></select>
        <select class="board-mode" aria-label="${tr('Layout','Układ')}"></select>
        <button data-tool="arrange">${tr('Auto arrange','Ułóż ponownie')}</button>
        <button data-tool="compact">${tr('Compact','Widok skrócony')}</button>
        <button data-tool="group"></button>
        <button data-tool="note">${tr('+ Note','+ Notatka')}</button>
        <button data-tool="undo">${tr('Undo','Cofnij')}</button>
      </div>
    </div>
    <div class="board-stage" tabindex="0" aria-label="Board">
      <div class="board-world"></div>
      <div class="board-selection" hidden></div>
      <div class="board-message" role="status" hidden></div>
    </div>
    <div class="board-footer">
      <span class="board-count"></span>
      <span class="board-hint">${tr('Drag background to pan · Shift + drag to select · Double-click to edit', 'Przeciągnij tło, aby przesunąć widok · Shift + przeciągnięcie zaznacza · Dwuklik otwiera edycję')}</span>
      <span role="alert"></span>
      <button data-tool="out" aria-label="${tr('Zoom out','Oddal')}">−</button>
      <button data-tool="scale" title="100%"></button>
      <button data-tool="in" aria-label="${tr('Zoom in','Przybliż')}">+</button>
      <button data-tool="fit">${tr('Fit all','Dopasuj')}</button>
    </div>`;
  const find = query => root.querySelector(query);
  const tool = key => find(`[data-tool="${key}"]`);
  const stage = find('.board-stage'), world = find('.board-world'), marquee = find('.board-selection');
  const search = find('input'), type = find('.board-type'), tag = find('.board-tag'), mode = find('.board-mode');
  const message = find('.board-message');
  for (const [value, label] of Object.entries(modes)) mode.add(new Option(label, value));

  let key, prefs, layout, camera, serial = 0, visible = false, drag, pendingRefresh = false;
  let columns = [], items = [], shown = [], history = [];
  const nodes = new Map(), selected = new Set();

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {
      find('[role=alert]').textContent = tr('Local save unavailable', 'Zapis lokalny niedostępny');
    }
  }

  function switchLayout() {
    history = [];
    layout = prefs.layouts[prefs.mode] ??= { positions: {}, groups: [], notes: [] };
    camera = layout.camera;
    mode.value = prefs.mode;
    selected.clear();
  }

  function restore() {
    const next = 'helianthe-board-v1:' + (getUserId() || 'guest');
    if (key === next) return;
    clearWorld();
    items = [];
    columns = [];
    key = next;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
    prefs = saved || { mode: 'type', compact: false, excluded: [], layouts: {} };
    search.value = type.value = tag.value = '';
    switchLayout();
  }

  function remember() {
    history.push(structuredClone(layout));
    if (history.length > 30) history.shift();
    tool('undo').disabled = false;
  }

  function updateOptions(select, label, values, format) {
    const previous = select.value;
    select.replaceChildren(new Option(label, ''));
    for (const value of new Set(values)) select.add(new Option(format(value), value));
    select.value = previous;
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }

  function showMessage(text, retry = false) {
    message.hidden = !text;
    message.textContent = text;
    if (retry) {
      const button = element('button', '', tr('Retry', 'Ponów'));
      button.onclick = refresh;
      message.append(button);
    }
  }

  async function refresh() {
    if (!visible) return;
    if (drag) { pendingRefresh = true; return; }
    const version = ++serial;
    restore();
    const available = decks.flatMap(deck => {
      const record = getDecks().find(d => d.id === deck.id);
      return record ? [{ ...deck, name: record.name, record }] : [];
    });
    if (!items.length) showMessage(tr('Loading decks…', 'Wczytywanie talii…'));
    try {
      const rows = await Promise.all(available.map(deck => listDeckCards(deck.id)));
      if (version !== serial) return;
      if (drag) { pendingRefresh = true; return; }
      const cards = new Map(getCards().map(card => [card.id, card]));
      columns = available;
      items = columns.flatMap((deck, i) => {
        const patron = getPatron(deck.record);
        const entries = patron ? [{ card: patron, copies: 1 }] : [];
        for (const row of rows[i]) {
          const card = cards.get(row.card_id);
          if (card && card.card_type !== 'Patron' && row.copies > 0) entries.push({ card, copies: row.copies });
        }
        return entries.map(({ card, copies }) => ({
          id: deck.id + '/' + card.id, deck, card, copies, title: localizedCardTitle(card),
          effect: localizedCardEffect(card), tags: card.tags || [],
        }));
      });
      updateOptions(type, tr('All types', 'Wszystkie typy'), items.map(item => item.card.card_type), t);
      updateOptions(tag, tr('All tags', 'Wszystkie tagi'), items.flatMap(item => item.tags), tagLabel);
      find('.board-decks').replaceChildren(...decks.map(deck => {
        const column = columns.find(c => c.id === deck.id);
        const button = element('button', '', column?.name || deck.label);
        button.style.setProperty('--deck', deck.color);
        button.disabled = !column;
        button.dataset.deck = deck.id;
        button.onclick = () => {
          const excluded = new Set(prefs.excluded);
          if (!excluded.delete(deck.id)) excluded.add(deck.id);
          prefs.excluded = [...excluded];
          filter();
        };
        return button;
      }));
      draw(!camera);
    } catch (error) {
      if (version !== serial) return;
      console.error(error);
      showMessage(tr('Could not load decks.', 'Nie udało się wczytać talii.'), true);
    }
  }

  // Only request artwork for visible cards. The text view doubles as a loading/error fallback.
  const queue = new Map();
  let active = 0;
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && target.isConnected) queue.set(target, target.dataset.id);
      else queue.delete(target);
    }
    paintNext();
  }, { root: stage, rootMargin: '100px' });

  function paintNext() {
    while (active < 4 && queue.size) {
      const [node, id] = queue.entries().next().value;
      queue.delete(node);
      observer.unobserve(node);
      if (nodes.get(id)?.node !== node) continue;
      const { card } = nodes.get(id).item;
      active++;
      const current = () => visible && nodes.get(id)?.node === node;
      const canvas = element('canvas', '');
      const artwork = card.artwork_id ? getArtworkUrl(card.artwork_id) : Promise.resolve('');
      artwork.then(url => current() && renderCard(canvas, card, url, current, { getPixelWidth: () => 540 }))
        .then(() => {
          if (current()) node.querySelector('.board-copy').replaceWith(canvas);
        }).catch(error => console.warn('Board preview:', error))
        .finally(() => { active--; paintNext(); });
    }
  }

  function place(node, x, y) {
    node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }

  function addTile(id, node, pos, item) {
    node.dataset.id = id;
    nodes.set(id, { node, ...pos, item });
    place(node, pos.x, pos.y);
    world.append(node);
  }

  function addCard(item, pos) {
    const { card, deck, copies, title, effect, id } = item;
    const node = element('button', 'board-tile');
    node.style.setProperty('--deck', deck.color);
    node.setAttribute('aria-label', deck.name + ' · ' + title + ' ×' + copies);
    const copy = element('span', 'board-copy');
    copy.append(element('small', '', t(card.card_type) + ' · ' + groupName(card, 'terrain')),
      element('strong', '', title), element('span', '', effect));
    node.append(copy, element('span', 'board-badge', '×' + copies));
    node.ondblclick = () => openCardEditor(card);
    node.onkeydown = event => {
      if (event.key === 'Enter') { event.preventDefault(); openCardEditor(card); }
      if (event.key === ' ') { event.preventDefault(); toggleSelection(id, true); }
    };
    node.onfocus = () => {
      if (drag || !camera) return;
      const rect = node.getBoundingClientRect(), view = stage.getBoundingClientRect();
      if (rect.left < view.left || rect.top < view.top || rect.right > view.right || rect.bottom > view.bottom) {
        center(nodes.get(id).x + width / 2, nodes.get(id).y + tileHeight(prefs.compact) / 2, camera.z);
      }
    };
    addTile(id, node, pos, item);
    if (!prefs.compact) observer.observe(node);
  }

  function addNote(note) {
    const node = element('div', 'board-note');
    const remove = element('button', '', '×');
    remove.setAttribute('aria-label', tr('Remove note','Usuń notatkę'));
    remove.onclick = () => {
      remember();
      layout.notes = layout.notes.filter(n => n.id !== note.id);
      delete layout.positions[note.id];
      detach([note.id]);
      draw();
    };
    const field = element('textarea', 'board-note-text');
    field.placeholder = tr('Heading or note…','Nagłówek lub notatka…');
    field.value = note.text;
    field.onfocus = remember;
    field.oninput = () => { note.text = field.value; save(); };
    node.append(element('span', '', '⠿'), remove, field);
    addTile(note.id, node, layout.positions[note.id]);
  }

  function clearWorld() {
    observer.disconnect();
    queue.clear();
    nodes.clear();
    world.replaceChildren();
  }

  function draw(refit = false) {
    clearWorld();
    const enabled = columns.filter(deck => !prefs.excluded.includes(deck.id));
    for (const button of root.querySelectorAll('[data-deck]')) {
      button.setAttribute('aria-pressed', String(enabled.some(deck => deck.id === button.dataset.deck)));
    }
    tool('compact').setAttribute('aria-pressed', String(prefs.compact));
    tool('undo').disabled = !history.length;
    const query = search.value.toLocaleLowerCase().trim();
    shown = items.filter(item => enabled.includes(item.deck)
      && (!type.value || item.card.card_type === type.value)
      && (!tag.value || item.tags.includes(tag.value))
      && (!query || [item.title, item.effect, item.card.title, item.card.effect].join(' ').toLocaleLowerCase().includes(query)));
    const free = prefs.mode === 'free';
    const { labels, positions } = arrange(free ? items : shown, free ? columns : enabled, prefs.mode, free ? false : prefs.compact);
    world.classList.toggle('compact', prefs.compact);
    for (const { x, y, text, deck, narrow } of labels) {
      const label = element('div', 'board-label', text);
      label.classList.toggle('narrow', Boolean(narrow));
      label.style.setProperty('--deck', deck.color);
      place(label, x, y);
      world.append(label);
    }
    for (const item of shown) addCard(item, layout.positions[item.id] || positions[item.id]);
    for (const note of layout.notes) addNote(note);
    // Reduce text only on cards that need the space, batching reads before writes.
    let copies = [...world.querySelectorAll('.board-copy')];
    for (let size = 16; size >= 8 && copies.length; size--) {
      copies = copies.filter(copy => copy.scrollHeight > copy.clientHeight);
      for (const copy of copies) copy.style.fontSize = size + 'px';
    }
    for (const id of selected) if (!nodes.has(id)) selected.delete(id);
    updateSelection();
    if (!columns.length) showMessage(tr('Decks unavailable.', 'Talie niedostępne.'), true);
    else if (!enabled.length) showMessage(tr('Select a deck above.', 'Wybierz talię powyżej.'));
    else showMessage(shown.length ? '' : tr('No matching cards.', 'Brak pasujących kart.'));
    if (nodes.size && (refit || !camera)) fit();
    else if (camera) transform();
    save();
  }

  function filter() {
    selected.clear();
    draw(true);
  }

  function transform() {
    const { x, y, z } = camera;
    world.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    stage.style.backgroundPosition = x + 'px ' + y + 'px';
    const step = z * (z < .2 ? 192 : z < .5 ? 96 : 48);
    stage.style.backgroundSize = step + 'px ' + step + 'px';
    tool('scale').textContent = Math.round(z * 100) + '%';
  }

  function center(x, y, z) {
    camera = layout.camera = { x: stage.clientWidth / 2 - x * z, y: stage.clientHeight / 2 - y * z, z };
    transform();
    save();
  }

  function fit(selectionOnly = false) {
    if (!nodes.size) return;
    const all = selectionOnly ? [...selected].map(id => nodes.get(id)) : [...nodes.values()];
    const left = Math.min(...all.map(n => n.x)), top = Math.min(...all.map(n => n.y)) - (selectionOnly ? 0 : 60);
    const right = Math.max(...all.map(n => n.x + width)), bottom = Math.max(...all.map(n => n.y + (n.item ? tileHeight(prefs.compact) : 180)));
    center((left + right) / 2, (top + bottom) / 2,
      clamp(Math.min(selectionOnly ? 2 : 1, (stage.clientWidth - 42) / (right - left), (stage.clientHeight - 42) / (bottom - top))));
  }

  function zoom(z, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    if (!camera) return;
    const ratio = clamp(z) / camera.z;
    camera.x = x - (x - camera.x) * ratio;
    camera.y = y - (y - camera.y) * ratio;
    camera.z = clamp(z);
    transform();
    save();
  }
  stage.addEventListener('wheel', event => {
    if (event.target.closest('textarea')) return;
    if (drag) { event.preventDefault(); return; }
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    if (camera) zoom(camera.z * Math.exp(-Math.sign(event.deltaY) * .14), event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  function groupOf(id) { return layout.groups.find(group => group.includes(id)); }
  function detach(ids) {
    layout.groups = layout.groups.map(group => group.filter(id => !ids.includes(id))).filter(group => group.length > 1);
  }
  function updateSelection() {
    for (const [id, { node }] of nodes) {
      node.classList.toggle('selected', selected.has(id));
      node.classList.toggle('grouped', Boolean(groupOf(id)));
    }
    tool('group').disabled = selected.size < 2 && ![...selected].some(groupOf);
    tool('fit').textContent = selected.size ? tr('Fit selection','Pokaż zaznaczone') : tr('Fit all','Dopasuj');
    tool('group').textContent = [...selected].some(groupOf) ? tr('Ungroup','Rozgrupuj') : tr('Group','Grupuj');
    find('.board-count').textContent = tr('Cards: ', 'Karty: ') + shown.length
      + (selected.size ? tr(' · Selected: ', ' · Zaznaczono: ') + selected.size : '');
  }

  function toggleSelection(id, additive) {
    const remove = additive && selected.has(id);
    if (!additive) selected.clear();
    for (const member of groupOf(id) || [id]) {
      if (remove) selected.delete(member);
      else if (nodes.has(member)) selected.add(member);
    }
    updateSelection();
  }

  stage.onpointerdown = event => {
    if (!camera || drag || event.button > 1 || event.target.closest('textarea, .board-note button, .board-message')) return;
    const node = event.target.closest('[data-id]');
    const id = node?.dataset.id;
    const multi = event.shiftKey || event.ctrlKey || event.metaKey;
    const action = event.button === 1 ? 'pan' : id ? 'move' : multi ? 'select' : 'pan';
    const handle = node || stage;
    handle.setPointerCapture(event.pointerId);
    drag = { action, pointer: event.pointerId, x: event.clientX, y: event.clientY, start: { ...camera } };
    handle.focus({ preventScroll: true });
    if (action === 'move') {
      if (multi || !selected.has(id)) toggleSelection(id, multi);
      drag.targets = [...selected].map(key => ({ key, ...nodes.get(key) }));
    } else if (action === 'pan' && event.button === 0) {
      selected.clear();
      updateSelection();
    }
    stage.classList.add('dragging');
  };

  stage.onpointermove = event => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved && drag.action === 'move') remember();
    drag.moved = true;
    if (drag.action === 'pan') {
      camera.x = drag.start.x + dx;
      camera.y = drag.start.y + dy;
      transform();
    } else if (drag.action === 'select') {
      const rect = stage.getBoundingClientRect();
      marquee.hidden = false;
      place(marquee, Math.min(event.clientX, drag.x) - rect.left, Math.min(event.clientY, drag.y) - rect.top);
      marquee.style.width = Math.abs(dx) + 'px';
      marquee.style.height = Math.abs(dy) + 'px';
    } else {
      for (const { key, node, x, y } of drag.targets) {
        const pos = { x: x + dx / camera.z, y: y + dy / camera.z };
        layout.positions[key] = pos;
        Object.assign(nodes.get(key), pos);
        place(node, pos.x, pos.y);
      }
    }
  };

  function finish(event) {
    if (!drag || (event && event.pointerId !== drag.pointer)) return;
    if (!marquee.hidden) {
      const box = marquee.getBoundingClientRect();
      for (const [id, { node }] of nodes) {
        const rect = node.getBoundingClientRect();
        if (rect.right < box.left || rect.left > box.right || rect.bottom < box.top || rect.top > box.bottom) continue;
        for (const key of groupOf(id) || [id]) if (nodes.has(key)) selected.add(key);
      }
      marquee.hidden = true;
      updateSelection();
    }
    stage.classList.remove('dragging');
    drag = null;
    save();
    if (pendingRefresh) { pendingRefresh = false; void refresh(); }
  }
  stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = finish;

  search.oninput = type.onchange = tag.onchange = filter;
  mode.onchange = () => {
    prefs.mode = mode.value;
    switchLayout();
    draw(!camera);
  };
  tool('arrange').onclick = () => {
    remember();
    for (const { id } of shown) delete layout.positions[id];
    selected.clear();
    draw(true);
  };
  tool('compact').onclick = () => {
    prefs.compact = !prefs.compact;
    draw(!Object.keys(layout.positions).length);
  };
  tool('note').onclick = () => {
    if (!camera) return;
    remember();
    const id = 'note-' + Date.now();
    layout.notes.push({ id, text: '' });
    layout.positions[id] = { x: (stage.clientWidth / 2 - camera.x) / camera.z - width / 2,
      y: (stage.clientHeight / 2 - camera.y) / camera.z - 90 };
    selected.clear();
    selected.add(id);
    draw();
    if (camera.z < .8) zoom(1);
    nodes.get(id).node.querySelector('textarea').focus();
  };
  tool('group').onclick = () => {
    remember();
    if ([...selected].some(groupOf)) layout.groups = layout.groups.filter(group => !group.some(id => selected.has(id)));
    else layout.groups.push([...selected]);
    updateSelection();
    save();
  };
  tool('undo').onclick = () => {
    if (!history.length) return;
    layout = prefs.layouts[prefs.mode] = history.pop();
    camera = layout.camera;
    draw();
  };
  tool('fit').onclick = () => fit(selected.size > 0);
  tool('in').onclick = () => zoom(camera?.z * 1.25);
  tool('out').onclick = () => zoom(camera?.z / 1.25);
  tool('scale').onclick = () => zoom(1);

  restore();
  return {
    refresh,
    setVisible(value) {
      visible = value;
      if (visible) void refresh();
      else {
        serial++;
        finish();
        clearWorld();
        items = [];
      }
    },
  };
}
