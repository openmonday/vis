// The district plan: a binary treemap with gaps. The city rectangle is split in two, each half again, and so on, until
// every theme region has a rectangle of its own whose area follows its value. Each split leaves a gap between the two
// halves: a road, or a canal with a quay road on either bank. Every split line runs the full length of its parent, so
// the gaps join up into one network with T-junctions, the way the streets of a planned town do.
//
// The balance rule is d3-hierarchy's treemapBinary (split the ordered list where the running sum crosses half, along
// the longer side); the gaps are ours. Pure: no DOM, no three.js.

// A rectangle is { minX, maxX, minZ, maxZ }. A side records what lies beyond that edge of a rectangle: `reach` is the
// distance from the edge to the centreline of the nearest road beyond it, so a street that ends at this edge can run
// on to join that road. `water` is true when a canal lies beyond, `ring` when the edge is on the city's outer road.
export const SIDES = Object.freeze(['minX', 'maxX', 'minZ', 'maxZ']);

// items: [{ value, ... }] in the order they are laid out. rect: the rectangle to fill. sides: the sides of that
// rectangle. gapFor({ depth, axis, length, parent }) -> { kind: 'road' | 'canal', width, ... } describes the gap a split
// leaves; `length` is the length of the split line and `parent` the rectangle being split.
// Returns { leaves: [{ item, rect, sides }], splits: [{ axis, at, gap, rect, sides, depth }] }. A split's `axis` names
// the coordinate it cuts: 'x' means the line runs along z at x = at.
export function binaryTreemap(items, rect, sides, gapFor) {
  const leaves = [];
  const splits = [];
  const sums = [0];
  for (const item of items) sums.push(sums.at(-1) + item.value);

  function partition(i, j, area, sidesOf, depth) {
    if (j - i === 1) {
      leaves.push({ item: items[i], rect: area, sides: sidesOf });
      return;
    }
    const value = sums[j] - sums[i];
    const target = value / 2 + sums[i];
    let k = i + 1;
    let hi = j - 1;
    while (k < hi) {
      const mid = (k + hi) >>> 1;
      if (sums[mid] < target) k = mid + 1;
      else hi = mid;
    }
    if (target - sums[k - 1] < sums[k] - target && i + 1 < k) k -= 1;
    const left = sums[k] - sums[i];
    const width = area.maxX - area.minX;
    const height = area.maxZ - area.minZ;
    const axis = width >= height ? 'x' : 'z';
    const [lo, hiEdge] = axis === 'x' ? [area.minX, area.maxX] : [area.minZ, area.maxZ];
    const gap = gapFor({ depth, axis, length: axis === 'x' ? height : width, parent: area, sides: sidesOf });
    const free = Math.max(0, hiEdge - lo - gap.width);
    const at = lo + free * (left / value) + gap.width / 2;
    const first = { ...area };
    const second = { ...area };
    const [minKey, maxKey] = axis === 'x' ? ['minX', 'maxX'] : ['minZ', 'maxZ'];
    first[maxKey] = at - gap.width / 2;
    second[minKey] = at + gap.width / 2;
    const facing = { reach: gap.reach, water: gap.kind === 'canal', ring: false };
    splits.push({ axis, at, gap, rect: area, sides: sidesOf, depth });
    partition(i, k, first, { ...sidesOf, [maxKey]: facing }, depth + 1);
    partition(k, j, second, { ...sidesOf, [minKey]: facing }, depth + 1);
  }

  if (items.length > 0) partition(0, items.length, rect, sides, 0);
  return { leaves, splits };
}
