// The theme regions of a real town: which of its places each theme takes. Pure: no DOM, no three.js.
//
// A region must read as one piece of the town, so the places are split by capacitated k-means: each theme is a
// cluster that holds exactly as many places as it has Objects. Each round, every place goes to a theme in the order
// of how much it would lose by not getting its nearest one (its regret): the places that clearly belong somewhere
// are settled first, and a full theme passes the rest on to the next nearest. The centres then move to the middle of
// their places, and the rounds repeat until nothing moves. The heaviest theme's centre is held toward the town's
// centre, so it takes the old town and the others lie round it.
//
// Inside a region the Objects are dealt out by rank: the most important takes the largest place nearest the
// region's middle, and so down, so size and centrality both say the same thing.
import { compareText } from '../../../world/text.js';

const ROUNDS = 16;
const HOLD = 0.5;   // how far the heaviest theme's centre is held toward the town's centre each round

const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

// places: [{ key, at: [x, z] }]. groups: [{ label, count }], the heaviest first; the counts add up to at most the
// places. focus: [x, z]. Returns Map<label, places[]>.
export function partition(places, groups, focus) {
  const out = new Map(groups.map(({ label }) => [label, []]));
  if (!groups.length || !places.length) return out;
  // Start: the heaviest theme at the centre, the others evenly round it at the places' middle distance.
  const sorted = places.map((p) => Math.sqrt(d2(p.at, focus))).sort((a, b) => a - b);
  const radius = sorted[Math.floor(sorted.length / 2)] || 1;
  let centres = groups.map((_, i) => (i === 0 ? [...focus]
    : [focus[0] + radius * Math.cos((2 * Math.PI * (i - 1)) / Math.max(1, groups.length - 1)),
      focus[1] + radius * Math.sin((2 * Math.PI * (i - 1)) / Math.max(1, groups.length - 1))]));
  let owner = new Map();
  for (let round = 0; round < ROUNDS; round++) {
    const left = groups.map(({ count }) => count);
    const next = new Map();
    let open = places.filter(() => true);
    while (open.length && left.some((n) => n > 0)) {
      // The place with the largest regret among the themes that still have room.
      let pick = null;
      for (const place of open) {
        let best = -1, second = -1;
        for (let g = 0; g < groups.length; g++) {
          if (left[g] <= 0) continue;
          const d = d2(place.at, centres[g]);
          if (best < 0 || d < d2(place.at, centres[best])) [second, best] = [best, g];
          else if (second < 0 || d < d2(place.at, centres[second])) second = g;
        }
        const regret = second < 0 ? Infinity : d2(place.at, centres[second]) - d2(place.at, centres[best]);
        if (!pick || regret > pick.regret || (regret === pick.regret && compareText(place.key, pick.place.key) < 0)) {
          pick = { place, group: best, regret };
        }
      }
      next.set(pick.place.key, pick.group);
      left[pick.group] -= 1;
      open = open.filter((p) => p !== pick.place);
    }
    const moved = [...next].some(([key, g]) => owner.get(key) !== g);
    owner = next;
    centres = centres.map((centre, g) => {
      const mine = places.filter((p) => owner.get(p.key) === g);
      if (!mine.length) return centre;
      const mid = [mine.reduce((s, p) => s + p.at[0], 0) / mine.length, mine.reduce((s, p) => s + p.at[1], 0) / mine.length];
      return g === 0 ? [mid[0] + (focus[0] - mid[0]) * HOLD, mid[1] + (focus[1] - mid[1]) * HOLD] : mid;
    });
    if (!moved) break;
  }
  for (const place of places) {
    const g = owner.get(place.key);
    if (g !== undefined) out.get(groups[g].label).push(place);
  }
  return out;
}

// items: the Objects of one region, the most important first. places: as many places or more, each with `at` and
// `size`. Returns Map<id, place>: the places ranked by size and by nearness to the region's middle, equally, and the
// items dealt out down the ranks.
export function dealByRank(items, places) {
  if (!places.length) return new Map();
  const mid = [places.reduce((s, p) => s + p.at[0], 0) / places.length, places.reduce((s, p) => s + p.at[1], 0) / places.length];
  // Ranks from 0 to 1; equal values share their mean rank, so a tie is never broken by the order of the list.
  const rank = (values) => {
    const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const out = new Array(values.length);
    for (let i = 0; i < order.length;) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
      for (let k = i; k <= j; k++) out[order[k][1]] = order.length > 1 ? (i + j) / 2 / (order.length - 1) : 0;
      i = j + 1;
    }
    return out;
  };
  const big = rank(places.map((p) => -(p.size ?? 0)));
  const near = rank(places.map((p) => d2(p.at, mid)));
  const ranked = places.map((p, i) => [p, 0.5 * big[i] + 0.5 * near[i]])
    .sort((a, b) => a[1] - b[1] || compareText(a[0].key, b[0].key)).map(([p]) => p);
  return new Map(items.map((item, i) => [item.id, ranked[i]]));
}
