// The measures of the city plan, in world units. A car is about 0.7 long and 0.3 wide (vehicles.js: M = 0.16 world
// units to the metre), a person about 0.27 tall, a building 0.4 to 1.6 wide. Pure data.

// One entry per kind of way. `width` is the whole corridor, kerb to kerb plus both pavements; `walk` is the width of
// one pavement; `cars` says whether cars drive on it.
export const ROADS = Object.freeze({
  avenue: Object.freeze({ width: 1.5, walk: 0.24, cars: true }),
  street: Object.freeze({ width: 1.2, walk: 0.21, cars: true }),
  lane: Object.freeze({ width: 1.0, walk: 0.18, cars: true }),
  quay: Object.freeze({ width: 1.1, walk: 0.2, cars: true }),
  path: Object.freeze({ width: 0.42, walk: 0, cars: false }),
});

export const CANAL_WATER = 1.9;       // the water between the two quay walls
export const MARGIN = 0.9;            // open ground between the outer road and the edge of the plate

// Blocks of buildings.
export const SETBACK = 0.1;           // the front strip between the pavement and a building's face
export const HOUSE_GAP = 0.07;        // the least air between two buildings in a row
export const YARD = 0.45;             // the least depth of the yard behind two rows that stand back to back
export const BLOCK_LENGTH = 5.6;      // the length a block aims for; each one varies around it
export const MAX_SPREAD = 0.45;       // the most extra air between two buildings when a row has room to spare

// Parks.
export const PARK_PATH_MIN = 4.5;     // a park whose longer side reaches this gets a path through it
export const TREE_SPACING = 0.78;     // trees stand this share of their widths apart: crowns may touch, trunks may not
