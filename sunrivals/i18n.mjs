import { polish } from './translations-pl.mjs?v=about-tagline-1';

// Import browser data once per storage area, before the language, board or lobby reads it.
// Leave the old keys intact for players with older tabs open.
function importPreviousSettings(area) {
  try {
    const storage = window[area];
    const marker = 'sunrivals-settings-imported';
    if (storage.getItem(marker)) return;
    const prefix = 'helianthe-';
    for (const key of Object.keys(storage)) {
      if (!key.startsWith(prefix)) continue;
      const next = 'sunrivals-' + key.slice(prefix.length);
      const value = storage.getItem(key);
      if (value !== null && storage.getItem(next) === null) storage.setItem(next, value);
    }
    storage.setItem(marker, '1');
  } catch {
    // The browser may block storage or have no space left.
  }
}

if (typeof window !== 'undefined') {
  importPreviousSettings('localStorage');
  importPreviousSettings('sessionStorage');
}

const preferenceKey = 'sunrivals-language';
const supportedLanguages = new Set(['en', 'pl']);
function preferredLanguage() {
  const languageOverride = new URLSearchParams(location.search).get('lang');
  if (supportedLanguages.has(languageOverride)) return languageOverride;
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (supportedLanguages.has(saved)) return saved;
  } catch {
    // When storage is disabled, the URL can still carry the preference.
  }
  return 'en';
}

export const language = typeof location === 'undefined' ? 'en' : preferredLanguage();

export function t(source, ...values) {
  const template = Array.isArray(source);
  const key = template ? source.join('{}') : source;
  const translated = language === 'pl' && Object.hasOwn(polish, key) ? polish[key] : key;
  if (!template) return translated;
  let next = 0;
  return translated.replace(/\{(\d*)\}/g, (_, position) => values[position ? Number(position) - 1 : next++]);
}

export function translateMarkup(root) {
  if (language === 'en') return;
  const skip = 'script, style, [translate="no"]';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(skip)) continue;
    const source = node.data.replace(/\s+/g, ' ').trim();
    const translated = t(node.parentElement.dataset.translation || source);
    if (source !== translated) {
      // Preserve form values when an option uses its text as the implicit value.
      const option = node.parentElement.closest('option');
      if (option && !option.hasAttribute('value')) option.value = option.value;
      node.data = node.data.replace(/\S[\s\S]*\S|\S/, () => translated);
    }
  }

  for (const element of root.querySelectorAll('[aria-label], [placeholder], [title], [alt]')) {
    if (element.closest(skip)) continue;
    for (const attribute of ['aria-label', 'placeholder', 'title', 'alt']) {
      const source = element.getAttribute(attribute);
      if (source) element.setAttribute(attribute, t(source));
    }
  }
}

export function createLanguagePicker(picker, onSelect) {
  const summary = picker.querySelector('summary');
  const options = [...picker.querySelectorAll('button[data-language]')];

  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      event.preventDefault();
      event.stopPropagation();
      picker.open = false;
      summary.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener('click', event => {
    const next = event.target.closest('button[data-language]')?.dataset.language;
    if (!supportedLanguages.has(next)) return;
    picker.open = false;
    summary.focus();
    onSelect(next);
  });

  return next => {
    const current = options.find(option => option.dataset.language === next);
    picker.open = false;
    summary.dataset.language = next;
    summary.lang = next;
    summary.replaceChildren(...Array.from(current.childNodes, node => node.cloneNode(true)));
    for (const option of options) {
      if (option === current) option.setAttribute('aria-current', 'true');
      else option.removeAttribute('aria-current');
    }
  };
}

export function initLanguage(picker) {
  document.documentElement.lang = language;
  translateMarkup(document.body);
  const showLanguage = createLanguagePicker(picker, next => {
    if (next === language) return;
    const url = new URL(location.href);
    try {
      localStorage.setItem(preferenceKey, next);
      url.searchParams.delete('lang');
    } catch {
      // When storage is disabled, the URL can still carry the preference.
      url.searchParams.set('lang', next);
    }
    if (url.href === location.href) location.reload();
    else location.replace(url.href);
  });
  showLanguage(language);
}
