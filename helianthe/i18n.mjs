import { polish } from './translations-pl.mjs?v=aurelia-reborn-1';

const preferenceKey = 'helianthe-language';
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

export function initLanguage(picker) {
  document.documentElement.lang = language;
  translateMarkup(document.body);
  const current = picker.querySelector('[data-language="' + language + '"]');
  const summary = picker.querySelector('summary');
  summary.dataset.language = language;
  summary.lang = language;
  summary.replaceChildren(...Array.from(current.childNodes, node => node.cloneNode(true)));
  current.setAttribute('aria-current', 'true');
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      picker.open = false;
      summary.focus();
      event.stopPropagation();
    }
  });
  document.addEventListener('click', event => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener('click', event => {
    const next = event.target.closest('button[data-language]')?.dataset.language;
    if (!next) return;
    picker.open = false;
    summary.focus();
    if (!supportedLanguages.has(next) || next === language) return;
    const url = new URL(location.href);
    try {
      localStorage.setItem(preferenceKey, next);
      url.searchParams.delete('lang');
    } catch {
      url.searchParams.set('lang', next);
    }
    if (url.href === location.href) location.reload();
    else location.replace(url.href);
  });
}
