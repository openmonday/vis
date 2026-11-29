// The plan layout: each theme's Objects are shelved into a rectangular block, the blocks are laid out in rows of one
// height, and a street corridor separates every two blocks. Blocks are the cells of that grid, so the plan returns
// them alongside the positions: the boundaries layer draws a cell as a lot and the corridor beside it as a street.
//
// Same contract as force.js: nodes [{ id, theme, w, d, turn }] in, { positions: Map<id, { x, z }>, blocks } out,
// every node placed, deterministic. Pure: no DOM, no three.js.
import { compareText } from '../../../world/text.js';

export const OBJECT_GAP = 0.22;    // air between two footprints in one block
export const BLOCK_YARD = 0.5;     // yard between the outer footprints and the block edge
export const STREET = 2.2;         // street corridor between two blocks
const ASPECTS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.4, 1.6, 1.9];
const PLATE_SPREADS = [0.9, 1, 1.1, 1.2, 1.4, 1.6, 1.8];

// Rows of footprints, left to right, wrapping at `width`. Coordinates are local, with the content's top-left corner
// at (0, 0) and z pointing up: rows are stacked downward here and mirrored when they are placed.
function shelve(nodes, width) {
  const rows = [];
  let row = null;
  let x = 0;
  let top = 0;
  for (const node of nodes) {
    if (row && x + node.w > width) {
      top += row.height + OBJECT_GAP;
      row = null;
    }
    if (!row) {
      row = { items: [], height: 0, width: 0, top };
      rows.push(row);
      x = 0;
    }
    row.items.push({ ...node, x: x + node.w / 2, z: top + node.d / 2 });
    x += node.w + OBJECT_GAP;
    row.width = x - OBJECT_GAP;
    row.height = Math.max(row.height, node.d);
  }
  return {
    rows,
    width: Math.max(0, ...rows.map(({ width }) => width)),
    height: rows.length === 0 ? 0 : rows.at(-1).top + rows.at(-1).height,
  };
}

// The block for one theme: the shelf that comes out closest to square, because a square block leaves the fewest
// ragged gaps against its neighbours. Its size includes the yard on every side.
function blockOf(theme, nodes) {
  const area = nodes.reduce((sum, { w, d }) => sum + w * d, 0);
  let best = null;
  for (const aspect of ASPECTS) {
    const width = Math.max(Math.sqrt(area) * aspect, ...nodes.map(({ w }) => w));
    const shelf = shelve(nodes, width);
    const w = shelf.width + BLOCK_YARD * 2;
    const h = shelf.height + BLOCK_YARD * 2;
    const score = Math.abs(w - h) + Math.abs(aspect - 1) * 0.2;
    if (best === null || score < best.score) best = { ...shelf, w, h, score };
  }
  return { theme, ...best };
}

// Shelves the blocks into rows, wrapping at `plateWidth`. Every block in a row takes the row's height, so a street
// corridor keeps the same width along the whole row instead of narrowing beside a short block.
function arrange(blocks, plateWidth) {
  const rows = [];
  let row = null;
  for (const block of blocks) {
    if (row && row.width + block.w > plateWidth) row = null;
    if (!row) {
      row = { blocks: [], width: 0, height: 0 };
      rows.push(row);
    }
    row.blocks.push(block);
    row.width += block.w + STREET;
    row.height = Math.max(row.height, block.h);
  }
  let top = 0;
  let width = 0;
  for (const row of rows) {
    row.width -= STREET;
    row.top = top;
    top += row.height + STREET;
    let x = 0;
    for (const block of row.blocks) {
      block.x = x;
      // The cell takes the row's whole height, so a short block gains a yard instead of leaving a pocket in the row.
      block.cell = { minX: block.x, maxX: block.x + block.w, minZ: row.top, maxZ: row.top + row.height };
      x += block.w + STREET;
    }
    width = Math.max(width, row.width);
  }
  return { width, height: Math.max(0, top - STREET) };
}

// node list: [{ id, theme, w, d, turn }], sorted by id. Returns Map<id, { x, z }>.
export function planLayout(nodes) {
  const byTheme = new Map();
  for (const node of nodes) {
    if (!byTheme.has(node.theme)) byTheme.set(node.theme, []);
    byTheme.get(node.theme).push(node);
  }
  // Shelving puts the deepest footprints in the top row, so a block's rows stay even.
  const blocks = [...byTheme.keys()].sort(compareText).map((theme) => blockOf(theme,
    [...byTheme.get(theme)].sort((a, b) => b.d - a.d || b.w - a.w || compareText(a.id, b.id))));
  // Tall blocks first, so the rows of the plan end up even instead of ending in one small block.
  blocks.sort((a, b) => b.h - a.h || compareText(a.theme, b.theme));

  const area = blocks.reduce((sum, { w, h }) => sum + w * h, 0);
  let best = null;
  for (const spread of PLATE_SPREADS) {
    const size = arrange(blocks, Math.sqrt(area) * spread);
    const score = Math.abs(size.width - size.height);
    if (best === null || score < best.score) best = { spread, score };
  }
  // Every trial run has moved the blocks, so the winner is laid out again from the chosen width.
  const size = arrange(blocks, Math.sqrt(area) * best.spread);

  const positions = new Map();
  const cells = [];
  for (const block of blocks) {
    const contentWidth = block.w - BLOCK_YARD * 2;
    const contentHeight = block.h - BLOCK_YARD * 2;
    // The content sits in the middle of its cell: a short block keeps the cell's height and gains a yard instead.
    const originX = block.cell.minX + (block.w - contentWidth) / 2;
    const originZ = block.cell.minZ + (block.h - contentHeight) / 2
      + (block.cell.maxZ - block.cell.minZ - block.h) / 2;
    for (const { id, x, z } of block.rows.flatMap((row) => row.items)) {
      positions.set(id, {
        x: originX + x - size.width / 2,
        z: originZ + contentHeight - z - size.height / 2,
      });
    }
    cells.push({
      label: block.theme,
      minX: block.cell.minX - size.width / 2,
      maxX: block.cell.maxX - size.width / 2,
      minZ: block.cell.minZ - size.height / 2,
      maxZ: block.cell.maxZ - size.height / 2,
    });
  }
  cells.sort((a, b) => compareText(a.label, b.label));
  return { positions, blocks: cells };
}
