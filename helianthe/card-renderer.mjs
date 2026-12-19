import { localizedCardTitle, localizedCardEffect } from './card-localization.mjs?v=term-case-1';
// All cards share the editor's 750 × 1050 drawing geometry. Editor previews
// and PNG exports use a 1500 × 2100 bitmap.
const ASSETS = new URL('./assets/', import.meta.url);
const imageCache = new Map();
const ARTWORK_IMAGE_CACHE_LIMIT = 24;
const artworkWindows = new WeakMap();
const iconBounds = new WeakMap();
// Centers of the enclosed paper circles in each 1024 × 1536 frame PNG.
const frameIconCenters = {
  Flow: { upper: [[116.5, 115], [902.5, 115]], lower: [[88.5, 246.5], [931.5, 247]] },
  Radiance: { upper: [[112.5, 113], [907, 113.5]], lower: [[85.5, 245], [935.5, 245]] },
  Verdant: { upper: [[115.5, 114], [903, 114.5]], lower: [[88, 246.5], [931, 246.5]] },
  Symbiosis: { upper: [[116, 115], [903, 115]], lower: [[88, 246], [932, 246]] },
  Neutral: { upper: [[111.5, 113], [905, 113.5]], lower: [[83.5, 245], [934, 245.5]] },
};
// Vertical centers of the enclosed title plates in the frame PNGs, at native resolution.
const titlePlateCenters = { Flow: 121.5, Radiance: 120, Verdant: 122, Symbiosis: 121.5, Neutral: 119 };
// Source-frame crop, balancing the outermost top ornaments with the side paper edge.
const frameVerticalInsets = {
  Flow: { top: 6, bottom: 11 },
  Radiance: { top: 4, bottom: 12 },
  Verdant: { top: 4, bottom: 11 },
  Symbiosis: { top: 4, bottom: 11 },
  Neutral: { top: 2, bottom: 13 },
};
const terrainColors = { Symbiosis: '#784997', Flow: '#428da7', Verdant: '#68a66c', Radiance: '#e0b52f' };
const terrainTextKeys = {
  Vestige: 'Symbiosis', Dziedzictwo: 'Symbiosis', Dziedzictwa: 'Symbiosis',
  Przepływ: 'Flow', Przepływu: 'Flow',
  Zieleń: 'Verdant', Zieleni: 'Verdant',
  Blask: 'Radiance', Blasku: 'Radiance',
};
const factionSymbols = {
  Symbiosis: 'Faction_Symbiosis.png?v=small-icons',
  Flow: 'Faction_Flow.png?v=small-icons',
  Verdant: 'Faction_Verdant.png?v=small-icons',
  Radiance: 'Faction_Radiance.png?v=small-icons',
};
const cardFont = 'Alegreya';
const rulesFont = 'Nunito, Segoe UI, Arial, sans-serif';
let fontsPromise;

function asset(name) { return new URL(name, ASSETS).href; }

function loadImage(url) {
  if (!url) return Promise.resolve(null);
  const load = () => new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
  const cached = imageCache.get(url);
  if (cached) {
    if (url.startsWith('blob:')) { imageCache.delete(url); imageCache.set(url, cached); }
    return cached;
  }
  const pending = load();
  imageCache.set(url, pending);
  if (url.startsWith('blob:')) {
    const artworkKeys = [...imageCache.keys()].filter(key => key.startsWith('blob:'));
    if (artworkKeys.length > ARTWORK_IMAGE_CACHE_LIMIT) imageCache.delete(artworkKeys[0]);
  }
  return pending;
}

function visibleIconCenter(icon) {
  if (iconBounds.has(icon)) return iconBounds.get(icon);
  const layer = document.createElement('canvas');
  layer.width = icon.width; layer.height = icon.height;
  const context = layer.getContext('2d');
  context.drawImage(icon, 0, 0);
  const pixels = context.getImageData(0, 0, layer.width, layer.height).data;
  let left = icon.width, right = -1, top = icon.height, bottom = -1;
  for (let y = 0; y < icon.height; y++) {
    for (let x = 0; x < icon.width; x++) {
      if (pixels[(y * icon.width + x) * 4 + 3] < 32) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  const center = right < 0 ? { x: icon.width / 2, y: icon.height / 2 }
    : { x: (left + right + 1) / 2, y: (top + bottom + 1) / 2 };
  iconBounds.set(icon, center);
  return center;
}

function artworkWindow(frame) {
  if (artworkWindows.has(frame)) return artworkWindows.get(frame);
  // Trace the enclosed paper inside this particular frame's ink outline.
  // Working at the PNG's native resolution preserves its hand-drawn contour.
  const mask = document.createElement('canvas');
  const width = mask.width = frame.naturalWidth;
  const height = mask.height = frame.naturalHeight;
  const context = mask.getContext('2d');
  context.drawImage(frame, 0, 0);
  const source = context.getImageData(0, 0, width, height).data;
  const pixels = context.createImageData(width, height);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const seed = Math.floor(height * 0.4) * width + Math.floor(width / 2);
  let head = 0, tail = 1;
  queue[0] = seed;
  visited[seed] = 1;
  let left = width, right = 0, top = height, bottom = 0;
  function enqueue(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    const luminance = source[offset] * 0.2126 + source[offset + 1] * 0.7152 + source[offset + 2] * 0.0722;
    if (source[offset + 3] < 240 || luminance < 180) return;
    queue[tail++] = index;
  }
  while (head < tail) {
    const index = queue[head++];
    const x = index % width, y = Math.floor(index / width);
    pixels.data[index * 4 + 3] = 255;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
    if (x > 0) enqueue(index - 1);
    if (x + 1 < width) enqueue(index + 1);
    if (y > 0) enqueue(index - width);
    if (y + 1 < height) enqueue(index + width);
  }
  if (left < width * 0.03 || right > width * 0.97 || top < height * 0.1 || bottom > height * 0.65) {
    throw new Error('The artwork window outline is not closed.');
  }
  context.putImageData(pixels, 0, 0);
  const window = { mask, left, top, width: right - left + 1, height: bottom - top + 1 };
  artworkWindows.set(frame, window);
  return window;
}

function drawArtwork(ctx, frame, art) {
  const window = artworkWindow(frame);
  const layer = document.createElement('canvas');
  layer.width = ctx.canvas.width; layer.height = ctx.canvas.height;
  const context = layer.getContext('2d');
  context.imageSmoothingQuality = ctx.imageSmoothingQuality;
  const scaleX = layer.width / frame.naturalWidth;
  const scaleY = layer.height / frame.naturalHeight;
  const boxWidth = window.width * scaleX, boxHeight = window.height * scaleY;
  const ratio = Math.max(boxWidth / art.width, boxHeight / art.height);
  const width = art.width * ratio, height = art.height * ratio;
  context.drawImage(art, window.left * scaleX + (boxWidth - width) / 2, window.top * scaleY + (boxHeight - height) / 2, width, height);
  context.globalCompositeOperation = 'destination-in';
  context.drawImage(window.mask, 0, 0, layer.width, layer.height);
  ctx.drawImage(layer, 0, 0, 750, 1050);
}

function fontsReady() {
  return fontsPromise ||= Promise.all([
    document.fonts.load(`700 36px ${cardFont}`),
    document.fonts.load('500 28px Nunito'),
    document.fonts.load('700 28px Nunito'),
    document.fonts.load('800 28px Nunito'),
    document.fonts.load('italic 500 26px Nunito'),
  ]);
}

function drawSetMark(ctx, card, frame, [rimX, rimY], { x, y }) {
  // Reuse the empty lower token ring from the original frame, including its
  // paper texture and rim, where the effect panel meets the left border.
  const sourceRadius = 50;
  const radius = 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(frame,
    rimX - sourceRadius, rimY - sourceRadius, sourceRadius * 2, sourceRadius * 2,
    -radius, -radius, radius * 2, radius * 2);
  ctx.scale(1.25, 1.25);
  ctx.fillStyle = '#141d19';
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 2;
  drawCardSetIcon(ctx, card.card_set, 0, 0);
  ctx.restore();

  if (card.collector_number) {
    ctx.save();
    ctx.fillStyle = '#141d19';
    ctx.font = '700 17px Nunito,Arial,sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.collector_number, 659, 999);
    ctx.restore();
  }
}


export function drawCardSetIcon(ctx, set, x, y) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (set === 'core') {
    ctx.beginPath();
    ctx.arc(x, y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    for (let ray = 0; ray < 8; ray++) {
      const angle = ray * Math.PI / 4;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      ctx.moveTo(x + dx * 6.5, y + dy * 6.5);
      ctx.lineTo(x + dx * 9, y + dy * 9);
    }
    ctx.stroke();
  } else if (set === 'friend-patrons') {
    for (const offset of [-3.5, 3.5]) {
      ctx.beginPath();
      ctx.arc(x + offset, y, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (set === 'deckbuilding-box') {
    ctx.translate(x, y);
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(side, -8, side * 9, -8);
      ctx.quadraticCurveTo(side * 9, 0, 0, 1);
      ctx.closePath();
    }
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 8);
    ctx.stroke();
  }
  ctx.restore();
}

export function showArtworkSpinner(container) {
  const spinner = document.createElement('span');
  spinner.className = 'artwork-spinner';
  spinner.setAttribute('role', 'img');
  spinner.setAttribute('aria-label', 'Loading artwork');
  container.replaceChildren(spinner);
}

// Separate abilities after localization, leaving instructions within one resolution together.
function spaceCardEffects(text, timing) {
  const activation = new RegExp('([.!?])\\s+(?=' + timing.source + ')', timing.flags);
  return text.trim()
    .replace(activation, '$1\n\n')
    .replace(/([.!?])\s+(?=(?:when shaped[, :]|przy kształtowaniu\b|when this entity becomes fully surrounded|gdy ze wszystkich stron|when this entity would be (?:removed|dissolved)|jeśli zostałoby usunięte))/giu, '$1\n\n')
    .replace(/([.!?])\s+(?=(?:non-verdant entities|na sąsiednich terenach nie można|both patrons draw|obaj patroni dobierają|starting with you, both patrons|począwszy od ciebie, obaj patroni|if your patron favors|jeśli twój patron sprzyja|if there are at least 8 other|jeśli w grze jest co najmniej 8))/giu, '$1\n\n')
    .replace(/([.!?])\s+(?=(?:draw 1 card\.?$|dobierz 1 kartę(?:\.?$| a następnie)|draw 2 cards, then discard|dobierz 2 karty, po czym|discard 2 cards\.?$|odrzuć 2 karty\.?$))/giu, '$1\n\n');
}

export async function renderCard(canvas, card, artworkUrl = '', shouldDraw = () => true, options = {}) {
  const type = card.card_type || card.type || 'Entity';
  const terrain = Object.hasOwn(terrainColors, card.terrain) ? card.terrain : null;
  const frameName = terrain === 'Radiance' ? 'Radiance_CardFrame_v2.png'
    : terrain ? `${terrain}_CardFrame.png` : 'Nomads_CardFrame_v2.png';
  const symbolType = type === 'Patron' ? 'Patron' : type === 'Event' ? 'Event' : 'Entity';
  const symbolName = `Type_${symbolType}_${terrain || 'Nomads'}.svg?v=faction-outline-2`;
  const [frame, art, symbol, factionSymbol] = await Promise.all([
    loadImage(asset(`${frameName}?v=2`)), options.skipArtwork ? Promise.resolve(null) : loadImage(artworkUrl), loadImage(asset(symbolName)),
    loadImage(asset(terrain ? factionSymbols[terrain] : 'Faction_Nomads_Cairn.png?v=small-icons')), fontsReady().catch(() => null),
  ]);
  if (!shouldDraw()) return { cancelled: true };
  if (!frame) throw new Error('The card frame could not be loaded.');
  if (artworkUrl && !art && !options.skipArtwork) throw new Error('Artwork could not be loaded.');
  // Measure at paint time, after the images and fonts have loaded.
  const pixelWidth = options.getPixelWidth?.();
  const useDisplaySize = Number.isFinite(pixelWidth) && pixelWidth > 0;
  canvas.width = useDisplaySize ? Math.min(1500, Math.ceil(pixelWidth)) : 1500;
  canvas.height = Math.ceil(canvas.width * 1050 / 750);
  const ctx = canvas.getContext('2d');
  if (useDisplaySize) ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(canvas.width / 750, 0, 0, canvas.height / 1050, 0, 0);
  ctx.clearRect(0, 0, 750, 1050);
  ctx.save();
  clipCardOutline(ctx);
  // Keep the outermost top ornaments and bottom ink equally spaced from the card edges.
  // The source frames have different top and bottom paper margins.
  const insetX = 6;
  const { top: insetTop, bottom: insetBottom } = frameVerticalInsets[terrain || 'Neutral'];
  const visibleFrameHeight = frame.naturalHeight - insetTop - insetBottom;
  ctx.translate(-750 * insetX / (frame.naturalWidth - 2 * insetX), -1050 * insetTop / visibleFrameHeight);
  ctx.scale(frame.naturalWidth / (frame.naturalWidth - 2 * insetX), frame.naturalHeight / visibleFrameHeight);
  ctx.drawImage(frame, 0, 0, 750, 1050);

  if (art) drawArtwork(ctx, frame, art);

  const title = ((options.title ?? localizedCardTitle(card)) || 'New card').replace(/\s+/g, ' ').trim() || 'New card';
  canvas.setAttribute('aria-label', `${title}, ${type} card preview`);
  const titleWidth = options.largerText ? 425 : 410;
  let titleSize = 12;
  for (let size = options.largerText ? 62 : 56; size >= 12; size--) {
    ctx.font = `700 ${size}px ${cardFont}`;
    if (ctx.measureText(title).width <= titleWidth) { titleSize = size; break; }
  }
  const titleCenterY = titlePlateCenters[terrain || 'Neutral'] * 1050 / frame.naturalHeight;
  // Frame and icons share the inset transform already applied to the context.
  const framePoint = (x, y) => ({
    x: x * 750 / frame.naturalWidth,
    y: y * 1050 / frame.naturalHeight,
  });
  const centers = frameIconCenters[terrain || 'Neutral'];
  const upperIconCenters = centers.upper.map(([x, y]) => framePoint(x, y));
  const lowerIconCenters = centers.lower.map(([x, y]) => framePoint(x, y));
  function drawCenteredIcon(icon, { x, y }, size) {
    const center = visibleIconCenter(icon);
    const scale = Math.min(size / icon.width, size / icon.height);
    ctx.drawImage(icon, x - center.x * scale, y - center.y * scale, icon.width * scale, icon.height * scale);
  }
  function drawTypeIcon({ x, y }) {
    if (!symbol) return;
    drawCenteredIcon(symbol, { x, y }, 84);
  }
  if (!options.hideIcons) {
    for (const center of upperIconCenters) drawTypeIcon(center);
    if (factionSymbol) {
      for (const center of lowerIconCenters) drawCenteredIcon(factionSymbol, center, 44);
    }
  }
  ctx.font = `700 ${titleSize}px ${cardFont}`;
  ctx.fillStyle = '#302b27'; ctx.textAlign = 'center';
  const titleMetrics = ctx.measureText(title);
  const titleBaseline = titleCenterY + (titleMetrics.actualBoundingBoxAscent - titleMetrics.actualBoundingBoxDescent) / 2;
  ctx.fillText(title, 375, titleBaseline, titleWidth); ctx.textAlign = 'left';

  const effectWidth = options.largerText ? 580 : 560;
  const effectWeight = options.largerText ? 700 : 500;
  const effectTop = 705;
  const effectBottom = options.largerText ? 905 : 885;
  const effectLineHeight = options.largerText ? 1.16 : 1.25;
  const timing = /(?<!\p{L})(?:(?:O (?:każdym )?|Każdy )?(?:Świt|Świcie|Zmierzch|Zmierzchu|Zmierzu)(?: przeciwnika| Patrona \p{L}+)?|(?:(?:\p{L}+ Patron|Opponent)['’]s |Every |At (?:every )?)?(?:Dawn|Dusk)|Po (?:umieszczeniu|ujawnieniu|odzyskaniu|usunięciu)|Przy kształtowaniu|When (?:Placed|Revealed|Reclaimed|Removed|Shaped|Evoked)):/giu;
  const timingParts = new RegExp('(' + timing.source + ')', timing.flags);
  const effect = spaceCardEffects(options.effect ?? localizedCardEffect(card), timing);
  // Keep each timing label together, even when it follows another sentence.
  const paragraphs = effect.split('\n').map(line => line.split(timingParts).flatMap((part, i) =>
    i % 2 ? [{ text: part, timing: true }] : part.split(/(\s+)/).filter(Boolean).map(text => ({ text }))
  ));
  function wrapText(size) {
    const lines = [];
    const regular = effectWeight + ' ' + size + 'px ' + rulesFont;
    const bold = (options.largerText ? 800 : 700) + ' ' + size + 'px ' + rulesFont;
    ctx.font = regular;
    const space = ctx.measureText(' ').width;
    for (const paragraph of paragraphs) {
      let line = [], width = 0, gap = 0;
      for (const token of paragraph) {
        if (!token.text.trim()) { gap = space; continue; }
        ctx.font = token.timing ? bold : regular;
        const length = ctx.measureText(token.text).width;
        if (line.length && width + gap + length > effectWidth) {
          lines.push(line);
          line = [];
          width = 0;
        }
        const prefix = line.length && gap ? ' ' : '';
        const last = line.at(-1);
        if (last && !last.timing && !token.timing) last.text += prefix + token.text;
        else line.push({ text: token.text, timing: token.timing, gap: prefix ? space : 0 });
        width += (prefix ? space : 0) + length;
        gap = 0;
      }
      lines.push(line);
    }
    return lines;
  }
  const lineAdvance = (line, size) => size * effectLineHeight / (line.length ? 1 : 3);
  function fitText() {
    for (let size = options.largerText ? 41 : 34; size >= 18; size--) {
      const lines = wrapText(size);
      const maxOffset = Math.min(effectBottom - effectTop, 7 * size * effectLineHeight);
      let offset = 0;
      const overflow = lines.findIndex(line => {
        if (offset > maxOffset) return true;
        offset += lineAdvance(line, size);
        return false;
      });
      if (overflow === -1) return { lines, size, clipped: false };
      if (size === 18) return { lines: lines.slice(0, overflow), size, clipped: true };
    }
  }

  const fitted = fitText();
  const effectLeft = (750 - effectWidth) / 2;
  const baseColor = options.largerText ? '#182323' : card.effect?.trim() ? '#112f40' : '#817586';
  let y = effectTop;
  let credoItalic = false;
  for (const line of fitted.lines) {
    let x = effectLeft;
    for (const run of line) {
      x += run.gap;
      const parts = options.largerText ? [run.text] : run.text.split(/(Vision:|Wizja:|Ability:|Zdolność:|Credo:|Coredo:|\b\d+\b|(?<![\p{L}])(?:Vestige|Flow|Verdant|Radiance|Dziedzictw[oa]|Przepływu?|Zieleń|Zieleni|Blasku?)(?![\p{L}]))/gu);
      for (const part of parts) {
        if (!part) continue;
        ctx.fillStyle = options.largerText ? baseColor : terrainColors[terrainTextKeys[part] ?? part] || baseColor;
        const isTextLabel = run.timing || /^(Vision:|Wizja:|Ability:|Zdolność:|Credo:|Coredo:)$/.test(part);
        const weight = run.timing && options.largerText ? 800 : isTextLabel || /^\d+$/.test(part) ? 700 : effectWeight;
        ctx.font = (credoItalic && !isTextLabel ? 'italic ' : '') + weight + ' ' + fitted.size + 'px ' + rulesFont;
        ctx.fillText(part, x, options.largerText ? Math.round(y) : y, effectWidth);
        x += ctx.measureText(part).width;
        if (!options.largerText && /^(Credo:|Coredo:)$/.test(part)) credoItalic = true;
      }
    }
    y += lineAdvance(line, fitted.size);
  }
  if (fitted.clipped) { ctx.font = '700 14px Nunito,Arial,sans-serif'; ctx.fillStyle = '#b34739'; ctx.fillText('TEXT DOES NOT FIT ON CARD', effectLeft, options.largerText ? 920 : 895); }
  if (card.author) {
    ctx.save(); ctx.font = `italic 500 ${options.largerText ? 30 : 26}px ${rulesFont}`; ctx.fillStyle = '#000'; ctx.textAlign = 'center';
    const authorMetrics = ctx.measureText(card.author);
    const authorBaseline = 973 + (authorMetrics.actualBoundingBoxAscent - authorMetrics.actualBoundingBoxDescent) / 2;
    ctx.fillText(card.author, 375, authorBaseline, terrain ? 470 : 340); ctx.restore();
  }
  drawSetMark(ctx, card, frame, centers.lower[0], framePoint(78, 1329));
  ctx.restore();
  return { clipped: fitted.clipped };
}

export function downloadCardPNG(canvas, title) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error('Could not generate PNG.')); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${(title || 'card').replace(/[<>:"/\\|?*]/g, '_')}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      resolve();
    }, 'image/png');
  });
}

function clipCardOutline(context, straightTop = false) {
  context.beginPath();
  context.roundRect(0, 0, 750, 1050, straightTop ? [0, 0, 32, 32] : 32);
  context.clip();
}

export function drawFullArtCard(canvas, image, filter = 'none', straightTop = false) {
  canvas.width = 1500;
  canvas.height = 2100;
  const context = canvas.getContext('2d');
  context.save();
  context.scale(2, 2);
  clipCardOutline(context, straightTop);
  context.filter = filter;
  context.drawImage(image, 0, 0, 750, 1050);
  context.restore();
}
