import { normalizedPlayEffect } from './terrain-labels.mjs';
import { flowGroup } from './play-flow-network.mjs';

const passiveEffects = {
  "Eldervine's Vigil": ['vigil', "terrains can't be created on adjacent fertilized nodes. entities can't be placed on adjacent terrains.", "terrains can't be created on adjacent nodes. entities can't be placed on adjacent terrains.", "terrain can't be created on adjacent nodes. entities can't be placed on adjacent terrains."],
  'Sporebound Relay': ['relay', 'other entities on non-flow terrain entangled to the same flow group as this entity\'s terrain have no effects.'],
  'Undying Mycelium Network': ['network', 'if an entity or terrain in this entity\'s connected group of verdant terrain would be dissolved, dissolve this entity first. unprotect its terrain first if it is protected.'],
};

export function passiveEntityKind(card) {
  const rule = passiveEffects[String(card?.title || '').replaceAll('’', "'")];
  const text = normalizedPlayEffect(card?.effect).replaceAll('’', "'");
  return rule?.slice(1).includes(text) ? rule[0] : null;
}

export function entityEffectsSuppressed(board, key) {
  const node = board?.[key];
  if (!node?.terrain || node.terrain === 'Flow' || !node.entanglements?.length) return false;
  const group = flowGroup(board, key);
  return Object.entries(board).some(([source, relay]) => source !== key
    && passiveEntityKind(relay?.entity) === 'relay'
    && [...flowGroup(board, source)].some(flow => group.has(flow)));
}

export function vigilBlocksPlacement(board, key) {
  if (!key) return false;
  const [x, y] = key.split(',').map(Number);
  return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([column, row]) => {
    const neighbor = `${column},${row}`;
    return passiveEntityKind(board?.[neighbor]?.entity) === 'vigil' && !entityEffectsSuppressed(board, neighbor);
  });
}

export const vigilBlocksCreation = vigilBlocksPlacement;

export function vigilBlocksFertilize(board, key) {
  return Boolean(board?.[key]?.fertilize) && vigilBlocksPlacement(board, key);
}
