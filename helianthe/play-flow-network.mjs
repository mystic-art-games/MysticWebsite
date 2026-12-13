export const nodesShareSide = (a, b) => {
  if (!a || !b) return false;
  const [ax, ay] = a.split(',').map(Number);
  const [bx, by] = b.split(',').map(Number);
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
};

export const canEntangle = (board, a, b) => {
  const first = board?.[a];
  const second = board?.[b];
  return Boolean(first?.terrain && second?.terrain && (first.terrain === 'Flow') !== (second.terrain === 'Flow')
    && nodesShareSide(a, b) && !first.entanglements?.includes(b) && !second.entanglements?.includes(a));
};

export function flowGroup(board, source) {
  if (!board?.[source]?.terrain) return new Set();
  const terrainKeys = Object.keys(board).filter(key => /^[0-4],[0-3]$/.test(key) && board[key]?.terrain);
  const visited = new Set([source]);
  for (const key of visited) {
    const node = board[key];
    for (const next of terrainKeys) {
      if (visited.has(next) || !nodesShareSide(key, next)) continue;
      const neighbor = board[next];
      const isFlow = node.terrain === 'Flow';
      const neighborIsFlow = neighbor.terrain === 'Flow';
      if ((isFlow && neighborIsFlow) || (isFlow !== neighborIsFlow
        && node.entanglements?.includes(next) && neighbor.entanglements?.includes(key))) visited.add(next);
    }
  }
  return new Set([...visited].filter(key => board[key].terrain === 'Flow'));
}
